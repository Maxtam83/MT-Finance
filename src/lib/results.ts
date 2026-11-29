import type { ActionState } from "@/actions/action-state";

/** Construit le résultat d'une action refusée. */
export function failure(message: string): ActionState {
  return { status: "error", message };
}

/** Construit le résultat d'une action réussie. */
export function success(message: string): ActionState {
  return { status: "success", message };
}
