import { ColorDot } from "@/components/atoms/color-dot";

/** Étiquette d'un tag : sa couleur et son nom. */
export function TagChip({ name, color }: { name: string; color: string }) {
  return (
    <span className="inline-flex max-w-full items-center gap-2 rounded-full border border-glass-border bg-secondary px-3 py-0.5 text-xs font-medium">
      <ColorDot color={color} />
      <span className="truncate">{name}</span>
    </span>
  );
}
