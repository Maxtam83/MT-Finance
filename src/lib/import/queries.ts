import "server-only";
import type { Prisma } from "@/generated/prisma/client";
import { LIQUID_ACCOUNT_TYPES } from "@/lib/accounts/constants";
import { readAccountName } from "@/lib/joint-accounts/queries";
import { prisma } from "@/lib/prisma";
import { writableAccounts } from "@/lib/transactions/access";

/** Compte qui peut recevoir un relevé. */
export interface ImportAccount {
  id: string;
  name: string;
  type: string;
  currency: string;
  isShared: boolean;
}

/**
 * Comptes actifs, courants, professionnels ou d'épargne, dont la personne est
 * membre. PEA, PEE et cryptoactifs ont une valeur variable : ils se tiennent à la
 * main.
 */
export function importableAccounts(userId: string): Prisma.AccountWhereInput {
  return { ...writableAccounts(userId), type: { in: [...LIQUID_ACCOUNT_TYPES] } };
}

/** Comptes proposés comme destination d'un relevé. */
export async function listImportAccounts(userId: string): Promise<ImportAccount[]> {
  const accounts = await prisma.account.findMany({
    where: importableAccounts(userId),
    orderBy: { createdAt: "asc" },
    select: { id: true, name: true, type: true, currency: true, tagOwnerId: true },
  });

  return accounts.map(({ name, tagOwnerId, ...account }) => ({
    ...account,
    name: readAccountName(name),
    isShared: tagOwnerId !== null,
  }));
}
