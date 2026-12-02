"use client";

import { useState } from "react";

/**
 * Sélection de plusieurs lignes d'une liste. Seules les lignes encore affichées
 * comptent : une ligne supprimée ou filtrée sort d'elle-même de la sélection.
 */
export function useRowSelection(shownIds: readonly string[]) {
  const [isActive, setActive] = useState(false);
  const [picked, setPicked] = useState<ReadonlySet<string>>(new Set());
  const selectedIds = shownIds.filter((id) => picked.has(id));

  return {
    isActive,
    selectedIds,
    isSelected: (id: string) => picked.has(id),
    toggle: (id: string) =>
      setPicked((current) => {
        const next = new Set(current);
        if (!next.delete(id)) next.add(id);
        return next;
      }),
    selectAll: () => setPicked(new Set(shownIds)),
    clear: () => setPicked(new Set()),
    start: () => setActive(true),
    /** Quitte la sélection et l'oublie. */
    finish: () => {
      setActive(false);
      setPicked(new Set());
    },
  };
}
