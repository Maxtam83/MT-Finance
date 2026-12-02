"use client";

import { useSyncExternalStore } from "react";

/** Prévient les composants de la même page, que l'événement `storage` n'atteint pas. */
const CHANGE_EVENT = "mt-finance:stored-flag";

/** Valeurs que le navigateur a refusé d'enregistrer : elles durent le temps de la page. */
const unsaved = new Map<string, string>();

/** Valeur enregistrée, ou `null` ; un stockage interdit ne fait pas échouer la page. */
function read(key: string): string | null {
  const kept = unsaved.get(key);
  if (kept !== undefined) return kept;
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}

/** Enregistre la valeur, ou la garde en mémoire si le navigateur refuse. */
function write(key: string, value: string): void {
  try {
    window.localStorage.setItem(key, value);
    unsaved.delete(key);
  } catch {
    unsaved.set(key, value);
  }
  window.dispatchEvent(new Event(CHANGE_EVENT));
}

/** Suit les changements, venus de cette page ou d'un autre onglet. */
function subscribe(onChange: () => void): () => void {
  window.addEventListener(CHANGE_EVENT, onChange);
  window.addEventListener("storage", onChange);
  return () => {
    window.removeEventListener(CHANGE_EVENT, onChange);
    window.removeEventListener("storage", onChange);
  };
}

/**
 * Texte mémorisé dans le navigateur (`localStorage`), ou `null` tant qu'il n'y en a
 * pas. Le serveur, qui ne le connaît pas, voit toujours `null`. La mise à jour
 * reçoit la valeur la plus récente : deux changements rapprochés ne s'écrasent pas.
 */
export function useStoredText(key: string) {
  const value = useSyncExternalStore(
    subscribe,
    () => read(key),
    () => null,
  );

  return [value, (update: (current: string | null) => string) => write(key, update(read(key)))] as const;
}

/**
 * Réglage oui ou non mémorisé dans le navigateur (`localStorage`). Le serveur, qui
 * ne le connaît pas, affiche la valeur par défaut.
 */
export function useStoredFlag(key: string, defaultValue: boolean) {
  const [stored, store] = useStoredText(key);

  return [
    stored === null ? defaultValue : stored === "true",
    (next: boolean) => store(() => String(next)),
  ] as const;
}
