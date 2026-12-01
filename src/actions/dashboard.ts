"use server";

import { requireAuth } from "@/lib/auth/guards";
import { listDashboardOperations } from "@/lib/dashboard/queries";
import type { OperationPage, OperationQuery } from "@/lib/dashboard/types";
import { operationQuerySchema } from "@/lib/validations/dashboard";

/**
 * Opérations derrière une part de camembert. Une action plutôt qu'une page : les
 * comptes et le tag choisis ne figurent dans aucune adresse. La route est
 * publique : l'identité de la personne vient uniquement de sa session.
 */
export async function listTagOperations(query: OperationQuery): Promise<OperationPage | null> {
  const { user } = await requireAuth();

  const parsed = operationQuerySchema.safeParse(query);
  return parsed.success ? listDashboardOperations(user.id, parsed.data) : null;
}
