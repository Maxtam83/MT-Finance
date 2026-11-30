"use client";

import { useState } from "react";
import type { ReactNode } from "react";
import { Button } from "@/components/atoms/button";

/** Lignes affichées d'abord, puis ajoutées à chaque « Afficher plus ». */
export const IMPORT_PAGE_SIZE = 50;

interface PagedListProps<Item> {
  /** Nom de la liste, annoncé par les lecteurs d'écran. */
  label: string;
  items: readonly Item[];
  getKey: (item: Item) => string | number;
  renderItem: (item: Item) => ReactNode;
}

/** Longue liste affichée par tranches : un relevé peut compter des milliers de lignes. */
export function PagedList<Item>({ label, items, getKey, renderItem }: PagedListProps<Item>) {
  const [shown, setShown] = useState(IMPORT_PAGE_SIZE);
  const remaining = items.length - shown;

  return (
    <div className="flex flex-col gap-3">
      <ul aria-label={label} className="glass divide-y divide-glass-border rounded-3xl">
        {items.slice(0, shown).map((item) => (
          <li key={getKey(item)} className="px-4 py-3">
            {renderItem(item)}
          </li>
        ))}
      </ul>
      {remaining > 0 ? (
        <Button
          type="button"
          variant="outline"
          size="lg"
          className="self-center"
          onClick={() => setShown((current) => current + IMPORT_PAGE_SIZE)}
        >
          Afficher plus ({remaining})
        </Button>
      ) : null}
    </div>
  );
}
