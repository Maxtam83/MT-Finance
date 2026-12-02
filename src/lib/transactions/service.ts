import "server-only";
import { randomUUID } from "node:crypto";
import type { ActionState } from "@/actions/action-state";
import type { Prisma } from "@/generated/prisma/client";
import { encrypt, tryDecrypt } from "@/lib/crypto";
import { prisma } from "@/lib/prisma";
import { failure, success } from "@/lib/results";
import { findRuleOutcome } from "@/lib/rules/engine";
import { hasDerivedType, importedType } from "@/lib/rules/matching";
import type { Outcome } from "@/lib/rules/matching";
import {
  ACCOUNT_CONTEXT_SELECT,
  findAccountContext,
  isTagAllowed,
  toAccountContext,
  writableAccounts,
} from "@/lib/transactions/access";
import type { AccountContext } from "@/lib/transactions/access";
import { countLabel } from "@/lib/format";
import type { RemovalMode } from "@/lib/transactions/constants";
import type {
  BulkTransactionInput,
  TransactionEditInput,
  TransactionInput,
} from "@/lib/validations/transaction";

const ACCOUNT_UNAVAILABLE = "Compte indisponible.";
const TRANSACTION_UNAVAILABLE = "Opération introuvable.";
const TAG_REFUSED = "Tag indisponible sur ce compte.";
const STALE = "Cette opération a changé depuis son affichage : rouvrez-la avant de la modifier.";
// Protège le compte auquel la personne n'a pas accès, par exemple le compte
// personnel d'où part un virement vers un compte joint.
const LINKED_LOCKED =
  "Ce virement est lié à un compte archivé ou auquel vous n'avez pas accès : son montant, sa date, son type et sa suppression sont bloqués.";

/** Refus levé pendant une écriture groupée, pour l'annuler entièrement. */
class Refusal extends Error {}

/** Exécute des écritures indivisibles ; un `Refusal` les annule toutes. */
async function writeAtomically(
  work: (tx: Prisma.TransactionClient) => Promise<string>,
): Promise<ActionState> {
  try {
    return success(await prisma.$transaction(work));
  } catch (error) {
    if (error instanceof Refusal) return failure(error.message);
    throw error;
  }
}

/** Exige qu'une écriture conditionnelle ait atteint exactement sa ligne. */
function assertWritten({ count }: { count: number }): void {
  if (count !== 1) throw new Refusal(STALE);
}

/** Champs d'une opération non verrouillée, tels que les règles les donnent. */
function fromOutcome({ tagId, label }: Outcome) {
  return { tagId, customLabel: label === null ? null : encrypt(label), isManualEdit: false };
}

/**
 * Tag et libellé donnés à une opération saisie. Un tag choisi à la main la
 * verrouille ; sinon, ou si ce tag n'a pas cours sur le compte, les règles du
 * référent s'appliquent.
 */
async function categorize(
  userId: string,
  account: AccountContext,
  label: string,
  chosenTagId: string | null,
) {
  if (chosenTagId !== null && (await isTagAllowed(userId, account, chosenTagId))) {
    return { tagId: chosenTagId, customLabel: null, isManualEdit: true };
  }
  return fromOutcome(await findRuleOutcome(account.referentId, account.id, label));
}

