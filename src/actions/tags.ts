"use server";

import { revalidatePath } from "next/cache";
import type { ActionState } from "@/actions/action-state";
import { validationFailure } from "@/actions/validation-failure";
import { requireAuth } from "@/lib/auth/guards";
import { RULES_PATH } from "@/lib/navigation";
import { createOwnedTag, deleteOwnedTag, updateOwnedTag } from "@/lib/tags/service";
import { tagFormSchema, tagIdSchema } from "@/lib/validations/tag";

// Chaque action est une route publique : `requireAuth` y est toujours appelé en
// premier, et l'identité de la personne vient uniquement de sa session.

/** Lit les champs d'un tag envoyés par le formulaire. */
function readTagFields(formData: FormData) {
  return {
    name: formData.get("name"),
    color: formData.get("color"),
    nature: formData.get("nature"),
  };
}

/** Crée un tag. */
export async function createTag(_previous: ActionState, formData: FormData): Promise<ActionState> {
  const { user } = await requireAuth();

  const parsed = tagFormSchema.safeParse(readTagFields(formData));
  if (!parsed.success) return validationFailure(parsed.error);

  const result = await createOwnedTag(user.id, parsed.data);
  revalidatePath(RULES_PATH);
  return result;
}

/** Modifie un tag. */
export async function updateTag(_previous: ActionState, formData: FormData): Promise<ActionState> {
  const { user } = await requireAuth();

  const target = tagIdSchema.safeParse({ tagId: formData.get("tagId") });
  if (!target.success) return validationFailure(target.error);
  const parsed = tagFormSchema.safeParse(readTagFields(formData));
  if (!parsed.success) return validationFailure(parsed.error);

  const result = await updateOwnedTag(user.id, target.data.tagId, parsed.data);
  revalidatePath(RULES_PATH);
  return result;
}

/** Supprime un tag. */
export async function deleteTag(_previous: ActionState, formData: FormData): Promise<ActionState> {
  const { user } = await requireAuth();

  const target = tagIdSchema.safeParse({ tagId: formData.get("tagId") });
  if (!target.success) return validationFailure(target.error);

  const result = await deleteOwnedTag(user.id, target.data.tagId);
  revalidatePath(RULES_PATH);
  return result;
}
