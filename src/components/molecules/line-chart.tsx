"use client";

import { useId } from "react";
import type { CSSProperties } from "react";
import { ColorDot } from "@/components/atoms/color-dot";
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
  /** Courbes de compte tracées en plus du total ; leurs points suivent ceux du total. */
  curves?: readonly CompareCurve[];
}

/** Courbe d'un compte, avec son nom et sa couleur. */
export interface CompareCurve {
  key: string;
  label: string;
  color: string;
  points: readonly BalancePoint[];
}

/** Texte d'un solde, y compris avant le premier jour connu. */
function describeBalance(balance: number | null): string {
  return balance === null ? "Solde inconnu" : formatCents(balance);
}

/** Légende des courbes : le total, puis chaque compte, avec leur solde du jour lu. */
function CurveLegend({
  day,
  total,
  curves,
  index,
}: {
  day: string;
  total: number | null;
  curves: readonly CompareCurve[];
  index: number;
}) {
  return (
    <div className="flex flex-col gap-2 text-sm">
      <p className="text-xs text-muted-foreground">Soldes au {formatDay(day)}</p>
      <ul aria-label="Légende des courbes" className="flex flex-col gap-1.5">
        <li className="flex items-center gap-2">
          <ColorDot color="var(--chart-balance)" />
          <span>Total</span>
          <span className="ml-auto font-medium tabular-nums">{describeBalance(total)}</span>
        </li>
        {curves.map((curve) => (
          <li key={curve.key} className="flex min-w-0 items-center gap-2">
            <ColorDot color={curve.color} />
            <span className="min-w-0 wrap-anywhere">{curve.label}</span>
            <span className="ml-auto shrink-0 pl-2 font-medium tabular-nums">
              {describeBalance(curve.points[index]!.balance)}
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}

/** Garde le point entier dans le panneau, même au premier ou au dernier jour. */
function dotPosition(percent: number): string {
  return `clamp(6px, ${percent}%, calc(100% - 6px))`;
}

/**
 * Courbe lissée d'un solde jour par jour, sur un dégradé qui s'efface. Elle ne
 * porte ni axe ni valeur : le grand chiffre et la lecture au survol les donnent.
 */
export function LineChart({ label, points, reference, curves = [] }: LineChartProps) {
  const gradientId = useId();
  const count = points.length;
  const values = points.map((point) => point.balance);
  const known = values.filter((value) => value !== null);
  const max = Math.max(...known);
  // Le niveau de départ et chaque courbe de compte doivent eux aussi tenir dans la zone.
  const seen = [
    ...known,
    reference,
    ...curves.flatMap((curve) => curve.points.map((point) => point.balance)).filter((value) => value !== null),
  ];
  const domain = curveDomain(Math.min(...seen), Math.max(...seen));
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
      // Les comptes sont listés sous la courbe : une infobulle longue la recouvrirait.
      detail={
        curves.length === 0
          ? undefined
          : (index) => (
              <CurveLegend
                day={points[index]!.day}
                total={points[index]!.balance}
                curves={curves}
                index={index}
              />
            )
      }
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
              {curves.map((curve) => (
                <path
                  key={curve.key}
                  data-slot="chart-account-line"
                  data-key={curve.key}
                  d={linePath(
                    curve.points.map((point) => point.balance),
                    domain,
                  )}
                  fill="none"
                  strokeWidth={2}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  vectorEffect="non-scaling-stroke"
                  // La couleur du compte vient de la liste des comptes, pas d'une classe.
                  style={{ stroke: curve.color }}
                />
              ))}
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