/** Saisit une opération, ou les deux mouvements miroirs d'un virement. */
export async function createManualTransaction(
  userId: string,
  input: TransactionInput,
): Promise<ActionState> {
  const source = await findAccountContext(userId, input.accountId);
  if (!source?.isActive) return failure(ACCOUNT_UNAVAILABLE);

  let destination: AccountContext | null = null;
  if (input.destinationId !== null) {
    destination = await findAccountContext(userId, input.destinationId);
    if (!destination?.isActive) return failure("Compte de destination indisponible.");
  }
  if (input.tagId !== null && !(await isTagAllowed(userId, source, input.tagId))) {
    return failure(TAG_REFUSED);
  }

  const transferId = destination ? randomUUID() : null;
  const signed = input.type === "INCOME" ? input.amount : -input.amount;
  const sides = [
    { account: source, amount: signed },
    ...(destination ? [{ account: destination, amount: input.amount }] : []),
  ];
  const rows = await Promise.all(
    sides.map(async ({ account, amount }) => ({
      accountId: account.id,
      amount,
      date: input.date,
      type: input.type,
      status: "MANUAL",
      // Chaque côté chiffre le libellé séparément : les deux valeurs diffèrent.
      rawLabel: encrypt(input.label),
      transferId,
      ...(await categorize(userId, account, input.label, input.tagId)),
    })),
  );

  return writeAtomically(async (tx) => {
    for (const data of rows) {
      const usable = await tx.account.count({
        where: { id: data.accountId, ...writableAccounts(userId) },
      });
      if (usable !== 1) throw new Refusal(ACCOUNT_UNAVAILABLE);
      await tx.transaction.create({ data, select: { id: true } });
    }
    return destination ? "Virement enregistré sur les deux comptes." : "Opération enregistrée.";
  });
}

/** Opération que la personne peut écrire, et l'autre côté de son virement. */
async function findWritable(userId: string, transactionId: string, isHidden: boolean) {
  const include = { account: { select: ACCOUNT_CONTEXT_SELECT } } as const;
  const transaction = await prisma.transaction.findFirst({
    where: {
      id: transactionId,
      hiddenAt: isHidden ? { not: null } : null,
      account: writableAccounts(userId),
    },
    include,
  });
  if (!transaction) return null;

  const counterpart = transaction.transferId
    ? await prisma.transaction.findFirst({
        where: { transferId: transaction.transferId, id: { not: transaction.id } },
        include,
      })
    : null;
  const isCounterpartLocked =
    counterpart !== null &&
    (!counterpart.account.isActive ||
      !counterpart.account.members.some((member) => member.userId === userId));

  return { transaction, counterpart, isCounterpartLocked };
}

/** Jour d'une date, au format AAAA-MM-JJ. */
function toDay(date: Date): string {
  return date.toISOString().slice(0, 10);
}

/** Montant signé selon le type ; un virement garde le sens qu'avait l'opération. */
function signAmount(type: string, amount: number, previous: number): number {
  if (type === "EXPENSE") return -amount;
  if (type === "INCOME") return amount;
  return previous < 0 ? -amount : amount;
}

/**
 * Modifie une opération. Le libellé bancaire d'origine n'est jamais écrit. Dès
 * que le tag ou le libellé de substitution change, les règles ne la touchent plus.
 */
