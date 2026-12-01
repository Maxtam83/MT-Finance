import "server-only";
import type { Prisma } from "@/generated/prisma/client";
import { LIQUID_ACCOUNT_TYPES } from "@/lib/accounts/constants";
import { tryDecrypt } from "@/lib/crypto";
import { addDays, dayToTime, timeToDay } from "@/lib/dashboard/period";
import type {
  DashboardData,
  DashboardMovement,
  MovementKind,
  OperationPage,
  OperationQuery,
} from "@/lib/dashboard/types";
import { readAccountName } from "@/lib/joint-accounts/queries";
import { prisma } from "@/lib/prisma";
import { memberAccounts } from "@/lib/transactions/access";
import { BALANCE_STATUSES } from "@/lib/transactions/constants";
import { UNREADABLE_LABEL } from "@/lib/transactions/queries";

/** Comptes du tableau de bord : liquides, actifs, et dont la personne est membre. */
function dashboardAccounts(userId: string): Prisma.AccountWhereInput {
  return {
    isActive: true,
    type: { in: [...LIQUID_ACCOUNT_TYPES] },
    ...memberAccounts(userId),
  };
}

/**
 * Opérations que le tableau de bord compte. Les totaux et le détail d'une part
 * partent du même critère : ils ne peuvent pas diverger.
 */
function countedOperations(userId: string): Prisma.TransactionWhereInput {
  return {
    account: dashboardAccounts(userId),
    hiddenAt: null,
    status: { in: BALANCE_STATUSES },
  };
}

/** Sommes par compte, date, type et tag des opérations d'un même sens. */
function sumBySign(where: Prisma.TransactionWhereInput, amount: Prisma.IntFilter) {
  return prisma.transaction.groupBy({
    by: ["accountId", "date", "type", "tagId"],
    where: { ...where, amount },
    _sum: { amount: true },
  });
}

/** Sens d'une somme ; un virement interne reste à part, quel que soit son signe. */
function kindOf(type: string, isOutflow: boolean): MovementKind {
  if (type === "INTERNAL_TRANSFER") return "TRANSFER";
  return isOutflow ? "EXPENSE" : "INCOME";
}

/**
 * Comptes, tags et mouvements de la personne, d'après lesquels le navigateur
 * calcule le tableau de bord. Tout l'historique est lu, car le solde d'une
 * période dépend de ce qui la précède. Aucun libellé n'est lu ni envoyé.
 */
export async function getDashboardData(userId: string): Promise<DashboardData> {
  const accounts = await prisma.account.findMany({
    where: dashboardAccounts(userId),
    orderBy: { createdAt: "asc" },
    select: {
      id: true,
      name: true,
      type: true,
      scope: true,
      initialBalance: true,
      initialBalanceDate: true,
      _count: { select: { members: true } },
    },
  });
  const where: Prisma.TransactionWhereInput = {
    ...countedOperations(userId),
    accountId: { in: accounts.map((account) => account.id) },
  };
  const [outflows, inflows, tags] = await Promise.all([
    sumBySign(where, { lt: 0 }),
    sumBySign(where, { gt: 0 }),
    // Les siens, plus ceux d'un référent déjà visibles sur un compte joint.
    prisma.tag.findMany({
      where: { OR: [{ userId }, { transactions: { some: where } }] },
      select: { id: true, name: true, color: true, nature: true, userId: true },
    }),
  ]);

  const knownTags = new Set(tags.map((tag) => tag.id));
  const movements = new Map<string, DashboardMovement>();
  for (const [rows, isOutflow] of [
    [outflows, true],
    [inflows, false],
  ] as const) {
    for (const row of rows) {
      const kind = kindOf(row.type, isOutflow);
      const day = timeToDay(row.date.getTime());
      // Le tag d'un virement ne sert à aucun calcul : il n'est pas envoyé.
      const tagId = kind !== "TRANSFER" && row.tagId && knownTags.has(row.tagId) ? row.tagId : null;
      const key = [row.accountId, day, kind, tagId].join("|");
      const movement = movements.get(key) ?? {
        accountId: row.accountId,
        day,
        tagId,
        kind,
        amount: 0,
      };
      movement.amount += row._sum.amount!;
      movements.set(key, movement);
    }
  }

  return {
    accounts: accounts.map((account) => ({
      id: account.id,
      name: readAccountName(account.name),
      type: account.type,
      scope: account.scope,
      isShared: account._count.members > 1,
      initialBalance: account.initialBalance,
      startDay: timeToDay(account.initialBalanceDate.getTime()),
    })),
    tags: tags
      .map(({ userId: ownerId, nature, ...tag }) => ({
        ...tag,
        isPleasure: nature === "PLEASURE",
        isShared: ownerId !== userId,
      }))
      .sort((first, second) => first.name.localeCompare(second.name, "fr")),
    movements: [...movements.values()],
  };
}

/** Texte déchiffré d'une opération : son libellé de substitution, sinon celui d'origine. */
function readLabel({ rawLabel, customLabel }: { rawLabel: string; customLabel: string | null }) {
  return (customLabel === null ? null : tryDecrypt(customLabel)) ?? tryDecrypt(rawLabel);
}

/**
 * Opérations derrière une part de camembert, de la plus récente à la plus
 * ancienne. Un compte dont la personne n'est pas membre est simplement ignoré.
 */
export async function listDashboardOperations(
  userId: string,
  { from, to, accountIds, tagId, direction, limit }: OperationQuery,
): Promise<OperationPage> {
  const rows = await prisma.transaction.findMany({
    where: {
      ...countedOperations(userId),
      accountId: { in: accountIds },
      type: { not: "INTERNAL_TRANSFER" },
      amount: direction === "expense" ? { lt: 0 } : { gt: 0 },
      tagId,
      // La borne de fin comprend toute la journée.
      date: { gte: new Date(dayToTime(from)), lt: new Date(dayToTime(addDays(to, 1))) },
    },
    orderBy: [{ date: "desc" }, { createdAt: "desc" }, { id: "desc" }],
    take: limit + 1,
    select: {
      id: true,
      rawLabel: true,
      customLabel: true,
      amount: true,
      date: true,
      accountId: true,
      account: { select: { name: true } },
    },
  });

  return {
    hasMore: rows.length > limit,
    rows: rows.slice(0, limit).map((row) => ({
      id: row.id,
      label: readLabel(row) ?? UNREADABLE_LABEL,
      amount: row.amount,
      day: timeToDay(row.date.getTime()),
      accountId: row.accountId,
      accountName: readAccountName(row.account.name),
    })),
  };
}
