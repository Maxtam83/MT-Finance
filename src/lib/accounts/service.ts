import "server-only";
import type { ActionState } from "@/actions/action-state";
import { encrypt } from "@/lib/crypto";
import { JOINT_REQUEST_STATUS } from "@/lib/joint-accounts/constants";
import { readAccountName } from "@/lib/joint-accounts/queries";
import { prisma } from "@/lib/prisma";
import { failure, success } from "@/lib/results";
import type { AccountInput } from "@/lib/validations/account";

/*
 * Seul le propriétaire modifie, archive ou supprime un compte. La propriété fait
 * partie du filtre de chaque écriture : un identifiant reçu d'un formulaire ne
 * suffit jamais à atteindre le compte d'une autre personne.
 */

// Même message pour un compte inexistant, d'autrui ou dont on n'est que membre.
const ACCOUNT_UNAVAILABLE = "Compte introuvable.";
const ACCOUNT_SHARED =
  "Ce compte est partagé : arrêtez d'abord le partage avant de le supprimer.";

/** Critère d'un compte dont la personne désignée est propriétaire. */
function ownedBy(userId: string) {
  return { members: { some: { userId, role: "OWNER" } } };
}

/** Crée un compte dont la personne connectée est propriétaire. */
export async function createOwnedAccount(userId: string, input: AccountInput): Promise<ActionState> {
  await prisma.account.create({
    data: {
      ...input,
      name: encrypt(input.name),
      members: { create: { userId, role: "OWNER" } },
    },
    select: { id: true },
  });
  return success("Compte créé.");
}

/** Met à jour les réglages d'un compte. */
export async function updateOwnedAccount(
  userId: string,
  accountId: string,
  input: AccountInput,
): Promise<ActionState> {
  const { count } = await prisma.account.updateMany({
    where: { id: accountId, ...ownedBy(userId) },
    data: { ...input, name: encrypt(input.name) },
  });
  return count === 1 ? success("Compte mis à jour.") : failure(ACCOUNT_UNAVAILABLE);
}

/**
 * Désactive un compte sans rien effacer. Les demandes de partage en attente sont
 * annulées : un compte archivé ne doit pas devenir joint ensuite.
 */
export async function archiveOwnedAccount(
  userId: string,
  accountId: string,
  now: Date = new Date(),
): Promise<ActionState> {
  const [{ count }] = await prisma.$transaction([
    prisma.account.updateMany({
      where: { id: accountId, ...ownedBy(userId) },
      data: { isActive: false },
    }),
    prisma.jointAccountRequest.updateMany({
      where: { accountId, status: JOINT_REQUEST_STATUS.pending, account: ownedBy(userId) },
      data: { status: JOINT_REQUEST_STATUS.cancelled, resolvedAt: now },
    }),
  ]);
  return count === 1
    ? success("Compte archivé. Son historique est conservé.")
    : failure(ACCOUNT_UNAVAILABLE);
}

/** Réactive un compte archivé. */
export async function restoreOwnedAccount(userId: string, accountId: string): Promise<ActionState> {
  const { count } = await prisma.account.updateMany({
    where: { id: accountId, ...ownedBy(userId) },
    data: { isActive: true },
  });
  return count === 1 ? success("Compte réactivé.") : failure(ACCOUNT_UNAVAILABLE);
}

/**
 * Supprime définitivement un compte et tout son historique. La personne doit
 * saisir son nom, et le compte ne doit plus être partagé.
 */
export async function deleteOwnedAccount(
  userId: string,
  accountId: string,
  confirmation: string,
): Promise<ActionState> {
  const account = await prisma.account.findFirst({
    where: { id: accountId, ...ownedBy(userId) },
    select: { name: true, _count: { select: { members: true } } },
  });
  if (!account) return failure(ACCOUNT_UNAVAILABLE);
  if (account._count.members > 1) return failure(ACCOUNT_SHARED);
  if (confirmation.trim() !== readAccountName(account.name)) {
    return failure("Le nom saisi ne correspond pas : rien n'a été supprimé.");
  }

  // La condition est répétée dans la suppression elle-même : un partage validé
  // entre la lecture et l'écriture la bloque.
  const { count } = await prisma.account.deleteMany({
    where: {
      id: accountId,
      members: { some: { userId, role: "OWNER" }, none: { role: "MEMBER" } },
    },
  });
  return count === 1 ? success("Compte supprimé définitivement.") : failure(ACCOUNT_SHARED);
}
