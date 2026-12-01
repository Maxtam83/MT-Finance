"use client";

import { Eye, EyeOff } from "lucide-react";
import { Button } from "@/components/atoms/button";
import { BarChart } from "@/components/molecules/bar-chart";
import { ChartCard } from "@/components/molecules/chart-card";
import { useStoredFlag } from "@/hooks/use-stored-flag";
import type { FlowBucket, Granularity } from "@/lib/dashboard/metrics";

/** Clé du `localStorage` qui retient si le détail des flux est affiché. */
export const SHOW_FLOWS_KEY = "mt-finance:detail-des-flux";

const GRANULARITY_LABELS: Record<Granularity, string> = {
  day: "Par jour",
  week: "Par semaine",
  month: "Par mois",
};

/** Entrées et sorties de la période, qu'on peut masquer. */
export function CashFlowCard({
  buckets,
  granularity,
  className,
}: {
  buckets: readonly FlowBucket[];
  granularity: Granularity;
  className?: string;
}) {
  const [isShown, setShown] = useStoredFlag(SHOW_FLOWS_KEY, true);
  const hasFlows = buckets.some(({ income, expense }) => income > 0 || expense > 0);

  return (
    <ChartCard
      title="Entrées et sorties"
      subtitle={`${GRANULARITY_LABELS[granularity]}, hors virements internes`}
      className={className}
      action={
        <Button
          type="button"
          variant="outline"
          aria-expanded={isShown}
          onClick={() => setShown(!isShown)}
          className="h-auto min-h-9 py-1.5 whitespace-normal"
        >
          {isShown ? <EyeOff aria-hidden /> : <Eye aria-hidden />}
          {isShown ? "Masquer" : "Afficher"} le détail des flux
        </Button>
      }
    >
      {!isShown ? null : hasFlows ? (
        <BarChart
          label="Entrées et sorties par intervalle"
          buckets={buckets}
          granularity={granularity}
        />
      ) : (
        <p className="py-8 text-center text-sm text-muted-foreground">
          Aucune entrée ni sortie sur la période.
        </p>
      )}
    </ChartCard>
  );
}
