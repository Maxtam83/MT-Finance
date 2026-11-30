import { ArrowLeftRight, CircleCheck, Clock } from "lucide-react";
import { Badge } from "@/components/atoms/badge";
import { ColorDot } from "@/components/atoms/color-dot";
import { formatDate } from "@/lib/format";
import { formatCents } from "@/lib/money";
import type { TransactionView } from "@/lib/transactions/queries";
import { cn } from "@/lib/utils";

const CONFIRMED_LABELS: Record<string, string> = {
  CONFIRMED: "Confirmée par relevé",
  RECONCILED: "Rapprochée",
};

/** Montant coloré : vert pour une entrée, atténué avec une icône pour un virement. */
function Amount({ transaction }: { transaction: TransactionView }) {
  const { amount, type } = transaction;
  const isTransfer = type === "INTERNAL_TRANSFER";

  return (
    <p
      className={cn(
        "col-start-2 row-start-1 flex items-center gap-1.5 justify-self-end text-base font-semibold whitespace-nowrap tabular-nums",
        isTransfer ? "text-muted-foreground" : amount > 0 && "text-success",
      )}
    >
      {isTransfer ? (
        <>
          <ArrowLeftRight aria-hidden className="size-4" />
          <span className="sr-only">Virement interne : </span>
        </>
      ) : null}
      {amount > 0 ? "+" : ""}
      {formatCents(amount)}
    </p>
  );
}

/** Précisions utiles seulement dans certains cas. */
function describeNotes({ transfer, isCounted }: TransactionView): string[] {
  const direction = transfer?.accountName ? [`Lié à ${transfer.accountName}`] : [];
  return isCounted ? direction : [...direction, "Avant la date de départ, hors solde"];
}

/**
 * Une opération : le libellé de substitution en titre et le libellé d'origine en
 * dessous, sinon le seul libellé d'origine. Puis une ligne de détail et le montant.
 */
export function TransactionSummary({ transaction }: { transaction: TransactionView }) {
  const { rawLabel, customLabel, date, status, tag } = transaction;
  const notes = describeNotes(transaction);

  return (
    // Seul le titre partage sa ligne avec le montant : le reste a toute la largeur.
    <div className="grid min-w-0 grid-cols-[1fr_auto] items-start gap-x-3 gap-y-1">
      <p className="col-start-1 row-start-1 min-w-0 text-base font-semibold wrap-anywhere">
        {customLabel ?? rawLabel}
      </p>
      {customLabel === null ? null : (
        <p className="col-span-2 -mt-0.5 text-xs wrap-anywhere text-muted-foreground">
          <span className="sr-only">Libellé d&apos;origine : </span>
          {rawLabel}
        </p>
      )}
      <div className="col-span-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-muted-foreground">
        <span>{formatDate(date)}</span>
        {tag ? (
          <span className="inline-flex min-w-0 items-center gap-1.5">
            <ColorDot color={tag.color} />
            <span className="sr-only">Tag : </span>
            <span className="wrap-anywhere">{tag.name}</span>
          </span>
        ) : null}
        {status === "MANUAL" ? (
          <Badge variant="outline">
            <Clock aria-hidden />
            En attente relevé
          </Badge>
        ) : (
          <span className="inline-flex items-center" title={CONFIRMED_LABELS[status]}>
            <CircleCheck aria-hidden className="size-4 text-success" />
            <span className="sr-only">{CONFIRMED_LABELS[status]}</span>
          </span>
        )}
        {notes.map((note) => (
          <span key={note} className="wrap-anywhere">
            {note}
          </span>
        ))}
      </div>
      <Amount transaction={transaction} />
    </div>
  );
}
