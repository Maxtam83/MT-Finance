"use client";

import type { ReactNode } from "react";
import { useChartCursor } from "@/hooks/use-chart-cursor";
import { cn } from "@/lib/utils";

interface ChartFrameProps {
  /** Nom de la zone de lecture, parcourue aux flèches. */
  label: string;
  /** Nombre d'éléments lisibles : jours ou intervalles. */
  count: number;
  /** Élément visé d'après la position, de 0 (gauche) à 1 (droite). */
  indexAt: (ratio: number) => number;
  /** Abscisse d'un élément, en pourcentage. */
  positionOf: (index: number) => number;
  /** Valeur d'un élément, lue par les lecteurs d'écran. */
  describe: (index: number) => string;
  /** Contenu de l'infobulle. */
  tooltip: (index: number) => ReactNode;
  /** Hauteur du niveau de départ, tracé en pointillés. */
  referenceTop?: number;
  className?: string;
  /**
   * Détail placé sous le graphique, hors de la zone de lecture : il suit l'élément
   * lu, ou le dernier au repos, sans recouvrir le dessin.
   */
  detail?: (index: number) => ReactNode;
  /** Dessin ; il reçoit l'élément visé. */
  children: (activeIndex: number | null) => ReactNode;
}

/** Positions des lignes du quadrillage, en pourcentage. */
const COLUMNS = [12.5, 25, 37.5, 50, 62.5, 75, 87.5];
const ROWS = [16, 33, 50, 67, 84];

/** Décale l'infobulle pour qu'elle reste dans le graphique. */
function anchor(position: number): string {
  if (position < 30) return "translate-x-0";
  return position > 70 ? "-translate-x-full" : "-translate-x-1/2";
}

/**
 * Cadre commun des graphiques, d'un bord à l'autre de leur panneau : quadrillage
 * estompé et lecture d'une valeur au survol, au doigt ou au clavier. Aucun axe ni
 * montant n'est écrit sur le dessin.
 */
export function ChartFrame({
  label,
  count,
  indexAt,
  positionOf,
  describe,
  tooltip,
  referenceTop,
  className,
  detail,
  children,
}: ChartFrameProps) {
  const { index, handlers } = useChartCursor(count, indexAt);
  const read = index ?? count - 1;

  return (
    <>
    <div
      {...handlers}
      role="slider"
      tabIndex={0}
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={count - 1}
      aria-valuenow={read}
      aria-valuetext={describe(read)}
      // Le doigt lit les valeurs à l'horizontale ; la page défile toujours à la verticale.
      className={cn(
        "relative -mx-4 touch-pan-y outline-none select-none focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:ring-inset md:-mx-6",
        className,
      )}
    >
      <div aria-hidden data-slot="chart-grid" className="absolute inset-0">
        {COLUMNS.map((left) => (
          <span
            key={left}
            className="absolute inset-y-0 w-px bg-linear-to-b from-transparent via-chart-grid to-transparent"
            style={{ left: `${left}%` }}
          />
        ))}
        {ROWS.map((top) => (
          <span
            key={top}
            className="absolute inset-x-0 h-px bg-chart-grid opacity-60"
            style={{ top: `${top}%` }}
          />
        ))}
      </div>
      {referenceTop === undefined ? null : (
        <span
          aria-hidden
          data-slot="chart-reference"
          className="absolute inset-x-0 border-t-2 border-dotted border-muted-foreground/60"
          style={{ top: `${referenceTop}%` }}
        />
      )}
      {children(index)}
      {index === null ? null : (
        <div
          data-slot="chart-tooltip"
          aria-hidden
          className={cn(
            "pointer-events-none absolute top-0 z-10 w-max max-w-[min(16rem,100%)] rounded-xl border border-glass-border bg-popover px-3 py-2 text-xs text-popover-foreground shadow-card",
            anchor(positionOf(index)),
          )}
          style={{ left: `${positionOf(index)}%` }}
        >
          {tooltip(index)}
        </div>
      )}
    </div>
    {detail?.(read)}
    </>
  );
}
