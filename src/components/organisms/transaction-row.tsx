"use client";

import { Pencil } from "lucide-react";
import { Button } from "@/components/atoms/button";
import { ActionDialog } from "@/components/molecules/action-dialog";
import { GestureRow } from "@/components/molecules/gesture-row";
import { RestoreTransactionButton } from "@/components/molecules/restore-transaction-button";
import {
  DeleteTransactionButton,
  transactionRemoval,
} from "@/components/molecules/transaction-removal";
import { TransactionSummary } from "@/components/molecules/transaction-summary";
import { TransactionEditForm } from "@/components/organisms/transaction-edit-form";
import { formatDate, quote } from "@/lib/format";
import { formatCents } from "@/lib/money";
import type { TagOption, TransactionView } from "@/lib/transactions/queries";

interface TransactionRowProps {
  transaction: TransactionView;
  tags: readonly TagOption[];
  today: string;
  /** Faux sur un compte archivé : l'historique se consulte seulement. */
  isWritable: boolean;
}

const ROW_CLASSES = "px-4 py-3";

/** Une ligne de l'historique, avec ce qu'on peut en faire. */
export function TransactionRow({ transaction, tags, today, isWritable }: TransactionRowProps) {
  const { id, rawLabel, customLabel, amount, date, isHidden, transfer } = transaction;
  const title = customLabel ?? rawLabel;
  const label = `l'opération ${title} du ${formatDate(date)}`;
  // La liste n'est plus visible derrière la fenêtre : l'opération visée y est rappelée.
  const subject = `${quote(title)}, ${formatCents(amount)}, le ${formatDate(date)}.`;

  if (!isWritable || isHidden) {
    return (
      <li className={`${ROW_CLASSES} flex flex-col gap-2`}>
        <TransactionSummary transaction={transaction} />
        {isWritable ? <RestoreTransactionButton transactionId={id} label={label} /> : null}
      </li>
    );
  }

  // Un virement lié à un compte hors d'atteinte ne peut pas être supprimé.
  const canRemove = transfer === null || transfer.canChange;

  /** Formulaire de modification, pour la fenêtre comme pour l'écran tactile. */
  function renderForm(close: () => void) {
    return (
      <TransactionEditForm transaction={transaction} tags={tags} today={today} onClose={close} />
    );
  }

  return (
    <GestureRow
      label={label}
      subject={subject}
      editTitle="Modifier l'opération"
      editContent={renderForm}
      removal={canRemove ? transactionRemoval(transaction) : undefined}
      className={`${ROW_CLASSES} grid grid-cols-[1fr] items-center gap-x-3 md:grid-cols-[1fr_auto]`}
    >
      <TransactionSummary transaction={transaction} />
      {/* Boutons réservés à l'ordinateur : sur mobile, les gestes les remplacent. */}
      <div className="hidden md:-mr-2 md:flex md:w-20 md:items-center md:justify-start">
        <ActionDialog
          title="Modifier l'opération"
          description={subject}
          trigger={
            <Button variant="ghost" size="icon-lg" aria-label={`Modifier ${label}`}>
              <Pencil />
            </Button>
          }
        >
          {renderForm}
        </ActionDialog>
        {canRemove ? (
          <DeleteTransactionButton transaction={transaction} label={label} subject={subject} />
        ) : null}
      </div>
    </GestureRow>
  );
}