export async function updateOwnTransaction(
  userId: string,
  transactionId: string,
  input: TransactionEditInput,
): Promise<ActionState> {
  const found = await findWritable(userId, transactionId, false);
  if (!found) return failure(TRANSACTION_UNAVAILABLE);
  const { transaction, counterpart, isCounterpartLocked } = found;
  // Entre-temps, une règle ou l'autre membre a pu la modifier.
  if (transaction.updatedAt.toISOString() !== input.version) return failure(STALE);

  const isTagChanged = input.tagId !== transaction.tagId;
  if (
    isTagChanged &&
    input.tagId !== null &&
    !(await isTagAllowed(userId, toAccountContext(transaction.account), input.tagId))
  ) {
    return failure(TAG_REFUSED);
  }
  const currentLabel =
    transaction.customLabel === null ? null : tryDecrypt(transaction.customLabel);
  const isLabelChanged = input.customLabel !== currentLabel;

  const amount = signAmount(input.type, input.amount, transaction.amount);
  // Le jour inchangé conserve l'heure d'origine d'une opération importée.
  const isDayChanged = toDay(input.date) !== toDay(transaction.date);
  const date = isDayChanged ? input.date : transaction.date;
  const isUnlinking = counterpart !== null && input.type !== "INTERNAL_TRANSFER";
  const isMirrorTouched =
    counterpart !== null && (isUnlinking || amount !== transaction.amount || isDayChanged);

  if (isMirrorTouched && isCounterpartLocked) return failure(LINKED_LOCKED);
  if (isUnlinking && !input.confirmUnlink) {
    return failure("Cochez la case pour confirmer le retrait du mouvement lié.");
  }

  return writeAtomically(async (tx) => {
    assertWritten(
      await tx.transaction.updateMany({
        where: {
          id: transaction.id,
          updatedAt: transaction.updatedAt,
          account: writableAccounts(userId),
        },
        data: {
          amount,
          date,
          type: input.type,
          // Un type corrigé à la main n'est plus recalculé par les règles.
          ...(input.type === transaction.type ? {} : { isTypeLocked: true }),
          ...(isTagChanged ? { tagId: input.tagId } : {}),
          ...(isLabelChanged
            ? { customLabel: input.customLabel === null ? null : encrypt(input.customLabel) }
            : {}),
          ...(isTagChanged || isLabelChanged ? { isManualEdit: true } : {}),
          ...(isUnlinking ? { transferId: null } : {}),
        },
      }),
    );
    if (!counterpart || !isMirrorTouched) return "Opération mise à jour.";

    const where = { id: counterpart.id, account: writableAccounts(userId) };
    if (!isUnlinking) {
      // Après import, chaque côté porte la date de son relevé : elle n'est
      // reportée sur l'autre que si la personne la change.
      const data = { amount: -amount, ...(isDayChanged ? { date } : {}) };
      assertWritten(await tx.transaction.updateMany({ where, data }));
      return "Virement mis à jour sur les deux comptes.";
    }
    // Un mouvement importé est masqué : un nouvel import ne doit pas le recréer.
    assertWritten(
      counterpart.importHash === null
        ? await tx.transaction.deleteMany({ where })
        : await tx.transaction.updateMany({
            where,
            data: { hiddenAt: new Date(), transferId: null },
          }),
    );
    return "Opération mise à jour ; le mouvement lié a été retiré.";
  });
}

/** Supprime ou masque une opération, avec l'autre côté de son virement. */
export async function removeOwnTransaction(
  userId: string,
  transactionId: string,
  mode: RemovalMode,
  now: Date = new Date(),
): Promise<ActionState> {
  const found = await findWritable(userId, transactionId, false);
  if (!found) return failure(TRANSACTION_UNAVAILABLE);
  const { transaction, counterpart, isCounterpartLocked } = found;
  if (isCounterpartLocked) return failure(LINKED_LOCKED);

  const sides = counterpart ? [transaction, counterpart] : [transaction];
  if (mode === "hide" && sides.every((side) => side.importHash === null)) {
    return failure("Seule une opération importée peut être masquée.");
  }

  return writeAtomically(async (tx) => {
    for (const { id } of sides) {
      const where = { id, hiddenAt: null, account: writableAccounts(userId) };
      assertWritten(
        mode === "hide"
          ? await tx.transaction.updateMany({ where, data: { hiddenAt: now } })
          : await tx.transaction.deleteMany({ where }),
      );
    }
    const done = mode === "hide" ? "masqué" : "supprimé";
    return counterpart
      ? `Les deux mouvements du virement sont ${done}s.`
      : `Opération ${done}e.`;
  });
}

/** Réaffiche une opération masquée, puis lui applique les règles actuelles. */
export async function restoreHiddenTransaction(
  userId: string,
  transactionId: string,
): Promise<ActionState> {
  const found = await findWritable(userId, transactionId, true);
  if (!found) return failure(TRANSACTION_UNAVAILABLE);
  const { transaction, counterpart, isCounterpartLocked } = found;
  if (isCounterpartLocked) return failure(LINKED_LOCKED);

  // Les règles ont pu changer pendant qu'elle était masquée.
  const sides = await Promise.all(
    (counterpart ? [transaction, counterpart] : [transaction]).map(async (side) => {
      const rawLabel = tryDecrypt(side.rawLabel);
      if (side.isManualEdit || rawLabel === null) return { id: side.id, data: {} };
      const { id: accountId, referentId } = toAccountContext(side.account);
      const outcome = await findRuleOutcome(referentId, accountId, rawLabel);
      const typeData = hasDerivedType(side)
        ? { type: importedType(side.amount, outcome.isTransfer) }
        : {};
      return { id: side.id, data: { ...fromOutcome(outcome), ...typeData } };
    }),
  );

  return writeAtomically(async (tx) => {
    for (const { id, data } of sides) {
      assertWritten(
        await tx.transaction.updateMany({
          where: { id, hiddenAt: { not: null }, account: writableAccounts(userId) },
          data: { ...data, hiddenAt: null },
        }),
      );
    }
    return "Opération restaurée.";
  });
}

