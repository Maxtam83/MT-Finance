"use client";

import { useState } from "react";
import { Input } from "@/components/atoms/input";
import { InputRefusal } from "@/components/atoms/input-refusal";
import { Label } from "@/components/atoms/label";
import { filterHexColor, replaceInputValue } from "@/lib/input-filters";
import { TAG_COLOR_PATTERN } from "@/lib/tags/constants";

const REFUSAL = "Une couleur s'écrit comme #1085ec : chiffres et lettres de A à F.";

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
  const [isRefused, setIsRefused] = useState(false);
  const refusalId = `${id}-refusal`;

  /** Retient la saisie, et la reporte sur le sélecteur dès qu'elle est complète. */
  function update(next: string) {
    setIsRefused(false);
    setValue(next);
    if (TAG_COLOR_PATTERN.test(next)) setLastValid(next.toLowerCase());
  }

  /** Saisie dans le champ du code : seul un code, même incomplet, s'écrit. */
  function write(input: HTMLInputElement) {
    const next = filterHexColor(input.value);
    replaceInputValue(input, next ?? value);
    if (next === null) setIsRefused(true);
    else update(next);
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
          onChange={(event) => write(event.target)}
          autoComplete="off"
          spellCheck={false}
          aria-describedby={refusalId}
          required
          className="font-mono"
        />
      </div>
      <InputRefusal id={refusalId} message={isRefused ? REFUSAL : null} />
    </div>
  );
}
