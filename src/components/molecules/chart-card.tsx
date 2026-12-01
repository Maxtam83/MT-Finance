import { useId } from "react";
import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

interface ChartCardProps {
  title: string;
  subtitle?: string;
  /** Grand chiffre du graphique ; le titre devient alors une simple légende. */
  headline?: { value: string; detail: ReactNode };
  /** Bouton placé à côté du titre. */
  action?: ReactNode;
  className?: string;
  children?: ReactNode;
}

/** Panneau d'un graphique : son titre nomme la zone pour les lecteurs d'écran. */
export function ChartCard({
  title,
  subtitle,
  headline,
  action,
  className,
  children,
}: ChartCardProps) {
  const titleId = useId();

  return (
    <section
      aria-labelledby={titleId}
      className={cn(
        // Le dessin touche les bords : rien ne doit dépasser des coins arrondis.
        "glass flex min-w-0 flex-col gap-4 overflow-hidden rounded-3xl p-4 shadow-card md:p-6",
        className,
      )}
    >
      <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-2">
        <div className="min-w-0">
          <h2
            id={titleId}
            className={cn(
              "tracking-tight",
              headline ? "text-sm font-medium text-muted-foreground" : "text-lg font-semibold",
            )}
          >
            {title}
          </h2>
          {headline ? (
            <div data-slot="chart-headline">
              <p className="text-3xl font-extrabold tracking-tight wrap-anywhere md:text-4xl">
                {headline.value}
              </p>
              <p className="mt-1 text-sm text-muted-foreground">{headline.detail}</p>
            </div>
          ) : null}
          {subtitle ? <p className="text-sm text-muted-foreground">{subtitle}</p> : null}
        </div>
        {action}
      </div>
      {children}
    </section>
  );
}
