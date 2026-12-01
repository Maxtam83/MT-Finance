"use client";

import { Button } from "@/components/atoms/button";
import { Checkbox } from "@/components/atoms/checkbox";
import { ColorDot } from "@/components/atoms/color-dot";
import { FilterOptionName } from "@/components/molecules/filter-option-name";
import type { CheckFilter } from "@/hooks/use-dashboard-filters";

/** Filtre à cases de l'écran des filtres, sur mobile. */
export function FilterChecklist({ title, filter }: { title: string; filter: CheckFilter }) {
  const { options, checkedKeys, toggle, setAll } = filter;

  return (
    <fieldset className="flex flex-col gap-2">
      <legend className="mb-2 text-sm font-semibold">
        {title}{" "}
        <span className="font-normal text-muted-foreground tabular-nums">
          {checkedKeys.size}/{options.length}
        </span>
      </legend>
      <div className="flex gap-2">
        <Button type="button" variant="outline" onClick={() => setAll(true)}>
          Tout cocher
        </Button>
        <Button type="button" variant="ghost" onClick={() => setAll(false)}>
          Tout décocher
        </Button>
      </div>
      <ul className="flex flex-col">
        {options.map((option) => (
          <li key={option.key}>
            <label className="flex min-h-11 items-center gap-3 py-1.5 text-sm">
              <Checkbox
                checked={checkedKeys.has(option.key)}
                onCheckedChange={() => toggle(option.key)}
              />
              {option.color === undefined ? null : (
                <ColorDot color={option.color ?? "var(--chart-uncategorized)"} />
              )}
              <FilterOptionName option={option} />
            </label>
          </li>
        ))}
      </ul>
    </fieldset>
  );
}
