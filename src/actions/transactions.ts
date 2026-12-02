"use server";

import { revalidatePath } from "next/cache";
import type { ActionState } from "@/actions/action-state";
import { validationFailure } from "@/actions/validation-failure";
import { requireAuth } from "@/lib/auth/guards";
import { listHistory } from "@/lib/transactions/queries";
import type { HistoryPage } from "@/lib/transactions/queries";
import {
  createManualTransaction,
  removeManyTransactions,
  removeOwnTransaction,
  restoreHiddenTransaction,
  updateManyTransactions,
  updateOwnTransaction,
} from "@/lib/transactions/service";
import {
  bulkTransactionSchema,
  historyFilterSchema,
  transactionEditSchema,
  transactionFormSchema,
  transactionIdSchema,
  transactionRemovalSchema,
} from "@/lib/validations/transaction";
import type { HistoryQuery } from "@/lib/validations/transaction";

// Chaque action est une route publique : `requireAuth` y est toujours appelé en
// premier, et l'identité de la personne vient uniquement de sa session.

/** Les soldes, les tags proposés et leurs usages changent : tout est rafraîchi. */
function refreshPages(): void {
  revalidatePath("/", "layout");
}

/** Lit des champs de formulaire ; un champ absent reste `undefined`. */
function readFields(formData: FormData, names: readonly string[]) {
  return Object.fromEntries(names.map((name) => [name, formData.get(name) ?? undefined]));
}

const ENTRY_FIELDS = [
  "accountId",
  "type",
  "amount",
  "date",
  "label",
  "tagId",
  "destinationId",
] as const;

const EDIT_FIELDS = [
  "amount",
  "date",
  "type",
  "customLabel",
  "tagId",
  "version",
  "confirmUnlink",
] as const;

/** Saisit une opération ou un virement interne. */
export async function createTransaction(
  _previous: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const { user } = await requireAuth();

  const parsed = transactionFormSchema.safeParse(readFields(formData, ENTRY_FIELDS));
  if (!parsed.success) return validationFailure(parsed.error);

  const result = await createManualTransaction(user.id, parsed.data);
  refreshPages();
  return result;
}

/** Modifie une opération. */
export async function updateTransaction(
  _previous: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const { user } = await requireAuth();

  const target = transactionIdSchema.safeParse(readFields(formData, ["transactionId"]));
  if (!target.success) return validationFailure(target.error);
  const parsed = transactionEditSchema.safeParse(readFields(formData, EDIT_FIELDS));
  if (!parsed.success) return validationFailure(parsed.error);

  const result = await updateOwnTransaction(user.id, target.data.transactionId, parsed.data);
  refreshPages();
  return result;
}

/** Supprime ou masque une opération. */
export async function removeTransaction(
  _previous: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const { user } = await requireAuth();

  const parsed = transactionRemovalSchema.safeParse(
    readFields(formData, ["transactionId", "mode"]),
  );
  if (!parsed.success) return validationFailure(parsed.error);

  const result = await removeOwnTransaction(user.id, parsed.data.transactionId, parsed.data.mode);
  refreshPages();
  return result;
}

/** Réaffiche une opération masquée. */
export async function restoreTransaction(
  _previous: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const { user } = await requireAuth();

  const parsed = transactionIdSchema.safeParse(readFields(formData, ["transactionId"]));
  if (!parsed.success) return validationFailure(parsed.error);

  const result = await restoreHiddenTransaction(user.id, parsed.data.transactionId);
  refreshPages();
  return result;
}

/** Tag, libellé ou suppression appliqués d'un coup aux opérations sélectionnées d'un compte. */
export async function bulkTransactions(
  _previous: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const { user } = await requireAuth();

  const parsed = bulkTransactionSchema.safeParse({
    ...readFields(formData, ["accountId", "operation", "tagId", "customLabel", "mode"]),
    transactionIds: formData.getAll("transactionIds"),
  });
  if (!parsed.success) return validationFailure(parsed.error);

  const input = parsed.data;
  const result =
    input.operation === "delete"
      ? await removeManyTransactions(user.id, input.accountId, input.transactionIds, input.mode)
      : await updateManyTransactions(user.id, input);
  refreshPages();
  return result;
}

/**
 * Filtre et recherche dans l'historique. Une action plutôt qu'un paramètre
 * d'adresse : le texte cherché ne finit ni dans les journaux de l'hébergeur ni
 * dans l'historique du navigateur.
 */
export async function searchHistory(query: HistoryQuery): Promise<HistoryPage | null> {
  const { user } = await requireAuth();

  const parsed = historyFilterSchema.safeParse(query);
  return parsed.success ? listHistory(user.id, parsed.data) : null;
}
