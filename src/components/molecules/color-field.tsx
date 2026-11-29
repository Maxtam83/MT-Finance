"use client";

import { useState } from "react";
import { Input } from "@/components/atoms/input";
import { Label } from "@/components/atoms/label";
import { TAG_COLOR_PATTERN } from "@/lib/tags/constants";

interface ColorFieldProps {
  id: string;
  name: string;
  label: string;
  defaultValue: string;
}

/** Choix d'une couleur : sélecteur du système et code hexadécimal, synchronisés. */
export function ColorField({ id, name, label, defaultValue }: ColorFieldProps) {
  const [value, setValue] = useState(defaultValue);
  // Le sélecteur n'accepte qu'un code complet : une saisie en cours ne le change pas.
  const [lastValid, setLastValid] = useState(defaultValue);

  /** Retient la saisie, et la reporte sur le sélecteur dès qu'elle est complète. */
  function update(next: string) {
    setValue(next);
    if (TAG_COLOR_PATTERN.test(next)) setLastValid(next.toLowerCase());
  }

  return (
    <div className="flex flex-col gap-2">
      <Label htmlFor={id}>{label}</Label>
      <div className="flex items-center gap-2">
        <input
          type="color"
          aria-label={`${label} : sélecteur`}
          value={lastValid}
          onChange={(event) => update(event.target.value)}
          className="h-11 w-14 shrink-0 cursor-pointer rounded-xl border border-input bg-field p-1"
        />
        <Input
          id={id}
          name={name}
          value={value}
          onChange={(event) => update(event.target.value)}
          autoComplete="off"
          spellCheck={false}
          maxLength={7}
          required
          className="font-mono"
        />
      </div>
    </div>
  );
}
