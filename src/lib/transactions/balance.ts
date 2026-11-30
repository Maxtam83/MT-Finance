import "server-only";
import { prisma } from "@/lib/prisma";
import { BALANCE_STATUSES } from "@/lib/transactions/constants";

/** Début du jour (minuit UTC) d'une date. */
export function startOfDay(date: Date): Date {
  return new Date(`${date.toISOString().slice(0, 10)}T00:00:00Z`);
}

/** Ce qu'il faut connaître d'un compte pour calculer son solde. */
export interface BalanceBase {
  id: string;
  /** En centimes, au jour de départ. */
  initialBalance: number;
  initialBalanceDate: Date;
}

/**
 * Solde actuel en centimes : solde initial et opérations comptées depuis le jour
 * de départ, hors opérations masquées. L'appelant vérifie l'accès au compte.
 */
export async function computeBalance(account: BalanceBase): Promise<number> {
  const { _sum } = await prisma.transaction.aggregate({
    where: {
      accountId: account.id,
      hiddenAt: null,
      status: { in: BALANCE_STATUSES },
      date: { gte: startOfDay(account.initialBalanceDate) },
    },
    _sum: { amount: true },
  });
  return account.initialBalance + (_sum.amount ?? 0);
}
