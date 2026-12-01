"use client";

import { useState } from "react";
import type { KeyboardEvent, PointerEvent } from "react";
import { clampIndex } from "@/lib/dashboard/chart-geometry";

/** Pas des touches « page précédente » et « page suivante ». */
const PAGE_STEP = 7;

const KEY_MOVES: Record<string, number> = {
  ArrowLeft: -1,
  ArrowDown: -1,
  ArrowRight: 1,
  ArrowUp: 1,
  PageDown: -PAGE_STEP,
  PageUp: PAGE_STEP,
};

/**
 * Repère de lecture d'un graphique, à la souris, au doigt ou au clavier.
 * `indexAt` donne l'élément visé d'après la position, de 0 (gauche) à 1 (droite).
 */
export function useChartCursor(count: number, indexAt: (ratio: number) => number) {
  const [stored, setStored] = useState<number | null>(null);
  // Un changement de période peut laisser un repère au-delà du dernier élément.
  const index = stored !== null && stored < count ? stored : null;

  /** Vise l'élément sous le pointeur. */
  function follow(event: PointerEvent<HTMLElement>) {
    const { left, width } = event.currentTarget.getBoundingClientRect();
    if (width > 0) setStored(clampIndex(indexAt((event.clientX - left) / width), count));
  }

  /** Déplace le repère au clavier. */
  function onKeyDown(event: KeyboardEvent<HTMLElement>) {
    const current = index ?? count - 1;
    let next: number;
    if (event.key === "Home") next = 0;
    else if (event.key === "End") next = count - 1;
    else if (event.key in KEY_MOVES) next = current + KEY_MOVES[event.key]!;
    else return;
    event.preventDefault();
    setStored(clampIndex(next, count));
  }

  return {
    index,
    handlers: {
      onPointerMove: follow,
      onPointerDown: follow,
      /** Au doigt, la valeur reste affichée une fois le doigt levé, pour être lue. */
      onPointerLeave(event: PointerEvent<HTMLElement>) {
        if (event.pointerType !== "touch") setStored(null);
      },
      onKeyDown,
      onFocus: () => setStored((current) => current ?? count - 1),
      onBlur: () => setStored(null),
    },
  };
}
