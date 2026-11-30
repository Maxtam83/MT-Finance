"use client";

import { useState } from "react";
import { createTransaction } from "@/actions/transactions";
import { Button } from "@/components/atoms/button";
import { FormMessage } from "@/components/atoms/form-message";
import { AmountField } from "@/components/molecules/amount-field";
import { FormField } from "@/components/molecules/form-field";
import { SelectField } from "@/components/molecules/select-field";
import { TypeChoice } from "@/components/molecules/type-choice";
import { useActionForm } from "@/hooks/use-action-form";
import { MIN_START_DATE } from "@/lib/accounts/constants";
import { TRANSACTION_LABEL_MAX_LENGTH } from "@/lib/transactions/constants";
import type { TransactionType } from "@/lib/transactions/constants";
import type { EntryAccount } from "@/lib/transactions/queries";
import { useNotifyingAction } from "@/providers/feedback-provider";

interface TransactionFormProps {
  /** Comptes actifs de la personne ; il y en a au moins un. */
  accounts: readonly EntryAccount[];
  /** Jour courant au format AAAA-MM-JJ, calculé par le serveur. */
  today: string;
  /** Compte de la page d'où la saisie est ouverte. */
  defaultAccountId?: string;
  onClose: () => void;
}

/** Saisie rapide d'une opération ou d'un virement interne. */
export function TransactionForm({
  accounts,
  today,
  defaultAccountId,
  onClose,
}: TransactionFormProps) {
  const action = useNotifyingAction(createTransaction, onClose);
  const { state, isPending, formProps } = useActionForm(action);
  const [accountId, setAccountId] = useState(
    () => (accounts.find((account) => account.id === defaultAccountId) ?? accounts[0]!).id,
  );
  const [type, setType] = useState<TransactionType>("EXPENSE");
  const account = accounts.find((candidate) => candidate.id === accountId) ?? accounts[0]!;

  return (
    <form {...formProps} className="flex w-full flex-col gap-4">
      <TypeChoice value={type} onChange={setType} />
      <AmountField
        id="entry-amount"
        name="amount"
        label="Montant en euros"
        placeholder="Ex. : 12,50"
        required
      />
      <FormField
        id="entry-label"
        name="label"
        label="Libellé"
        placeholder="Ex. : Boulangerie"
        maxLength={TRANSACTION_LABEL_MAX_LENGTH}
        required
      />
      <SelectField
        id="entry-account"
        name="accountId"
        label={type === "INTERNAL_TRANSFER" ? "Compte débité" : "Compte"}
        options={accounts.map(({ id, name }) => ({ value: id, label: name }))}
        value={account.id}
        onChange={(event) => setAccountId(event.target.value)}
      />
      {type === "INTERNAL_TRANSFER" ? (
        <SelectField
          // Recréé quand le compte débité change : il ne peut pas être sa destination.
          key={`destination-${account.id}`}
          id="entry-destination"
          name="destinationId"
          label="Compte crédité (facultatif)"
          hint="S'il est indiqué, le mouvement inverse y est créé automatiquement."
          options={[
            { value: "", label: "Aucun" },
            ...accounts
              .filter((candidate) => candidate.id !== account.id)
              .map(({ id, name }) => ({ value: id, label: name })),
          ]}
        />
      ) : null}
      <FormField
        id="entry-date"
        name="date"
        type="date"
        label="Date"
        min={MIN_START_DATE}
        max={today}
        defaultValue={today}
        required
      />
      <SelectField
        // Les tags proposés dépendent du compte : le choix précédent est oublié.
        key={`tag-${account.id}`}
        id="entry-tag"
        name="tagId"
        label="Tag (facultatif)"
        hint="Sans choix, vos règles s'appliquent au libellé."
        options={[
          { value: "", label: "Automatique" },
          ...account.tags.map(({ id, name }) => ({ value: id, label: name })),
        ]}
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
