import "server-only";
import { Prisma } from "@/generated/prisma/client";
import { encrypt } from "@/lib/crypto";
import { resolveDecisions } from "@/lib/import/decisions";
import { buildImportPlan, toPreview } from "@/lib/import/plan";
import type { FreshLine, ImportPlan } from "@/lib/import/plan";
import type { CommitResult, PreviewResult } from "@/lib/import/preview";
import { importableAccounts } from "@/lib/import/queries";
import { prisma } from "@/lib/prisma";
import { importedType } from "@/lib/rules/matching";
import { ACCOUNT_CONTEXT_SELECT, toAccountContext } from "@/lib/transactions/access";
import type { ImportCommit, ImportRequest } from "@/lib/validations/import";

const ACCOUNT_UNAVAILABLE = "Compte indisponible.";
const INVALID_CHOICES =
  "Choix invalides : chaque conflit doit être tranché, et une saisie ne sert qu'une fois.";
const STALE =
  "Le compte, ses saisies ou les règles ont changé depuis le récapitulatif. Rien n'a été enregistré : vérifiez le nouveau récapitulatif.";

/** Lignes insérées par requête. */
const INSERT_BATCH_SIZE = 100;
/** Durée laissée à l'écriture d'un gros relevé, au-delà des 5 s par défaut. */
const WRITE_TIMEOUT_MS = 20_000;

/** La situation a changé pendant l'écriture, qui est alors entièrement annulée. */
class StalePlan extends Error {}
/** La personne ne peut plus écrire sur le compte. */
class LostAccess extends Error {}

/** Montre ce qu'un import ferait, sans rien écrire. */
export async function analyzeStatement(
  userId: string,
  request: ImportRequest,
): Promise<PreviewResult> {
  const plan = await buildImportPlan(userId, request);
  if (!plan) return { status: "error", message: ACCOUNT_UNAVAILABLE };
  return { status: "ready", preview: await toPreview(userId, plan) };
}

/** Opération créée par le relevé : les règles du référent donnent tag, libellé et type. */
function toNewRow(accountId: string, { line, hash, outcome }: FreshLine) {
  return {
    accountId,
    amount: line.amount,
    date: new Date(`${line.date}T00:00:00Z`),
    type: importedType(line.amount, outcome.isTransfer),
    status: "CONFIRMED",
    rawLabel: encrypt(line.label),
    customLabel: outcome.label === null ? null : encrypt(outcome.label),
    tagId: outcome.tagId,
    importHash: hash,
  };
}

/**
 * Saisie confirmée par le relevé. Elle prend le libellé et la date de la banque ;
 * ce que la personne voyait est conservé : son libellé reste en titre et son tag
 * aussi. Les règles ne complètent qu'un tag absent. L'opération est ensuite
 * verrouillée, pour qu'aucune règle n'efface ce libellé.
 */
function toReconciledFields(plan: ImportPlan, { line, hash, outcome }: FreshLine, manualId: string) {
  const manual = plan.manuals.get(manualId)!;
  return {
    where: { id: manual.id, updatedAt: manual.updatedAt },
    data: {
      importHash: hash,
      rawLabel: encrypt(line.label),
      // Sans libellé de substitution, le libellé saisi, déjà chiffré, le devient.
      customLabel: manual.customLabel ?? manual.rawLabel,
      tagId: manual.tagId ?? outcome.tagId,
      date: new Date(`${line.date}T00:00:00Z`),
      status: "RECONCILED",
      isManualEdit: true,
    },
  };
}

/** Écrit tout l'import, ou rien. */
async function writeImport(
  userId: string,
  plan: ImportPlan,
  merges: ReadonlyMap<number, string>,
): Promise<{ added: number; merged: number }> {
  const accountId = plan.account.id;
  const rows = plan.fresh
    .filter(({ index }) => !merges.has(index))
    .map((fresh) => toNewRow(accountId, fresh));
  const updates = plan.fresh.flatMap((fresh) => {
    const manualId = merges.get(fresh.index);
    return manualId === undefined ? [] : [toReconciledFields(plan, fresh, manualId)];
  });

  await prisma.$transaction(
    async (tx) => {
      // Accès et référent revérifiés : un partage a pu changer pendant le calcul.
      const account = await tx.account.findFirst({
        where: { id: accountId, ...importableAccounts(userId) },
        select: ACCOUNT_CONTEXT_SELECT,
      });
      if (!account) throw new LostAccess();
      if (toAccountContext(account).referentId !== plan.account.referentId) throw new StalePlan();

      for (let start = 0; start < rows.length; start += INSERT_BATCH_SIZE) {
        await tx.transaction.createMany({ data: rows.slice(start, start + INSERT_BATCH_SIZE) });
      }
      for (const { where, data } of updates) {
        const { count } = await tx.transaction.updateMany({
          where: { ...where, accountId, status: "MANUAL", importHash: null, hiddenAt: null },
          data,
        });
        if (count !== 1) throw new StalePlan();
      }
    },
    { timeout: WRITE_TIMEOUT_MS },
  );
  return { added: rows.length, merged: updates.length };
}

/** Un autre import a enregistré la même ligne entretemps. */
function isDuplicateImport(error: unknown): boolean {
  return error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002";
}

/** Nouveau récapitulatif à montrer quand le précédent n'est plus exact. */
async function staleResult(userId: string, request: ImportRequest): Promise<CommitResult> {
  const plan = await buildImportPlan(userId, request);
  if (!plan) return { status: "error", message: ACCOUNT_UNAVAILABLE };
  return { status: "stale", message: STALE, preview: await toPreview(userId, plan) };
}

/**
 * Valide un import. Le plan est recalculé ici : rien de ce que le navigateur a
 * reçu n'est écrit tel quel, et la signature garantit que ce qui est enregistré
 * est ce qui a été montré.
 */
export async function commitStatement(
  userId: string,
  { digest, decisions, ...request }: ImportCommit,
): Promise<CommitResult> {
  const plan = await buildImportPlan(userId, request);
  if (!plan) return { status: "error", message: ACCOUNT_UNAVAILABLE };
  if (plan.digest !== digest) {
    return { status: "stale", message: STALE, preview: await toPreview(userId, plan) };
  }
  const merges = resolveDecisions(plan, decisions);
  if (!merges) return { status: "error", message: INVALID_CHOICES };

  try {
    const written = await writeImport(userId, plan, merges);
    return { status: "done", report: { ...written, duplicates: plan.duplicates } };
  } catch (error) {
    if (error instanceof LostAccess) return { status: "error", message: ACCOUNT_UNAVAILABLE };
    if (error instanceof StalePlan || isDuplicateImport(error)) return staleResult(userId, request);
    throw error;
  }
}
