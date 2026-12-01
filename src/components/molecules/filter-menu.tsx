"use client";

import { ChevronDown } from "lucide-react";
import { Button } from "@/components/atoms/button";
import { ColorDot } from "@/components/atoms/color-dot";
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/atoms/dropdown-menu";
import { FilterOptionName } from "@/components/molecules/filter-option-name";
import type { CheckFilter } from "@/hooks/use-dashboard-filters";

/**
 * Filtre à cases de l'ordinateur : un menu sous son bouton. Le tableau de bord
 * reste visible et se recalcule à chaque case cochée.
 */
export function FilterMenu({ title, filter }: { title: string; filter: CheckFilter }) {
  const { options, checkedKeys, toggle, setAll } = filter;

  return (
    <DropdownMenu>
      <DropdownMenuTrigger render={<Button type="button" variant="outline" />}>
        {title}
        <span className="text-muted-foreground tabular-nums">
          {checkedKeys.size}/{options.length}
        </span>
        <ChevronDown aria-hidden />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start">
        <DropdownMenuItem closeOnClick={false} onClick={() => setAll(true)}>
          Tout cocher
        </DropdownMenuItem>
        <DropdownMenuItem closeOnClick={false} onClick={() => setAll(false)}>
          Tout décocher
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        {options.map((option) => (
          <DropdownMenuCheckboxItem
            key={option.key}
            label={option.label}
            checked={checkedKeys.has(option.key)}
            onCheckedChange={() => toggle(option.key)}
          >
            {option.color === undefined ? null : (
              <ColorDot color={option.color ?? "var(--chart-uncategorized)"} />
            )}
            <FilterOptionName option={option} />
          </DropdownMenuCheckboxItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
