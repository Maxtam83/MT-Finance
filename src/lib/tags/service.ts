import "server-only";
import type { ActionState } from "@/actions/action-state";
import { prisma } from "@/lib/prisma";
import { failure, success } from "@/lib/results";
import type { TagInput } from "@/lib/validations/tag";

/* Les tags sont privés : chaque lecture et écriture filtre sur leur propriétaire. */

const TAG_UNAVAILABLE = "Tag introuvable.";
const DUPLICATE_NAME = "Vous avez déjà un tag portant ce nom.";

/** Indique si un autre tag de la personne porte déjà ce nom, majuscules ignorées. */
async function isNameTaken(userId: string, name: string, exceptId?: string): Promise<boolean> {
  const tags = await prisma.tag.findMany({ where: { userId }, select: { id: true, name: true } });
  const wanted = name.toLocaleLowerCase("fr");
  return tags.some((tag) => tag.id !== exceptId && tag.name.toLocaleLowerCase("fr") === wanted);
}

/** Crée un tag. */
export async function createOwnedTag(userId: string, input: TagInput): Promise<ActionState> {
  if (await isNameTaken(userId, input.name)) return failure(DUPLICATE_NAME);

  await prisma.tag.create({ data: { ...input, userId }, select: { id: true } });
  return success("Tag créé.");
}

/** Modifie un tag ; les transactions et les règles qui l'utilisent le suivent. */
export async function updateOwnedTag(
  userId: string,
  tagId: string,
  input: TagInput,
): Promise<ActionState> {
  if (await isNameTaken(userId, input.name, tagId)) return failure(DUPLICATE_NAME);

  const { count } = await prisma.tag.updateMany({ where: { id: tagId, userId }, data: input });
  return count === 1 ? success("Tag mis à jour.") : failure(TAG_UNAVAILABLE);
}

/**
 * Supprime un tag. La base retire seulement l'étiquette des transactions et des
 * règles : aucune d'elles n'est effacée.
 */
export async function deleteOwnedTag(userId: string, tagId: string): Promise<ActionState> {
  const { count } = await prisma.tag.deleteMany({ where: { id: tagId, userId } });
  return count === 1
    ? success("Tag supprimé. Les transactions sont conservées.")
    : failure(TAG_UNAVAILABLE);
}
