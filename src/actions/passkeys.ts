"use server";

import { revalidatePath } from "next/cache";
import type { ActionState } from "@/actions/action-state";
import { validationFailure } from "@/actions/validation-failure";
import { requireAuth } from "@/lib/auth/guards";
import { SETTINGS_PATH } from "@/lib/navigation";
import { prisma } from "@/lib/prisma";
import { removePasskeySchema, renamePasskeySchema } from "@/lib/validations/passkey";

/** Renomme une passkey de la personne connectée, pour la reconnaître. */
export async function renamePasskey(
  _previous: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const { user } = await requireAuth();

  const parsed = renamePasskeySchema.safeParse({
    passkeyId: formData.get("passkeyId"),
    name: formData.get("name"),
  });
  if (!parsed.success) return validationFailure(parsed.error);

  // Comme pour la suppression, le propriétaire fait partie du filtre.
  const { count } = await prisma.passkey.updateMany({
    where: { id: parsed.data.passkeyId, userId: user.id },
    data: { name: parsed.data.name },
  });

  revalidatePath(SETTINGS_PATH);
  if (count === 0) return { status: "error", message: "Cette passkey n'existe plus." };
  return { status: "success", message: "Passkey renommée." };
}

/**
 * Supprime une passkey de la personne connectée. Aucune connexion récente n'est
 * exigée : après la perte d'un appareil, la révocation doit rester immédiate.
 * Les sessions déjà ouvertes ne sont pas fermées.
 */
export async function removePasskey(
  _previous: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const { user } = await requireAuth();

  const parsed = removePasskeySchema.safeParse({ passkeyId: formData.get("passkeyId") });
  if (!parsed.success) return validationFailure(parsed.error);

  // Le filtre sur le propriétaire fait partie de la suppression : l'identifiant
  // reçu du formulaire ne suffit jamais à atteindre la passkey d'une autre personne.
  const { count } = await prisma.passkey.deleteMany({
    where: { id: parsed.data.passkeyId, userId: user.id },
  });

  revalidatePath(SETTINGS_PATH);
  if (count === 0) return { status: "error", message: "Cette passkey n'existe plus." };
  return { status: "success", message: "Passkey supprimée." };
}
