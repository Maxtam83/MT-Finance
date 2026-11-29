"use server";

import { revalidatePath } from "next/cache";
import { headers } from "next/headers";
import type { ActionState } from "@/actions/action-state";
import { requireAuth } from "@/lib/auth/guards";
import { auth } from "@/lib/auth/server";
import { SETTINGS_PATH } from "@/lib/navigation";

/**
 * Ferme toutes les sessions de la personne connectée, sauf celle en cours.
 * L'action ne lit aucune donnée du formulaire : la session désigne à la fois la
 * personne et la connexion à garder.
 */
export async function disconnectOtherSessions(): Promise<ActionState> {
  await requireAuth();

  await auth.api.revokeOtherSessions({ headers: await headers() });

  revalidatePath(SETTINGS_PATH);
  return { status: "success", message: "Les autres appareils sont déconnectés." };
}
