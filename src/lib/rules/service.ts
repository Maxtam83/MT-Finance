import "server-only";
import type { ActionState } from "@/actions/action-state";
import { encrypt, tryDecrypt } from "@/lib/crypto";
import { prisma } from "@/lib/prisma";
import { failure, success } from "@/lib/results";
import { reapplyRules } from "@/lib/rules/engine";
import type { RuleScope } from "@/lib/rules/engine";
import { describeRetroactiveUpdate } from "@/lib/rules/messages";
import { RULE_ORDER, ruleAccountsFilter } from "@/lib/rules/scope";
import type { MoveDirection, RuleInput } from "@/lib/validations/rule";

/* Les règles sont privées : chaque lecture et écriture filtre sur leur propriétaire. */

const RULE_UNAVAILABLE = "Règle introuvable.";
const ACCOUNT_REFUSED =
  "Compte indisponible : sur un compte joint, seules les règles du référent s'appliquent.";

/** Vérifie que le tag et le compte visés sont utilisables par la personne. */
async function findRefusal(userId: string, { tagId, accountId }: RuleInput): Promise<string | null> {
  // Un identifiant reçu d'un formulaire n'est jamais cru sur parole.
  if (tagId !== null && (await prisma.tag.count({ where: { id: tagId, userId } })) === 0) {
    return "Tag introuvable.";
  }
  if (accountId !== null) {
    const usable = await prisma.account.count({
      where: { id: accountId, AND: ruleAccountsFilter(userId) },
    });
    if (usable === 0) return ACCOUNT_REFUSED;
  }
  return null;
}

/** Champs enregistrés : le mot-clé et le libellé sont chiffrés. */
function toStoredFields({ pattern, replacementLabel, tagId, accountId, isTransfer }: RuleInput) {
  return {
    pattern: encrypt(pattern),
    replacementLabel: replacementLabel === null ? null : encrypt(replacementLabel),
    tagId,
    accountId,
    isTransfer,
  };
}

/** Portée d'une règle enregistrée ; aucune si son mot-clé est illisible. */
function scopeOf(rule: { pattern: string; accountId: string | null }): RuleScope[] {
  const pattern = tryDecrypt(rule.pattern);
  return pattern === null ? [] : [{ pattern, accountId: rule.accountId }];
}

/** Applique un changement au passé et construit la confirmation. */
async function applyToPast(
  userId: string,
  scopes: readonly RuleScope[],
  prefix: string,
): Promise<ActionState> {
  const count = await reapplyRules(userId, scopes);
  return success(describeRetroactiveUpdate(prefix, count));
}

/** Crée une règle, placée après les autres, et l'applique aux transactions passées. */
export async function createOwnedRule(userId: string, input: RuleInput): Promise<ActionState> {
  const refusal = await findRefusal(userId, input);
  if (refusal) return failure(refusal);

  const { _max } = await prisma.rule.aggregate({ where: { userId }, _max: { priority: true } });
  await prisma.rule.create({
    data: { ...toStoredFields(input), userId, priority: (_max.priority ?? 0) + 1 },
    select: { id: true },
  });
  return applyToPast(userId, [input], "Règle enregistrée");
}

/** Modifie une règle puis recalcule ce que l'ancienne et la nouvelle atteignent. */
export async function updateOwnedRule(
  userId: string,
  ruleId: string,
  input: RuleInput,
): Promise<ActionState> {
  const existing = await prisma.rule.findFirst({
    where: { id: ruleId, userId },
    select: { pattern: true, accountId: true },
  });
  if (!existing) return failure(RULE_UNAVAILABLE);
  const refusal = await findRefusal(userId, input);
  if (refusal) return failure(refusal);

  await prisma.rule.updateMany({ where: { id: ruleId, userId }, data: toStoredFields(input) });
  return applyToPast(userId, [input, ...scopeOf(existing)], "Règle enregistrée");
}

/** Supprime une règle puis recalcule les transactions qu'elle atteignait. */
export async function deleteOwnedRule(userId: string, ruleId: string): Promise<ActionState> {
  const existing = await prisma.rule.findFirst({
    where: { id: ruleId, userId },
    select: { pattern: true, accountId: true },
  });
  if (!existing) return failure(RULE_UNAVAILABLE);

  await prisma.rule.deleteMany({ where: { id: ruleId, userId } });
  return applyToPast(userId, scopeOf(existing), "Règle supprimée");
}

/** Règles d'une personne dans leur ordre d'application, pour les réordonner. */
function listForReordering(userId: string) {
  return prisma.rule.findMany({
    where: { userId },
    orderBy: RULE_ORDER,
    select: { id: true, priority: true, pattern: true, accountId: true },
  });
}

type RankedRule = Awaited<ReturnType<typeof listForReordering>>[number];

/**
 * Place la règle à l'index voulu ; celles qu'elle dépasse se décalent d'un cran.
 * Seule sa place par rapport aux autres change : les transactions qu'elle
 * reconnaît sont donc les seules à recalculer.
 */
async function reposition(
  userId: string,
  rules: readonly RankedRule[],
  moved: RankedRule,
  to: number,
): Promise<ActionState> {
  const ordered = rules.filter((rule) => rule.id !== moved.id);
  ordered.splice(to, 0, moved);
  // Les priorités sont renumérotées de 1 à n : seules celles qui changent sont écrites.
  await prisma.$transaction(
    ordered.flatMap((rule, index) =>
      rule.priority === index + 1
        ? []
        : [prisma.rule.updateMany({ where: { id: rule.id, userId }, data: { priority: index + 1 } })],
    ),
  );
  return applyToPast(userId, scopeOf(moved), "Priorité mise à jour");
}

/** Monte ou descend une règle d'un rang. */
export async function moveOwnedRule(
  userId: string,
  ruleId: string,
  direction: MoveDirection,
): Promise<ActionState> {
  const rules = await listForReordering(userId);
  const from = rules.findIndex((rule) => rule.id === ruleId);
  const moved = rules[from];
  if (!moved) return failure(RULE_UNAVAILABLE);
  const to = from + (direction === "up" ? -1 : 1);
  if (!rules[to]) return failure("Cette règle ne peut pas aller plus loin dans ce sens.");

  return reposition(userId, rules, moved, to);
}

/** Déplace une règle à un rang donné, compté à partir de 1. */
export async function moveOwnedRuleTo(
  userId: string,
  ruleId: string,
  position: number,
): Promise<ActionState> {
  const rules = await listForReordering(userId);
  const from = rules.findIndex((rule) => rule.id === ruleId);
  const moved = rules[from];
  if (!moved) return failure(RULE_UNAVAILABLE);
  // La liste a pu changer depuis son affichage, sur un autre appareil par exemple.
  if (position > rules.length) return failure("Ce rang n'existe plus : la liste a changé.");
  if (position === from + 1) return success("La règle est déjà à ce rang.");

  return reposition(userId, rules, moved, position - 1);
}
