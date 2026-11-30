"use client";

import { ArrowLeft } from "lucide-react";
import { Button } from "@/components/atoms/button";
import { ConflictCard } from "@/components/organisms/conflict-card";
import { quote } from "@/lib/format";
import type { ImportDecision, ImportPreview } from "@/lib/import/preview";

interface ImportConflictsProps {
  preview: ImportPreview;
  choices: ReadonlyMap<number, ImportDecision>;
  isBusy: boolean;
  onChoose: (index: number, decision: ImportDecision) => void;
  onBack: () => void;
  onValidate: () => void;
}

/** Saisies retenues par les autres conflits que celui d'une ligne. */
function takenElsewhere(
  choices: ReadonlyMap<number, ImportDecision>,
  index: number,
): Set<string> {
  return new Set(
    [...choices.values()].flatMap((choice) =>
      choice.action === "merge" && choice.index !== index ? [choice.manualId] : [],
    ),
  );
}

/** Écran dédié aux lignes ambiguës ; l'import ne se valide qu'une fois toutes tranchées. */
export function ImportConflicts({
  preview,
  choices,
  isBusy,
  onChoose,
  onBack,
  onValidate,
}: ImportConflictsProps) {
  const { conflicts, accountName } = preview;
  const resolved = conflicts.filter(({ line }) => choices.has(line.index)).length;
  const isComplete = resolved === conflicts.length;

  return (
    <div className="flex flex-col gap-5">
      <Button type="button" variant="ghost" className="self-start" onClick={onBack}>
        <ArrowLeft aria-hidden />
        Retour au récapitulatif
      </Button>
      <div className="flex flex-col gap-1">
        <h2 className="text-2xl font-bold tracking-tight">Conflits à trancher</h2>
        <p className="max-w-2xl text-sm text-muted-foreground">
          Plusieurs rapprochements sont possibles. Pour chaque ligne du relevé, choisissez la saisie
          qu&apos;elle confirme, ou créez une opération distincte, par exemple pour le second de deux
          achats identiques dont un seul avait été saisi.
        </p>
        <p role="status" className="font-medium text-brand">
          Tranchés : {resolved} sur {conflicts.length}
        </p>
      </div>
      <ol className="flex flex-col gap-4">
        {conflicts.map((conflict, position) => (
          <ConflictCard
            key={conflict.line.index}
            conflict={conflict}
            position={position + 1}
            choice={choices.get(conflict.line.index)}
            takenIds={takenElsewhere(choices, conflict.line.index)}
            onChoose={(decision) => onChoose(conflict.line.index, decision)}
          />
        ))}
      </ol>
      <p className="text-sm text-muted-foreground">
        La validation enregistre tout le relevé sur {quote(accountName)}, en une seule fois.
      </p>
      <Button
        type="button"
        size="lg"
        className="self-start"
        onClick={onValidate}
        disabled={!isComplete || isBusy}
      >
        {isBusy ? "Enregistrement…" : "Valider l'import"}
      </Button>
    </div>
  );
}
