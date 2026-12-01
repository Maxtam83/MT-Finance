import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

interface KpiCardProps {
  label: string;
  value: string;
  className?: string;
  /** Précision sous le chiffre. */
  children?: ReactNode;
}

/** Un chiffre clé : son nom, sa valeur, puis une précision. */
export function KpiCard({ label, value, className, children }: KpiCardProps) {
  return (
    <div
      role="group"
      aria-label={label}
      className={cn(
        "glass flex min-w-0 flex-col gap-1 rounded-3xl p-3 shadow-card min-[360px]:p-4",
        className,
      )}
    >
      <p className="text-sm text-muted-foreground">{label}</p>
      {/* Sur les écrans les plus étroits, un montant à cinq chiffres doit tenir sur sa ligne. */}
      <p className="text-lg font-extrabold tracking-tight wrap-anywhere min-[360px]:text-xl md:text-2xl">
        {value}
      </p>
      <div className="text-xs text-muted-foreground md:text-sm">{children}</div>
    </div>
  );
}
