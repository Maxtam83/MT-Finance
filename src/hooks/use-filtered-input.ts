"use client";

import { useEffect, useRef, useState } from "react";
import type { ChangeEvent } from "react";
import { replaceInputValue } from "@/lib/input-filters";
import type { InputFilter } from "@/lib/input-filters";

/**
 * Champ non contrôlé qui ne retient que ce que son filtre laisse passer. Le
 * formulaire garde ainsi son fonctionnement habituel : envoi et remise à zéro.
 */
export function useFilteredInput(filter: InputFilter, defaultValue: string) {
  const ref = useRef<HTMLInputElement>(null);
  /** Dernière valeur acceptée, rétablie quand une modification est refusée. */
  const accepted = useRef(defaultValue);
  const [value, setValue] = useState(defaultValue);
  const [isRefused, setIsRefused] = useState(false);

  useEffect(() => {
    const input = ref.current!;
    const form = input.form;
    /** La remise à zéro du formulaire rend au champ sa valeur de départ. */
    function onReset() {
      accepted.current = input.defaultValue;
      setValue(input.defaultValue);
      setIsRefused(false);
    }
    form?.addEventListener("reset", onReset);
    return () => form?.removeEventListener("reset", onReset);
  }, []);

  /** Retient la valeur désormais affichée. */
  function keep(next: string, refused: boolean) {
    accepted.current = next;
    setValue(next);
    setIsRefused(refused);
  }

  /** Frappe, collage, dépôt ou remplissage automatique. */
  function onChange(event: ChangeEvent<HTMLInputElement>) {
    const input = event.currentTarget;
    const filtered = filter(input.value);
    replaceInputValue(input, filtered ?? accepted.current);
    keep(input.value, filtered === null);
  }

  /** Écrit une valeur calculée par l'interface, par exemple après un bouton. */
  function replace(next: string) {
    ref.current!.value = next;
    keep(next, false);
  }

  return { ref, value, isRefused, onChange, replace };
}
