"use server";

import { revalidatePath } from "next/cache";
import { requireAuth } from "@/lib/auth/guards";
import type { CommitResult, PreviewResult } from "@/lib/import/preview";
import { analyzeStatement, commitStatement } from "@/lib/import/service";
import {
  describeImportError,
  importCommitSchema,
  importRequestSchema,
} from "@/lib/validations/import";

// Chaque action est une route publique : `requireAuth` y est toujours appelé en
// premier, et l'identité de la personne vient uniquement de sa session. Le
// paramètre est traité comme inconnu, quel que soit ce que la page envoie.

/** Montre ce qu'un relevé, déjà lu par le navigateur, ajouterait au compte. */
export async function previewImport(request: unknown): Promise<PreviewResult> {
  const { user } = await requireAuth();

  const parsed = importRequestSchema.safeParse(request);
  if (!parsed.success) return { status: "error", message: describeImportError(parsed.error) };

  return analyzeStatement(user.id, parsed.data);
}

/** Enregistre l'import d'après le récapitulatif et les choix de la personne. */
export async function confirmImport(request: unknown): Promise<CommitResult> {
  const { user } = await requireAuth();

  const parsed = importCommitSchema.safeParse(request);
  if (!parsed.success) return { status: "error", message: describeImportError(parsed.error) };

  const result = await commitStatement(user.id, parsed.data);
  if (result.status === "done") revalidatePath("/", "layout");
  return result;
}
