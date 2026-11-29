"use server";

import { revalidatePath } from "next/cache";
import type { ActionState } from "@/actions/action-state";
import { validationFailure } from "@/actions/validation-failure";
import {
  archiveOwnedAccount,
  createOwnedAccount,
  deleteOwnedAccount,
  restoreOwnedAccount,
  updateOwnedAccount,
} from "@/lib/accounts/service";
import { requireAuth } from "@/lib/auth/guards";
import { RULES_PATH } from "@/lib/navigation";
import {
  accountFormSchema,
  accountIdSchema,
  deleteAccountSchema,
} from "@/lib/validations/account";

// Chaque action est une route publique : `requireAuth` y est toujours appelé en
// premier, et l'identité de la personne vient uniquement de sa session.

/** Rafraîchit les pages qui affichent les comptes. */
function refreshPages(): void {
  revalidatePath("/comptes");
  revalidatePath(RULES_PATH);
  revalidatePath("/");
}

/** Lit les champs d'un compte envoyés par le formulaire. */
function readAccountFields(formData: FormData) {
  return {
    name: formData.get("name"),
    type: formData.get("type"),
    scope: formData.get("scope"),
    initialBalance: formData.get("initialBalance"),
    initialBalanceDate: formData.get("initialBalanceDate"),
  };
}

/** Applique une opération au compte désigné par le formulaire. */
async function onAccount(
  formData: FormData,
  operate: (userId: string, accountId: string) => Promise<ActionState>,
): Promise<ActionState> {
  const { user } = await requireAuth();

  const parsed = accountIdSchema.safeParse({ accountId: formData.get("accountId") });
  if (!parsed.success) return validationFailure(parsed.error);

  const result = await operate(user.id, parsed.data.accountId);
  refreshPages();
  return result;
}

/** Crée un compte. */
export async function createAccount(
  _previous: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const { user } = await requireAuth();

  const parsed = accountFormSchema.safeParse(readAccountFields(formData));
  if (!parsed.success) return validationFailure(parsed.error);

  const result = await createOwnedAccount(user.id, parsed.data);
  refreshPages();
  return result;
}

/** Modifie un compte. */
export async function updateAccount(
  _previous: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const { user } = await requireAuth();

  const target = accountIdSchema.safeParse({ accountId: formData.get("accountId") });
  if (!target.success) return validationFailure(target.error);
  const parsed = accountFormSchema.safeParse(readAccountFields(formData));
  if (!parsed.success) return validationFailure(parsed.error);

  const result = await updateOwnedAccount(user.id, target.data.accountId, parsed.data);
  refreshPages();
  return result;
}

/** Archive un compte. */
export async function archiveAccount(
  _previous: ActionState,
  formData: FormData,
): Promise<ActionState> {
  return onAccount(formData, archiveOwnedAccount);
}

/** Réactive un compte archivé. */
export async function restoreAccount(
  _previous: ActionState,
  formData: FormData,
): Promise<ActionState> {
  return onAccount(formData, restoreOwnedAccount);
}

/** Supprime définitivement un compte, après saisie de son nom. */
export async function deleteAccount(
  _previous: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const { user } = await requireAuth();

  const parsed = deleteAccountSchema.safeParse({
    accountId: formData.get("accountId"),
    confirmation: formData.get("confirmation"),
  });
  if (!parsed.success) return validationFailure(parsed.error);

  const result = await deleteOwnedAccount(user.id, parsed.data.accountId, parsed.data.confirmation);
  refreshPages();
  return result;
}
