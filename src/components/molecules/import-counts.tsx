import { cn } from "@/lib/utils";

export interface ImportCount {
  label: string;
  value: number;
  /** Met en avant un nombre qui demande une décision. */
  isHighlighted?: boolean;
}

/** Les nombres d'un récapitulatif, côte à côte. */
export function ImportCounts({ counts }: { counts: readonly ImportCount[] }) {
  return (
    <dl className="grid grid-cols-2 gap-2 sm:grid-cols-4">
      {counts.map(({ label, value, isHighlighted }) => (
        <div
          key={label}
          className={cn(
            "glass flex flex-col-reverse rounded-2xl px-4 py-3",
            isHighlighted && value > 0 && "border-brand bg-brand/10",
          )}
        >
          {/* Le terme précède sa valeur pour les lecteurs d'écran ; l'affichage les inverse. */}
          <dt className="text-sm text-muted-foreground">{label}</dt>
          <dd className="text-2xl font-extrabold tabular-nums">{value}</dd>
        </div>
      ))}
    </dl>
  );
}
