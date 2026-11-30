"use client";

import { Info, TriangleAlert } from "lucide-react";
import type { ReactNode } from "react";
import { Alert, AlertDescription } from "@/components/atoms/alert";
import { Button } from "@/components/atoms/button";
import { CheckboxField } from "@/components/molecules/checkbox-field";
import { ImportCounts } from "@/components/molecules/import-counts";
import { PagedList } from "@/components/molecules/paged-list";
import { StatementLine } from "@/components/molecules/statement-line";
import type { LoadedStatement } from "@/hooks/use-import-flow";
import { getAccountTypeLabel } from "@/lib/accounts/labels";
import { countLabel, formatDay, quote } from "@/lib/format";
import { SKIP_REASON_LABELS, STATEMENT_SOURCE_LABELS } from "@/lib/import/constants";
import type { ImportDecision, ImportPreview, PreviewLine, PreviewMerge } from "@/lib/import/preview";
import type { ImportAccount } from "@/lib/import/queries";
import type { SkippedLine } from "@/lib/import/types";

interface ImportRecapProps {
  account: ImportAccount;
  loaded: LoadedStatement;
  preview: ImportPreview;
  choices: ReadonlyMap<number, ImportDecision>;
  isBusy: boolean;
  onChoose: (index: number, decision: ImportDecision | null) => void;
  onResolve: () => void;
  onValidate: () => void;
  onCancel: () => void;
}

/** Première et dernière date des opérations lues. */
function describePeriod({ statement }: LoadedStatement): string {
  const days = statement.lines.map((line) => line.date).sort();
  return `du ${formatDay(days[0]!)} au ${formatDay(days[days.length - 1]!)}`;
}

/** Bloc titré du récapitulatif. */
function RecapSection({
  title,
  help,
  children,
}: {
  title: string;
  help?: string;
  children: ReactNode;
}) {
  return (
    <section aria-label={title} className="flex flex-col gap-3">
      <h3 className="text-lg font-semibold tracking-tight">{title}</h3>
      {help ? <p className="-mt-2 text-sm text-muted-foreground">{help}</p> : null}
      {children}
    </section>
  );
}

/** Information à connaître avant de valider. */
function Note({ children }: { children: ReactNode }) {
  return (
    <p className="flex items-start gap-2 text-sm text-muted-foreground">
      <Info aria-hidden className="mt-0.5 size-4 shrink-0 text-brand" />
      <span>{children}</span>
    </p>
  );
}

/** Saisie manuelle confirmée par une ligne, avec la possibilité de les séparer. */
function MergeRow({
  merge: { line, manual },
  isApart,
  onToggle,
}: {
  merge: PreviewMerge;
  isApart: boolean;
  onToggle: (isApart: boolean) => void;
}) {
  return (
    <StatementLine
      title={manual.label}
      date={line.date}
      amount={line.amount}
      tag={manual.tag ?? line.tag}
    >
      <p className="text-sm wrap-anywhere text-muted-foreground">
        Ligne du relevé : {line.label}
        <br />
        Confirme votre saisie du {formatDay(manual.date)}.
      </p>
      <CheckboxField
        id={`import-apart-${line.index}`}
        label="Ne pas fusionner : créer une opération distincte"
        checked={isApart}
        onCheckedChange={onToggle}
      />
    </StatementLine>
  );
}

/** Opération que l'import créera. */
function AdditionRow({ line }: { line: PreviewLine }) {
  return (
    <StatementLine
      title={line.customLabel ?? line.label}
      date={line.date}
      amount={line.amount}
      tag={line.tag}
      isTransfer={line.isTransfer}
    >
      {line.customLabel === null ? null : (
        <p className="text-xs wrap-anywhere text-muted-foreground">
          Ligne du relevé : {line.label}
        </p>
      )}
    </StatementLine>
  );
}

/** Ligne que l'import laisse de côté, avec la raison. */
function SkippedRow({ line }: { line: SkippedLine }) {
  return (
    <StatementLine title={line.label} date={line.date} amount={line.amount}>
      <p className="text-sm text-muted-foreground">{SKIP_REASON_LABELS[line.reason]}</p>
    </StatementLine>
  );
}

