import "server-only";
import type { Prisma } from "@/generated/prisma/client";
import { readAccountName } from "@/lib/joint-accounts/queries";
import { prisma } from "@/lib/prisma";

/*
 * Chaque membre d'un compte, propriétaire ou personne invitée, en lit les
 * opérations. Il peut les écrire tant que le compte n'est pas archivé.
 */

/** Comptes dont la personne est membre. */
export function memberAccounts(userId: string): Prisma.AccountWhereInput {
  return { members: { some: { userId } } };
}

/**
 * Comptes où la personne peut écrire. Ce critère est répété dans chaque écriture :
 * un partage arrêté ou un archivage survenu entre-temps la bloque.
 */
export function writableAccounts(userId: string): Prisma.AccountWhereInput {
  return { isActive: true, ...memberAccounts(userId) };
}

/** Compte vu par l'un de ses membres, avec la personne dont les tags s'appliquent. */
export interface AccountContext {
  id: string;
  name: string;
  isActive: boolean;
  /** Référent d'un compte joint, sinon propriétaire. */
  referentId: string;
}

export const ACCOUNT_CONTEXT_SELECT = {
  id: true,
  name: true,
  isActive: true,
  tagOwnerId: true,
  members: { select: { userId: true, role: true } },
} satisfies Prisma.AccountSelect;

type StoredContext = Prisma.AccountGetPayload<{ select: typeof ACCOUNT_CONTEXT_SELECT }>;

/** Convertit un compte lu en base. */
export function toAccountContext(account: StoredContext): AccountContext {
  // Tout compte a un propriétaire : la création les écrit ensemble.
  const owner = account.members.find((member) => member.role === "OWNER")!;
  return {
    id: account.id,
    name: readAccountName(account.name),
    isActive: account.isActive,
    referentId: account.tagOwnerId ?? owner.userId,
  };
}

/** Le compte, seulement si la personne en est membre. */
export async function findAccountContext(
  userId: string,
  accountId: string,
): Promise<AccountContext | null> {
  const account = await prisma.account.findFirst({
    where: { id: accountId, ...memberAccounts(userId) },
    select: ACCOUNT_CONTEXT_SELECT,
  });
  return account ? toAccountContext(account) : null;
}

/**
 * Tags que la personne peut poser sur un compte. Seuls ceux du référent y ont
 * cours. L'autre membre d'un compte joint ne choisit que parmi ceux déjà visibles
 * sur ce compte : la liste complète des tags du référent lui reste privée.
 */
export function allowedTagFilter(userId: string, account: AccountContext): Prisma.TagWhereInput {
  if (account.referentId === userId) return { userId };
  return { userId: account.referentId, transactions: { some: { accountId: account.id } } };
}

/** Indique si le tag peut être posé sur le compte par cette personne. */
export async function isTagAllowed(
  userId: string,
  account: AccountContext,
  tagId: string,
): Promise<boolean> {
  const where = { AND: [{ id: tagId }, allowedTagFilter(userId, account)] };
  return (await prisma.tag.count({ where })) === 1;
}
