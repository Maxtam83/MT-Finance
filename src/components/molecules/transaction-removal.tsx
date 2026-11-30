"use client";

import { Trash2 } from "lucide-react";
import { removeTransaction } from "@/actions/transactions";
import { ConfirmAction } from "@/components/molecules/confirm-action";
import type { RemovalSettings } from "@/components/molecules/confirm-action";
import { RadioOptionGroup } from "@/components/molecules/radio-option-group";
import type { TransactionView } from "@/lib/transactions/queries";

/** Choix proposés pour une opération venue d'un relevé. */
const IMPORTED_CHOICES = [
  { value: "hide", label: "Masquer : un nouvel import ne la recréera pas" },
  { value: "delete", label: "Supprimer définitivement : un nouvel import la recréera" },
];

/**
 * Confirmation du retrait d'une opération. Une opération importée peut être
 * masquée plutôt qu'effacée.
 */
export function transactionRemoval(transaction: TransactionView): RemovalSettings {
  const { id, isImported, transfer } = transaction;
  const linked = transfer
    ? " Ce virement est lié : le mouvement de l'autre compte suit le même sort."
    : "";
  const consequence = isImported
    ? "Cette opération vient d'un relevé. Masquée, elle sort du solde et reste restaurable."
    : "La suppression est définitive et le solde est recalculé.";

  return {
    action: removeTransaction,
    fields: isImported ? { transactionId: id } : { transactionId: id, mode: "delete" },
    title: "Supprimer l'opération",
    warning: consequence + linked,
    choices: isImported ? (
      <RadioOptionGroup
        name="mode"
        legend="Que faire de cette opération ?"
        options={IMPORTED_CHOICES}
        defaultValue="hide"
      />
    ) : undefined,
    confirmLabel: "Confirmer",
    confirmVariant: "destructive",
  };
}

interface DeleteTransactionButtonProps {
  transaction: TransactionView;
  /** Désignation courte, pour le nom accessible du bouton. */
  label: string;
  subject: string;
}

/** Suppression d'une opération depuis son icône, sur ordinateur. */
export function DeleteTransactionButton({
  transaction,
  label,
  subject,
}: DeleteTransactionButtonProps) {
  return (
    <ConfirmAction
      {...transactionRemoval(transaction)}
      triggerLabel={`Supprimer ${label}`}
      triggerIcon={<Trash2 />}
      triggerVariant="ghost"
      subject={subject}
    />
  );
}
