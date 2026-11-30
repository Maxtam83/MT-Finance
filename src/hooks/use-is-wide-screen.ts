"use client";

import { useSyncExternalStore } from "react";

/** Largeur à partir de laquelle l'application affiche sa version ordinateur. */
const WIDE_SCREEN_QUERY = "(min-width: 768px)";

/** Suit les changements de largeur, par exemple une fenêtre redimensionnée. */
function subscribe(onChange: () => void): () => void {
  const media = window.matchMedia?.(WIDE_SCREEN_QUERY);
  media?.addEventListener("change", onChange);
  return () => media?.removeEventListener("change", onChange);
}

/** Largeur actuelle ; sans `matchMedia`, l'écran est considéré comme étroit. */
function isWideNow(): boolean {
  return window.matchMedia?.(WIDE_SCREEN_QUERY).matches ?? false;
}

/**
 * Indique si l'écran est celui d'un ordinateur. À réserver aux comportements :
 * l'apparence se règle en CSS. Le serveur suppose un écran étroit.
 */
export function useIsWideScreen(): boolean {
  return useSyncExternalStore(subscribe, isWideNow, () => false);
}
