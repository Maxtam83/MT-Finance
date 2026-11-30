import type { ImportDecision } from "@/lib/import/preview";
import type { Assignment } from "@/lib/import/reconcile";

/**
 * Fusions à enregistrer d'après les choix reçus. Une fusion automatique est
 * conservée sauf demande de création. Chaque conflit doit être tranché, parmi ses
 * seules saisies proposées, et une saisie ne sert qu'une fois. `null` sinon.
 */
export function resolveDecisions(
  { merges, conflicts }: Assignment,
  decisions: readonly ImportDecision[],
): Map<number, string> | null {
  const resolved = new Map(merges);
  const decided = new Set<number>();

  for (const decision of decisions) {
    const { index } = decision;
    if (decided.has(index)) return null;
    decided.add(index);

    const candidates = conflicts.get(index);
    // Sur une fusion automatique, le seul choix possible est de ne pas fusionner.
    if (!candidates) {
      if (!merges.has(index) || decision.action !== "create") return null;
      resolved.delete(index);
    } else if (decision.action === "merge") {
      if (!candidates.includes(decision.manualId)) return null;
      resolved.set(index, decision.manualId);
    }
  }

  const isComplete = [...conflicts.keys()].every((index) => decided.has(index));
  const used = new Set(resolved.values());
  return isComplete && used.size === resolved.size ? resolved : null;
}
