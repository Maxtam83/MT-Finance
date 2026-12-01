"use client";

import { useId, useState } from "react";
import { ChartPill } from "@/components/atoms/chart-pill";
import {
  DONUT_BOX,
  DONUT_INNER,
  DONUT_LABEL_RADIUS,
  DONUT_OUTER,
  donutPoint,
  donutRim,
  donutSector,
  donutSpans,
} from "@/lib/dashboard/chart-geometry";
import type { TagSlice } from "@/lib/dashboard/metrics";
import { formatPercent } from "@/lib/format";
import { formatCents } from "@/lib/money";

interface DonutChartProps {
  /** Au moins une part. */
  slices: readonly TagSlice[];
  onSelect: (slice: TagSlice) => void;
}

/**
 * En dessous, une part n'a pas de pastille : deux voisines se chevaucheraient. Son
 * pourcentage reste dans la légende.
 */
const MIN_LABELLED_PERCENT = 8;

/** Couleur d'une part ; « Non catégorisé » est gris. */
function colorOf(slice: TagSlice): string {
  return slice.color ?? "var(--chart-uncategorized)";
}

/**
 * Anneau des parts : un contour vif sur un dégradé qui s'efface vers le centre. Il
 * se touche et se survole à la souris ; au clavier et pour les lecteurs d'écran,
 * la légende qui l'accompagne offre les mêmes actions.
 */
export function DonutChart({ slices, onSelect }: DonutChartProps) {
  const [hoveredKey, setHoveredKey] = useState<string | null>(null);
  const gradientId = useId();
  const hovered = slices.find((slice) => slice.key === hoveredKey);
  const spans = donutSpans(slices.map((slice) => slice.amount));
  const { width, height } = DONUT_BOX;

  return (
    <div
      className="relative mx-auto w-full max-w-80"
      style={{ aspectRatio: `${width} / ${height}` }}
    >
      <svg aria-hidden viewBox={`0 0 ${width} ${height}`} className="size-full overflow-visible">
        {slices.map((slice, index) => {
          const { start, end } = spans[index]!;
          return (
            <g
              key={slice.key}
              data-slot="donut-slice"
              data-key={slice.key}
              className="cursor-pointer transition-opacity"
              opacity={hovered && hovered.key !== slice.key ? 0.4 : 1}
              onPointerEnter={() => setHoveredKey(slice.key)}
              onPointerLeave={() => setHoveredKey(null)}
              onClick={() => onSelect(slice)}
            >
              <radialGradient
                id={`${gradientId}-${index}`}
                gradientUnits="userSpaceOnUse"
                cx={width / 2}
                cy={height / 2}
                r={DONUT_OUTER}
              >
                {/* La couleur d'un tag est choisie par la personne : elle ne peut pas être une classe. */}
                <stop
                  offset={DONUT_INNER / DONUT_OUTER}
                  style={{ stopColor: colorOf(slice) }}
                  stopOpacity={0.04}
                />
                <stop offset="1" style={{ stopColor: colorOf(slice) }} stopOpacity={0.6} />
              </radialGradient>
              <path
                data-slot="donut-sector"
                d={donutSector(start, end)}
                fill={`url(#${gradientId}-${index})`}
              />
              <path
                data-slot="donut-rim"
                d={donutRim(start, end)}
                fill="none"
                style={{ stroke: colorOf(slice) }}
                strokeWidth={hovered?.key === slice.key ? 5 : 3.5}
                strokeLinecap="round"
                vectorEffect="non-scaling-stroke"
              />
            </g>
          );
        })}
      </svg>
      <div aria-hidden className="pointer-events-none absolute inset-0">
        {slices.map((slice, index) => {
          if (slice.percent < MIN_LABELLED_PERCENT) return null;
          const { x, y } = donutPoint(spans[index]!.middle, DONUT_LABEL_RADIUS);
          return (
            <ChartPill
              key={slice.key}
              className="absolute -translate-x-1/2 -translate-y-1/2"
              style={{ left: `${(x / width) * 100}%`, top: `${(y / height) * 100}%` }}
            >
              {formatPercent(slice.percent)}
            </ChartPill>
          );
        })}
      </div>
      {/* Le total est le grand chiffre du panneau : le centre ne sert qu'au survol. */}
      <div
        data-slot="donut-center"
        className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center"
      >
        {hovered ? (
          <>
            <p className="max-w-[34%] truncate text-xs text-muted-foreground">{hovered.name}</p>
            <p className="max-w-[38%] text-sm font-extrabold tracking-tight wrap-anywhere">
              {formatCents(hovered.amount)}
            </p>
          </>
        ) : null}
      </div>
    </div>
  );
}