/** Ce que l'import fera, à relire avant tout enregistrement. */
export function ImportRecap({
  account,
  loaded,
  preview,
  choices,
  isBusy,
  onChoose,
  onResolve,
  onValidate,
  onCancel,
}: ImportRecapProps) {
  const { statement, fileName } = loaded;
  const { additions, merges, conflicts, duplicates, beforeStart, accountName } = preview;
  const apart = merges.filter(({ line }) => choices.has(line.index)).length;
  const hasWork = additions.length + merges.length + conflicts.length > 0;
  // Les lignes écartées n'ont pas de rang propre : leur place dans la liste en tient lieu.
  const skipped = statement.skipped.map((line, position) => ({ line, position }));

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-1">
        <h2 className="text-2xl font-bold tracking-tight">Récapitulatif</h2>
        <p className="font-medium text-brand">Rien n&apos;est encore enregistré.</p>
      </div>
      <div className="glass flex flex-col gap-1 rounded-3xl px-5 py-4">
        <p className="text-sm text-muted-foreground">Compte qui recevra ces opérations</p>
        <p className="text-xl font-bold wrap-anywhere">{accountName}</p>
        <p className="text-sm text-muted-foreground">
          {getAccountTypeLabel(account.type)}
          {account.isShared ? " · compte joint" : ""}
        </p>
        <p className="mt-2 text-sm wrap-anywhere text-muted-foreground">
          {fileName} · {STATEMENT_SOURCE_LABELS[statement.source]} · {describePeriod(loaded)} ·{" "}
          {countLabel(statement.lines.length, "opération")}
        </p>
      </div>
      <ImportCounts
        counts={[
          { label: "À ajouter", value: additions.length + apart },
          { label: "À fusionner", value: merges.length - apart },
          { label: "À trancher", value: conflicts.length, isHighlighted: true },
          { label: "Déjà importées", value: duplicates },
        ]}
      />
      {statement.warnings.map((warning) => (
        <Alert key={warning} variant="destructive">
          <TriangleAlert />
          <AlertDescription>{warning}</AlertDescription>
        </Alert>
      ))}
      {beforeStart > 0 ? (
        <Note>
          {countLabel(beforeStart, "opération")} avant la date de départ du compte : elles entreront
          dans l&apos;historique sans compter dans le solde.
        </Note>
      ) : null}
      {preview.areRulesHidden ? (
        <Note>
          Compte joint : les règles de la personne référente s&apos;appliqueront à la validation.
          Leur effet n&apos;est pas montré ici.
        </Note>
      ) : null}
      {merges.length > 0 ? (
        <RecapSection
          title={`Fusions automatiques (${merges.length})`}
          help="Ces lignes confirment vos saisies, qui gardent leur libellé et leur tag. Vérifiez-les."
        >
          <PagedList
            label="Fusions automatiques"
            items={merges}
            getKey={({ line }) => line.index}
            renderItem={(merge) => (
              <MergeRow
                merge={merge}
                isApart={choices.has(merge.line.index)}
                onToggle={(isApart) => {
                  const { index } = merge.line;
                  onChoose(index, isApart ? { index, action: "create" } : null);
                }}
              />
            )}
          />
        </RecapSection>
      ) : null}
      {additions.length > 0 ? (
        <RecapSection title={`Nouvelles opérations (${additions.length})`}>
          <PagedList
            label="Nouvelles opérations"
            items={additions}
            getKey={(line) => line.index}
            renderItem={(line) => <AdditionRow line={line} />}
          />
        </RecapSection>
      ) : null}
      {skipped.length > 0 ? (
        <RecapSection title={`Lignes écartées (${skipped.length})`}>
          <PagedList
            label="Lignes écartées"
            items={skipped}
            getKey={({ position }) => position}
            renderItem={({ line }) => <SkippedRow line={line} />}
          />
        </RecapSection>
      ) : null}
      {hasWork ? (
        <p className="text-sm text-muted-foreground">
          {conflicts.length > 0
            ? "Tranchez les conflits pour pouvoir valider l'import."
            : `La validation enregistre ces opérations sur ${quote(accountName)}.`}
        </p>
      ) : (
        <Note>Toutes les opérations de ce relevé sont déjà importées.</Note>
      )}
      <div className="flex flex-wrap gap-2">
        {conflicts.length > 0 ? (
          <Button type="button" size="lg" onClick={onResolve}>
            Résoudre {countLabel(conflicts.length, "conflit")}
          </Button>
        ) : null}
        {hasWork && conflicts.length === 0 ? (
          <Button type="button" size="lg" onClick={onValidate} disabled={isBusy}>
            {isBusy ? "Enregistrement…" : "Valider l'import"}
          </Button>
        ) : null}
        <Button type="button" size="lg" variant="ghost" onClick={onCancel} disabled={isBusy}>
          {hasWork ? "Annuler" : "Choisir un autre fichier"}
        </Button>
      </div>
    </div>
  );
}
