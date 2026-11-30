"use client";

import { useState } from "react";
import { updateTransaction } from "@/actions/transactions";
import { Button } from "@/components/atoms/button";
import { FormMessage } from "@/components/atoms/form-message";
import { AmountField } from "@/components/molecules/amount-field";
import { ConsentCheckbox } from "@/components/molecules/consent-checkbox";
import { FormField } from "@/components/molecules/form-field";
import { SelectField } from "@/components/molecules/select-field";
import { TypeChoice } from "@/components/molecules/type-choice";
import { useActionForm } from "@/hooks/use-action-form";
import { MIN_START_DATE } from "@/lib/accounts/constants";
import { quote } from "@/lib/format";
import { formatCentsForInput } from "@/lib/money";
import { TRANSACTION_LABEL_MAX_LENGTH } from "@/lib/transactions/constants";
import type { TransactionType } from "@/lib/transactions/constants";
import type { TagOption, TransactionView } from "@/lib/transactions/queries";
import { useNotifyingAction } from "@/providers/feedback-provider";

interface TransactionEditFormProps {
  transaction: TransactionView;
  tags: readonly TagOption[];
  today: string;
  onClose: () => void;
}

/** Modification d'une opération. Le libellé d'origine est affiché sans être modifiable. */
export function TransactionEditForm({
  transaction,
  tags,
  today,
  onClose,
}: TransactionEditFormProps) {
  const action = useNotifyingAction(updateTransaction, onClose);
  const { state, isPending, formProps } = useActionForm(action);
  const [type, setType] = useState(transaction.type as TransactionType);
  const { id, transfer } = transaction;
  const isUnlinking = transfer !== null && type !== "INTERNAL_TRANSFER";

  return (
    <form {...formProps} className="flex w-full flex-col gap-4">
      <input type="hidden" name="transactionId" value={id} />
      <input type="hidden" name="version" value={transaction.version} />
      <p className="text-sm text-muted-foreground">
        Libellé d&apos;origine, conservé tel quel :{" "}
        <span className="font-medium wrap-anywhere text-foreground">
          {quote(transaction.rawLabel)}
        </span>
      </p>
      {transfer && !transfer.canChange ? (
        <p className="text-sm text-muted-foreground">
          Ce virement est lié à un compte archivé ou auquel vous n&apos;avez pas accès : seuls son
          libellé et son tag peuvent changer.
        </p>
      ) : null}
      <TypeChoice value={type} onChange={setType} />
      {isUnlinking ? (
        <ConsentCheckbox
          name="confirmUnlink"
          label="Retirer aussi le mouvement lié sur l'autre compte (un mouvement importé sera masqué)."
        />
      ) : null}
      <AmountField
        id={`edit-amount-${id}`}
        name="amount"
        label="Montant en euros"
        defaultValue={formatCentsForInput(Math.abs(transaction.amount))}
        required
      />
      <FormField
        id={`edit-date-${id}`}
        name="date"
        type="date"
        label="Date"
        min={MIN_START_DATE}
        max={today}
        defaultValue={transaction.date.toISOString().slice(0, 10)}
        required
      />
      <FormField
        id={`edit-label-${id}`}
        name="customLabel"
        label="Libellé de substitution (facultatif)"
        defaultValue={transaction.customLabel ?? ""}
        maxLength={TRANSACTION_LABEL_MAX_LENGTH}
      />
      <SelectField
        id={`edit-tag-${id}`}
        name="tagId"
        label="Tag"
        hint="Changer le tag ou le libellé protège cette opération : les règles ne la modifieront plus."
        options={[
          { value: "", label: "Aucun tag" },
          ...tags.map((tag) => ({ value: tag.id, label: tag.name })),
        ]}
        defaultValue={transaction.tag?.id ?? ""}
      />
      <div className="flex flex-wrap gap-2">
        <Button type="submit" size="lg" disabled={isPending}>
          Enregistrer
        </Button>
        <Button type="button" size="lg" variant="ghost" onClick={onClose}>
          Annuler
        </Button>
      </div>
      <FormMessage state={state} />
    </form>
  );
}
