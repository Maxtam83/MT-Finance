"use client";

import { useId } from "react";
import type { CSSProperties } from "react";
import { ChartFrame } from "@/components/molecules/chart-frame";
import {
  areaPath,
  curveDomain,
  linePath,
  toLeftPercent,
  toTopPercent,
} from "@/lib/dashboard/chart-geometry";
import type { BalancePoint } from "@/lib/dashboard/metrics";
import { formatDay } from "@/lib/format";
import { formatCents } from "@/lib/money";

interface LineChartProps {
  label: string;
  /** Au moins un jour a un solde connu. */
  points: readonly BalancePoint[];
  /** Niveau de départ de la période, en pointillés. */
  reference: number;
}

/** Texte d'un solde, y compris avant le premier jour connu. */
function describeBalance(balance: number | null): string {
  return balance === null ? "Solde inconnu" : formatCents(balance);
}

/** Garde le point entier dans le panneau, même au premier ou au dernier jour. */
function dotPosition(percent: number): string {
  return `clamp(6px, ${percent}%, calc(100% - 6px))`;
}

/**
 * Courbe lissée d'un solde jour par jour, sur un dégradé qui s'efface. Elle ne
 * porte ni axe ni valeur : le grand chiffre et la lecture au survol les donnent.
 */
export function LineChart({ label, points, reference }: LineChartProps) {
  const gradientId = useId();
  const count = points.length;
  const values = points.map((point) => point.balance);
  const known = values.filter((value) => value !== null);
  const max = Math.max(...known);
  // Le niveau de départ doit lui aussi tenir dans la zone.
  const domain = curveDomain(Math.min(...known, reference), Math.max(max, reference));
  const highest = values.lastIndexOf(max);

  return (
    <ChartFrame
      label={label}
      count={count}
      indexAt={(ratio) => Math.round(ratio * (count - 1))}
      positionOf={(index) => toLeftPercent(index, count)}
      describe={(index) =>
        `${formatDay(points[index]!.day)} : ${describeBalance(points[index]!.balance)}`
      }
      tooltip={(index) => (
        <>
          <p className="text-sm font-semibold tabular-nums">
            {describeBalance(points[index]!.balance)}
          </p>
          <p className="text-muted-foreground">{formatDay(points[index]!.day)}</p>
        </>
      )}
      referenceTop={toTopPercent(reference, domain)}
      className="h-52 md:h-72"
    >
      {(activeIndex) => {
        // Au repos, le sommet de la période est mis en avant ; sinon le jour lu.
        const focus = activeIndex ?? highest;
        const balance = points[focus]!.balance;
        const percent = toLeftPercent(focus, count);

        return (
          <>
            <svg
              aria-hidden
              viewBox="0 0 100 100"
              preserveAspectRatio="none"
              className="absolute inset-0 size-full overflow-visible"
            >
              <defs>
                <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0" style={{ stopColor: "var(--chart-balance)" }} stopOpacity={0.34} />
                  <stop offset="1" style={{ stopColor: "var(--chart-balance)" }} stopOpacity={0} />
                </linearGradient>
              </defs>
              <path data-slot="chart-area" d={areaPath(values, domain)} fill={`url(#${gradientId})`} />
              <path
                data-slot="chart-line"
                d={linePath(values, domain)}
                fill="none"
                className="stroke-chart-balance"
                strokeWidth={3}
                strokeLinecap="round"
                strokeLinejoin="round"
                // Le repère est étiré : le trait garde son épaisseur.
                vectorEffect="non-scaling-stroke"
              />
            </svg>
            {/* Le trait vertical n'accompagne que la lecture d'une valeur. */}
            {activeIndex === null ? null : (
              <span
                aria-hidden
                data-slot="chart-crosshair"
                className="absolute inset-y-0 w-px bg-chart-balance/35"
                style={{ left: `${percent}%` }}
              />
            )}
            {balance === null ? null : (
              <span
                aria-hidden
                data-slot="chart-dot"
                className="absolute left-(--dot-left) size-3 -translate-x-1/2 -translate-y-1/2 rounded-full bg-chart-balance shadow-glow ring-2 ring-card"
                style={
                  {
                    "--dot-left": dotPosition(percent),
                    top: `${toTopPercent(balance, domain)}%`,
                  } as CSSProperties
                }
              />
            )}
          </>
        );
      }}
    </ChartFrame>
  );
}
