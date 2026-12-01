import type { FilterOption } from "@/hooks/use-dashboard-filters";

/** Nom d'une case de filtre, suivi de sa précision. */
export function FilterOptionName({ option }: { option: FilterOption }) {
  return (
    <span className="min-w-0">
      <span className="block wrap-anywhere">{option.label}</span>
      {option.hint ? (
        <span className="block text-xs text-muted-foreground">{option.hint}</span>
      ) : null}
    </span>
  );
}
