"use client";

import { TRANSACTION_TYPE_LABELS, TRANSACTION_TYPES } from "@/lib/transactions/constants";
import type { TransactionType } from "@/lib/transactions/constants";
import { cn } from "@/lib/utils";

interface TypeChoiceProps {
  value: TransactionType;
  onChange: (type: TransactionType) => void;
}

/** Type de mouvement, en trois boutons côte à côte : un seul toucher suffit. */
export function TypeChoice({ value, onChange }: TypeChoiceProps) {
  return (
    <fieldset>
      <legend className="mb-2 text-sm font-medium">Type de mouvement</legend>
      <div className="grid grid-cols-3 gap-1 rounded-2xl border border-input p-1">
        {TRANSACTION_TYPES.map((type) => (
          <label
            key={type}
            className={cn(
              "flex min-h-11 cursor-pointer items-center justify-center rounded-xl px-1 text-center text-xs leading-tight font-medium has-focus-visible:ring-3 has-focus-visible:ring-ring/50 sm:text-sm",
              value === type ? "bg-brand/10 text-brand" : "text-muted-foreground",
            )}
          >
            {/* Bouton radio natif, masqué : clavier et lecteurs d'écran restent servis. */}
            <input
              type="radio"
              name="type"
              value={type}
              checked={value === type}
              onChange={() => onChange(type)}
              className="sr-only"
            />
            {TRANSACTION_TYPE_LABELS[type]}
          </label>
        ))}
      </div>
    </fieldset>
  );
}
