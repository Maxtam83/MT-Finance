"use client";

import { Button } from "@/components/atoms/button";
import { Input } from "@/components/atoms/input";
import { InputRefusal } from "@/components/atoms/input-refusal";
import { Label } from "@/components/atoms/label";
import { useFilteredInput } from "@/hooks/use-filtered-input";
import { filterAmount, toggleSign } from "@/lib/input-filters";

// L'espace insécable empêche le deux-points de passer seul à la ligne.
const UNSIGNED_REFUSAL = "Chiffres et virgule seulement, sans signe. Exemple : 12,50";
const SIGNED_REFUSAL = "Chiffres, virgule et signe moins seulement. Exemple : -245,30";

interface AmountFieldProps {
  id: string;
  name: string;
  label: string;
  placeholder?: string;
  defaultValue?: string;
  required?: boolean;
  /** Admet un montant négatif, et propose le bouton qui change le signe. */
  isSigned?: boolean;
}

/**
 * Saisie d'un montant en euros : seuls un nombre et sa virgule s'écrivent, avec
 * le clavier numérique sur téléphone. Pas de `maxLength` : le navigateur
 * couperait un montant collé trop long ; le filtre borne déjà la saisie.
 */
export function AmountField({
  id,
  defaultValue = "",
  label,
  isSigned = false,
  ...inputProps
}: AmountFieldProps) {
  const { ref, value, isRefused, onChange, replace } = useFilteredInput(
    (raw) => filterAmount(raw, isSigned),
    defaultValue,
  );
  const refusalId = `${id}-refusal`;
  const refusal = isSigned ? SIGNED_REFUSAL : UNSIGNED_REFUSAL;

  return (
    <div className="flex flex-col gap-2">
      <Label htmlFor={id}>{label}</Label>
      <div className="flex items-center gap-2">
        {isSigned ? (
          // Le clavier numérique de l'iPhone n'a pas de signe moins.
          <Button
            type="button"
            variant="outline"
            size="lg"
            aria-label="Montant négatif"
            aria-pressed={value.startsWith("-")}
            className="px-4 text-base aria-pressed:bg-secondary"
            // Le champ garde le focus : le clavier du téléphone reste ouvert.
            onMouseDown={(event) => event.preventDefault()}
            onClick={() => replace(toggleSign(value))}
          >
            +/−
          </Button>
        ) : null}
        <Input
          {...inputProps}
          id={id}
          ref={ref}
          type="text"
          inputMode="decimal"
          autoComplete="off"
          defaultValue={defaultValue}
          onChange={onChange}
          aria-describedby={refusalId}
        />
      </div>
      <InputRefusal id={refusalId} message={isRefused ? refusal : null} />
    </div>
  );
}
