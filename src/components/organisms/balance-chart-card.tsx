import { ChartCard } from "@/components/molecules/chart-card";
import { LineChart } from "@/components/molecules/line-chart";
import type { BalanceSeries } from "@/lib/dashboard/metrics";
import { formatDay } from "@/lib/format";
import { formatCents, formatSignedCents } from "@/lib/money";
import { cn } from "@/lib/utils";

/** Jour et variation sous le grand chiffre. */
function describeChange(change: number, lastDay: string, length: string) {
  return (
    <>
      Solde au {formatDay(lastDay)} ·{" "}
      <span
        data-slot="balance-change"
        className={cn(
          "font-semibold",
          change > 0 && "text-success",
          change < 0 && "text-destructive",
        )}
      >
        {formatSignedCents(change)}
      </span>{" "}
      sur {length}
    </>
  );
}

/** Évolution du solde total des comptes cochés, quels que soient les tags. */
export function BalanceChartCard({
  series,
  length,
  className,
}: {
  series: BalanceSeries;
  /** Durée de la période, comme « 30 j ». */
  length: string;
  className?: string;
}) {
  const { points, reference, change } = series;
  // La période n'est jamais vide, et la courbe va jusqu'à son dernier jour.
  const last = points[points.length - 1]!;

  return (
    <ChartCard
      title="Évolution du solde total"
      headline={
        reference === null
          ? undefined
          : {
              value: formatCents(last.balance!),
              detail: describeChange(change, last.day, length),
            }
      }
      className={className}
    >
      {reference === null ? (
        <p className="py-8 text-center text-sm text-muted-foreground">
          Aucun solde connu sur cette période.
        </p>
      ) : (
        <LineChart label="Solde total jour par jour" points={points} reference={reference} />
      )}
    </ChartCard>
  );
}
