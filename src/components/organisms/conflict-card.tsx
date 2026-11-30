"use client";

import { Check } from "lucide-react";
import { Button } from "@/components/atoms/button";
import { StatementLine } from "@/components/molecules/statement-line";
import { formatDay } from "@/lib/format";
import type { ImportDecision, PreviewConflict } from "@/lib/import/preview";
import { cn } from "@/lib/utils";

interface ConflictCardProps {
  conflict: PreviewConflict;
  /** Rang du conflit, à partir de 1. */
  position: number;
  choice: ImportDecision | undefined;
  /** Saisies déjà choisies pour une autre ligne. */
  takenIds: ReadonlySet<string>;
  onChoose: (decision: ImportDecision) => void;
}

/** Les libellés longs passent à la ligne au lieu de déborder sur un petit écran. */
const CHOICE_CLASSES = "h-auto min-h-11 w-full py-2 whitespace-normal";

/** Une ligne ambiguë : à gauche ce que dit la banque, à droite les choix possibles. */
export function ConflictCard({
  conflict: { line, candidates },
  position,
  choice,
  takenIds,
  onChoose,
}: ConflictCardProps) {
  const { index } = line;
  const isCreated = choice?.action === "create";

  return (
    <li className="glass grid gap-5 rounded-3xl p-4 md:grid-cols-2">
      <section aria-label={`Ligne bancaire ${position}`} className="flex flex-col gap-2">
        <h3 className="text-sm font-semibold text-muted-foreground">Relevé de la banque</h3>
        <StatementLine title={line.label} date={line.date} amount={line.amount}>
          {line.purchaseDate === null || line.purchaseDate === line.date ? null : (
            <p className="text-sm text-muted-foreground">
              Achat du {formatDay(line.purchaseDate)}
            </p>
          )}
        </StatementLine>
      </section>
      <section aria-label={`Choix ${position}`} className="flex flex-col gap-3">
        <h3 className="text-sm font-semibold text-muted-foreground">Votre choix</h3>
        <ul aria-label="Saisies possibles" className="flex flex-col gap-3">
          {candidates.map((manual) => {
            const isChosen = choice?.action === "merge" && choice.manualId === manual.id;
            const isTaken = takenIds.has(manual.id);
            return (
              <li
                key={manual.id}
                className={cn(
                  "flex flex-col gap-2 rounded-2xl border border-glass-border p-3",
                  isChosen && "border-brand bg-brand/10",
                )}
              >
                <StatementLine
                  title={manual.label}
                  date={manual.date}
                  amount={null}
                  tag={manual.tag}
                />
                <Button
                  type="button"
                  variant={isChosen ? "default" : "outline"}
                  aria-pressed={isChosen}
                  disabled={isTaken}
                  className={CHOICE_CLASSES}
                  onClick={() => onChoose({ index, action: "merge", manualId: manual.id })}
                >
                  {isChosen ? <Check aria-hidden /> : null}
                  Fusionner avec cette saisie
                </Button>
                {isTaken ? (
                  <p className="text-xs text-muted-foreground">Déjà choisie pour une autre ligne.</p>
                ) : null}
              </li>
            );
          })}
        </ul>
        <Button
          type="button"
          variant={isCreated ? "default" : "outline"}
          aria-pressed={isCreated}
          className={CHOICE_CLASSES}
          onClick={() => onChoose({ index, action: "create" })}
        >
          {isCreated ? <Check aria-hidden /> : null}
          Créer comme nouvelle transaction distincte
        </Button>
      </section>
    </li>
  );
}
