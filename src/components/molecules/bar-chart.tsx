"use client";

import { ChartFrame } from "@/components/molecules/chart-frame";
import { barDomain } from "@/lib/dashboard/chart-geometry";
import type { FlowBucket, Granularity } from "@/lib/dashboard/metrics";
import { formatDay, formatShortDay, formatShortMonth } from "@/lib/format";
import { formatCents } from "@/lib/money";
import { cn } from "@/lib/utils";

/** Nom d'un intervalle : un jour, une semaine ou un mois. */
export function describeBucket({ from, to }: FlowBucket, granularity: Granularity): string {
  if (granularity === "day") return formatDay(from);
  if (granularity === "month") return formatShortMonth(from);
  return `Du ${formatShortDay(from)} au ${formatShortDay(to)}`;
}

/**
 * Les deux séries, dans l'ordre des barres : les entrées à gauche. Comme la
 * courbe, une barre a un sommet vif et un dégradé qui s'efface vers le bas.
 */
const SERIES = [
  {
    key: "income",
    label: "Entrées",
    color: "bg-chart-income",
    bar: "border-chart-income from-chart-income/80 to-chart-income/25",
  },
  {
    key: "expense",
    label: "Sorties",
    color: "bg-chart-expense",
    bar: "border-chart-expense from-chart-expense/80 to-chart-expense/25",
  },
] as const;

/**
 * Barres des entrées et des sorties, sans axe ni montant : le survol les donne. La
 * couleur n'est jamais le seul repère : la place de chaque barre, la légende,
 * l'infobulle et le tableau les distinguent.
 */
export function BarChart({
  label,
  buckets,
  granularity,
}: {
  label: string;
  /** Au moins un intervalle a un montant. */
  buckets: readonly FlowBucket[];
  granularity: Granularity;
}) {
  const count = buckets.length;
  const largest = Math.max(...buckets.flatMap(({ income, expense }) => [income, expense]));
  const domain = barDomain(largest);

  /** Abscisse du milieu d'un intervalle. */
  const positionOf = (index: number) => ((index + 0.5) / count) * 100;

  return (
    <>
      <ul className="flex gap-4 text-sm">
        {SERIES.map((series) => (
          <li key={series.key} className="flex items-center gap-1.5">
            <span aria-hidden className={cn("size-3 rounded-[3px]", series.color)} />
            {series.label}
          </li>
        ))}
      </ul>
      <ChartFrame
        label={label}
        count={count}
        indexAt={(ratio) => Math.floor(ratio * count)}
        positionOf={positionOf}
        describe={(index) => {
          const bucket = buckets[index]!;
          return `${describeBucket(bucket, granularity)} : entrées ${formatCents(bucket.income)}, sorties ${formatCents(bucket.expense)}`;
        }}
        tooltip={(index) => {
          const bucket = buckets[index]!;
          return (
            <>
              <p className="text-muted-foreground">{describeBucket(bucket, granularity)}</p>
              {SERIES.map((series) => (
                <p key={series.key} className="flex items-center gap-1.5 text-sm">
                  <span aria-hidden className={cn("h-0.5 w-3", series.color)} />
                  <strong className="font-semibold tabular-nums">
                    {formatCents(bucket[series.key])}
                  </strong>
                  <span className="text-muted-foreground">{series.label}</span>
                </p>
              ))}
            </>
          );
        }}
        className="h-48 md:h-60"
      >
        {(activeIndex) => (
          <div aria-hidden className="absolute inset-0 flex px-2">
            {buckets.map((bucket, index) => (
              <div
                key={bucket.from}
                data-slot="chart-bucket"
                className={cn(
                  "flex h-full min-w-0 flex-1 items-end justify-center gap-px px-px md:gap-0.5",
                  activeIndex === index && "bg-muted/70",
                )}
              >
                {SERIES.map((series) => (
                  <span
                    key={series.key}
                    className={cn(
                      "w-full max-w-3",
                      // Un montant nul ne dessine rien ; un petit montant reste visible.
                      bucket[series.key] > 0 &&
                        cn("min-h-[3px] rounded-t-[4px] border-t-[3px] bg-linear-to-b", series.bar),
                    )}
                    style={{ height: `${(bucket[series.key] / domain.high) * 100}%` }}
                  />
                ))}
              </div>
            ))}
          </div>
        )}
      </ChartFrame>
      {/*
        Les mêmes montants en tableau, pour les lecteurs d'écran. Le masquage
        porte sur un bloc : un tableau ignore la largeur imposée et déborderait.
      */}
      <div className="sr-only">
        <table>
          <caption>{label}</caption>
          <thead>
            <tr>
              <th scope="col">Intervalle</th>
              <th scope="col">Entrées</th>
              <th scope="col">Sorties</th>
            </tr>
          </thead>
          <tbody>
            {buckets.map((bucket) => (
              <tr key={bucket.from}>
                <th scope="row">{describeBucket(bucket, granularity)}</th>
                <td>{formatCents(bucket.income)}</td>
                <td>{formatCents(bucket.expense)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}
