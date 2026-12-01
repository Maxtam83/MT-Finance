import { ArrowDownRight, ArrowRight, ArrowUpRight } from "lucide-react";
import { formatPercentChange } from "@/lib/format";
import { cn } from "@/lib/utils";

/**
 * Évolution des dépenses face à la période précédente. Une baisse est favorable,
 * en vert ; le signe et la flèche le disent aussi sans la couleur.
 */
export function EvolutionNote({
  change,
  comparison,
}: {
  /** En pourcentage ; `null` sans dépense sur la période précédente. */
  change: number | null;
  /** Par exemple « vs 30 j précédents ». */
  comparison: string;
}) {
  if (change === null) return <p>Rien à comparer : aucune dépense avant.</p>;
  const trend = Math.sign(Math.round(change));
  const Icon = trend < 0 ? ArrowDownRight : trend > 0 ? ArrowUpRight : ArrowRight;

  return (
    <p className="flex items-center gap-1">
      <Icon
        aria-hidden
        className={cn(
          "size-4 shrink-0",
          trend < 0 && "text-success",
          trend > 0 && "text-destructive",
        )}
      />
      <span>
        <strong className="font-semibold text-foreground">{formatPercentChange(change)}</strong>{" "}
        {comparison}
      </span>
    </p>
  );
}