/** Accord d'un participe passé féminin avec le nombre d'opérations. */
function agree(count: number, singular: string): string {
  return count > 1 ? `${singular}s` : singular;
}

/** Bilan d'une action en lot ; les opérations laissées de côté sont comptées à part. */
function summarizeBulk(done: number, total: number, participle: string): string {
  const left = total - done;
  const head = `${countLabel(done, "opération")} ${agree(done, participle)}.`;
  // Introuvables, masquées entre-temps, ou verrouillées par un virement lié.
  return left === 0 ? head : `${head} ${countLabel(left, "autre")} ${agree(left, "ignorée")}.`;
}

/**
 * Pose, change ou retire le tag, ou le libellé de substitution, de plusieurs
 * opérations d'un même compte. Comme une modification à la main, elle les protège
 * des règles. Les opérations masquées ou devenues inaccessibles sont ignorées.
 */
export async function updateManyTransactions(
  userId: string,
  input: Exclude<BulkTransactionInput, { operation: "delete" }>,
): Promise<ActionState> {
  const account = await findAccountContext(userId, input.accountId);
  if (!account?.isActive) return failure(ACCOUNT_UNAVAILABLE);
  if (
    input.operation === "tag" &&
    input.tagId !== null &&
    !(await isTagAllowed(userId, account, input.tagId))
  ) {
    return failure(TAG_REFUSED);
  }

  const where = (ids: string[]) => ({
    id: { in: ids },
    accountId: account.id,
    hiddenAt: null,
    account: writableAccounts(userId),
  });
  const results =
    input.operation === "tag"
      ? [
          await prisma.transaction.updateMany({
            where: where(input.transactionIds),
            data: { tagId: input.tagId, isManualEdit: true },
          }),
        ]
      : // Chaque libellé est chiffré séparément : deux valeurs identiques ne se reconnaissent pas.
        await prisma.$transaction(
          input.transactionIds.map((id) =>
            prisma.transaction.updateMany({
              where: where([id]),
              data: {
                customLabel: input.customLabel === null ? null : encrypt(input.customLabel),
                isManualEdit: true,
              },
            }),
          ),
        );

  const done = results.reduce((sum, { count }) => sum + count, 0);
  if (done === 0) return failure(TRANSACTION_UNAVAILABLE);
  return success(summarizeBulk(done, input.transactionIds.length, "modifiée"));
}

/**
 * Supprime ou masque plusieurs opérations d'un même compte. Seules les opérations
 * importées peuvent être masquées : les saisies sont supprimées. Chaque opération
 * est traitée comme seule, avec son virement lié ; un refus n'arrête pas les autres.
 */
export async function removeManyTransactions(
  userId: string,
  accountId: string,
  transactionIds: string[],
  mode: RemovalMode,
  now: Date = new Date(),
): Promise<ActionState> {
  const rows = await prisma.transaction.findMany({
    where: {
      id: { in: transactionIds },
      accountId,
      hiddenAt: null,
      account: writableAccounts(userId),
    },
    select: { id: true, importHash: true },
  });

  let done = 0;
  const refusals: string[] = [];
  for (const { id, importHash } of rows) {
    const result = await removeOwnTransaction(
      userId,
      id,
      mode === "hide" && importHash !== null ? "hide" : "delete",
      now,
    );
    if (result.status === "error") refusals.push(result.message);
    else done += 1;
  }

  if (done === 0) return failure(refusals[0] ?? TRANSACTION_UNAVAILABLE);
  return success(summarizeBulk(done, transactionIds.length, mode === "hide" ? "retirée" : "supprimée"));
}
