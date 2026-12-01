import type { ComponentProps } from "react";
import { cn } from "@/lib/utils";

/**
 * Pastille posée sur un graphique. Translucide, elle laisse deviner le tracé qui
 * passe derrière.
 */
export function ChartPill({ className, ...props }: ComponentProps<"span">) {
  return (
    <span
      data-slot="chart-pill"
      className={cn(
        "rounded-lg border border-glass-border bg-chart-pill px-2 py-1 text-xs leading-none whitespace-nowrap text-muted-foreground tabular-nums backdrop-blur-[2px]",
        className,
      )}
      {...props}
    />
  );
}
