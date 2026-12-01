import { ChevronRight } from "lucide-react";
import { ChartPill } from "@/components/atoms/chart-pill";
import { ColorDot } from "@/components/atoms/color-dot";
import type { TagSlice } from "@/lib/dashboard/metrics";
import { formatPercent } from "@/lib/format";
import { formatCents } from "@/lib/money";

/**
 * Légende d'un anneau, qui en est aussi le tableau : chaque part avec son
 * pourcentage et son montant. La toucher liste ses opérations.
 */
export function SliceLegend({
  slices,
  onSelect,
}: {
  slices: readonly TagSlice[];
  onSelect: (slice: TagSlice) => void;
}) {
  return (
    // La place disponible, et non la largeur de l'écran, décide de la disposition.
    <ul className="@container flex flex-col divide-y divide-glass-border">
      {slices.map((slice) => (
        <li key={slice.key}>
          <button
            type="button"
            onClick={() => onSelect(slice)}
            className="flex min-h-11 w-full items-center gap-2.5 rounded-lg py-2 text-left text-sm outline-none hover:bg-muted/60 focus-visible:ring-3 focus-visible:ring-ring/50"
          >
            <ColorDot color={slice.color ?? "var(--chart-uncategorized)"} />
            {/* Dans un panneau étroit, le pourcentage passe sous le nom. */}
            <span className="flex min-w-0 flex-1 flex-col items-start gap-1 @sm:flex-row @sm:items-center @sm:gap-2">
              <span className="min-w-0 wrap-anywhere @sm:flex-1">{slice.name}</span>{" "}
              <ChartPill>{formatPercent(slice.percent)}</ChartPill>
            </span>{" "}
            <span className="font-semibold whitespace-nowrap tabular-nums @sm:min-w-22 @sm:text-right">
              {formatCents(slice.amount)}
            </span>
            <ChevronRight aria-hidden className="size-4 shrink-0 text-muted-foreground" />
            <span className="sr-only">, voir les opérations</span>
          </button>
        </li>
      ))}
    </ul>
  );
}
