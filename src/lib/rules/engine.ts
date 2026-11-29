import "server-only";
import type { Prisma } from "@/generated/prisma/client";
import { encrypt, tryDecrypt } from "@/lib/crypto";
import { prisma } from "@/lib/prisma";
import { normalizeForMatch, resolveOutcome, ruleMatches } from "@/lib/rules/matching";
import type { MatchRule, Outcome, OutcomeRule } from "@/lib/rules/matching";
import { RULE_ORDER, ruleAccountsFilter } from "@/lib/rules/scope";

/*
 * Application rétroactive. Les libellés et les mots-clés sont chiffrés : la base
 * ne peut pas les chercher, la comparaison se fait ici après déchiffrement.
 *
 * Tant qu'une transaction n'est pas marquée `isManualEdit`, son tag et son
 * libellé de substitution sont le résultat des règles. Les écritures futures
 * (saisie, import) doivent préserver cette convention.
 */

/** Transactions lues à la fois, pour borner la mémoire. */
export const READ_BATCH_SIZE = 500;
/** Écritures réunies dans une même transaction de base. */
const WRITE_BATCH_SIZE = 100;

/** Partie d'une règle qui désigne les transactions à recalculer. */
export interface RuleScope {
  pattern: string;
  accountId: string | null;
}

interface StoredTransaction {
  id: string;
  accountId: string;
  rawLabel: string;
  customLabel: string | null;
  tagId: string | null;
}

interface Write {
  ids: string[];
  data: Prisma.TransactionUncheckedUpdateManyInput;
}

/** Règles de la personne, déchiffrées, de la plus prioritaire à la moins prioritaire. */
async function loadOutcomeRules(userId: string): Promise<OutcomeRule[]> {
  const rules = await prisma.rule.findMany({
    where: { userId },
    orderBy: RULE_ORDER,
    select: { pattern: true, replacementLabel: true, accountId: true, tagId: true },
  });

  return rules.flatMap((rule) => {
    const pattern = tryDecrypt(rule.pattern);
    // Une règle illisible reste sans effet au lieu de bloquer les autres.
    if (pattern === null) return [];
    return [
      {
        needle: normalizeForMatch(pattern),
        accountId: rule.accountId,
        tagId: rule.tagId,
        replacementLabel:
          rule.replacementLabel === null ? null : tryDecrypt(rule.replacementLabel),
      },
    ];
  });
}

/** Tag et libellé que les règles d'une personne donnent à une opération. */
export async function findRuleOutcome(
  userId: string,
  accountId: string,
  rawLabel: string,
): Promise<Outcome> {
  const rules = await loadOutcomeRules(userId);
  return resolveOutcome(rules, { accountId, haystack: normalizeForMatch(rawLabel) });
}

/**
 * Écritures nécessaires pour un lot. Les transactions qui reçoivent exactement
 * les mêmes valeurs sont réunies ; un nouveau libellé est chiffré une par une,
 * pour que deux libellés identiques restent différents en base.
 */
function planWrites(
  batch: readonly StoredTransaction[],
  triggers: readonly MatchRule[],
  rules: readonly OutcomeRule[],
): Write[] {
  const grouped = new Map<string, Write>();
  const single: Write[] = [];

  for (const transaction of batch) {
    const rawLabel = tryDecrypt(transaction.rawLabel);
    if (rawLabel === null) continue;
    const target = { accountId: transaction.accountId, haystack: normalizeForMatch(rawLabel) };
    if (!triggers.some((trigger) => ruleMatches(trigger, target))) continue;

    const { tagId, label } = resolveOutcome(rules, target);
    // `undefined` : le libellé enregistré est illisible et doit être réécrit.
    const currentLabel =
      transaction.customLabel === null ? null : (tryDecrypt(transaction.customLabel) ?? undefined);
    const isLabelChanged = currentLabel !== label;
    if (!isLabelChanged && transaction.tagId === tagId) continue;

    if (isLabelChanged && label !== null) {
      single.push({ ids: [transaction.id], data: { tagId, customLabel: encrypt(label) } });
      continue;
    }
    const key = JSON.stringify([tagId, isLabelChanged]);
    const group = grouped.get(key) ?? {
      ids: [],
      data: isLabelChanged ? { tagId, customLabel: null } : { tagId },
    };
    group.ids.push(transaction.id);
    grouped.set(key, group);
  }
  return [...grouped.values(), ...single];
}

/** Exécute les écritures et renvoie le nombre de transactions réellement modifiées. */
async function runWrites(
  writes: readonly Write[],
  guard: Prisma.TransactionWhereInput,
): Promise<number> {
  let count = 0;
  for (let start = 0; start < writes.length; start += WRITE_BATCH_SIZE) {
    const results = await prisma.$transaction(
      writes.slice(start, start + WRITE_BATCH_SIZE).map(({ ids, data }) =>
        prisma.transaction.updateMany({ where: { ...guard, id: { in: ids } }, data }),
      ),
    );
    count += results.reduce((total, result) => total + result.count, 0);
  }
  return count;
}

/**
 * Recalcule les transactions atteintes par au moins une des portées données :
 * l'ancienne et la nouvelle version de la règle modifiée. Les corrections
 * manuelles ne sont jamais touchées. Relancer le calcul est sans danger.
 */
export async function reapplyRules(userId: string, scopes: readonly RuleScope[]): Promise<number> {
  if (scopes.length === 0) return 0;

  const triggers = scopes.map(({ pattern, accountId }) => ({
    needle: normalizeForMatch(pattern),
    accountId,
  }));
  const rules = await loadOutcomeRules(userId);
  // Répété dans chaque écriture : une correction manuelle ou un changement de
  // référent survenu pendant le calcul empêche la mise à jour.
  // Une opération masquée est recalculée à sa restauration, pas avant.
  const guard = { isManualEdit: false, hiddenAt: null, account: ruleAccountsFilter(userId) };
  // Si chaque portée vise un compte précis, les autres ne sont pas lus.
  const targetedAccounts = triggers.flatMap(({ accountId }) => (accountId ? [accountId] : []));
  const accountClause =
    targetedAccounts.length === triggers.length ? { accountId: { in: targetedAccounts } } : {};

  let updated = 0;
  let lastId = "";
  for (;;) {
    const batch = await prisma.transaction.findMany({
      where: { ...guard, ...accountClause, id: { gt: lastId } },
      orderBy: { id: "asc" },
      take: READ_BATCH_SIZE,
      select: { id: true, accountId: true, rawLabel: true, customLabel: true, tagId: true },
    });
    updated += await runWrites(planWrites(batch, triggers, rules), guard);
    if (batch.length < READ_BATCH_SIZE) return updated;
    lastId = batch[batch.length - 1]!.id;
  }
}
