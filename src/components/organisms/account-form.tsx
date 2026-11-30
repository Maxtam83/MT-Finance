"use client";

import { createAccount, updateAccount } from "@/actions/accounts";
import { Button } from "@/components/atoms/button";
import { FormMessage } from "@/components/atoms/form-message";
import { AmountField } from "@/components/molecules/amount-field";
import { FormField } from "@/components/molecules/form-field";
import { RadioOptionGroup } from "@/components/molecules/radio-option-group";
import { SelectField } from "@/components/molecules/select-field";
import { useActionForm } from "@/hooks/use-action-form";
import {
  ACCOUNT_NAME_MAX_LENGTH,
  ACCOUNT_SCOPES,
  ACCOUNT_TYPES,
  MIN_START_DATE,
} from "@/lib/accounts/constants";
import { ACCOUNT_SCOPE_LABELS, getAccountTypeLabel } from "@/lib/accounts/labels";
import type { AccountSummary } from "@/lib/joint-accounts/queries";
import { formatCentsForInput } from "@/lib/money";
import { useNotifyingAction } from "@/providers/feedback-provider";

const TYPE_OPTIONS = ACCOUNT_TYPES.map((value) => ({ value, label: getAccountTypeLabel(value) }));
const SCOPE_OPTIONS = ACCOUNT_SCOPES.map((value) => ({
  value,
  label: ACCOUNT_SCOPE_LABELS[value],
}));

interface AccountFormProps {
  /** Compte à modifier ; absent pour une création. */
  account?: AccountSummary;
  /** Jour courant au format AAAA-MM-JJ, calculé par le serveur. */
  today: string;
  onClose: () => void;
}

/** Création ou modification d'un compte. */
export function AccountForm({ account, today, onClose }: AccountFormProps) {
  const action = useNotifyingAction(account ? updateAccount : createAccount, onClose);
  const { state, isPending, formProps } = useActionForm(action);
  const suffix = account?.id ?? "nouveau";

  return (
    <form {...formProps} className="flex w-full flex-col gap-4">
      {account ? <input type="hidden" name="accountId" value={account.id} /> : null}
      <FormField
        id={`account-name-${suffix}`}
        name="name"
        label="Nom du compte"
        placeholder="Ex. : Boursobank Courant"
        defaultValue={account?.name}
        maxLength={ACCOUNT_NAME_MAX_LENGTH}
        required
      />
      <SelectField
        id={`account-type-${suffix}`}
        name="type"
        label="Type de compte"
        options={TYPE_OPTIONS}
        defaultValue={account?.type ?? "CHECKING"}
      />
      <RadioOptionGroup
        name="scope"
        legend="Périmètre"
        options={SCOPE_OPTIONS}
        defaultValue={account?.scope ?? "PERSONAL"}
      />
      <AmountField
        id={`account-balance-${suffix}`}
        name="initialBalance"
        label="Solde initial en euros"
        placeholder="Ex. : 1234,56"
        defaultValue={account ? formatCentsForInput(account.initialBalance) : ""}
        // Un découvert est un solde négatif.
        isSigned
      />
      <p className="-mt-2 text-xs text-muted-foreground">
        Solde à la date de départ. Il est obligatoire pour un compte courant, professionnel ou
        d&apos;épargne.
      </p>
      <FormField
        id={`account-date-${suffix}`}
        name="initialBalanceDate"
        type="date"
        label="Date de départ"
        min={MIN_START_DATE}
        max={today}
        defaultValue={account ? account.initialBalanceDate.toISOString().slice(0, 10) : today}
        required
      />
      <div className="flex flex-wrap gap-2">
        <Button type="submit" size="lg" disabled={isPending}>
          {account ? "Enregistrer" : "Créer le compte"}
        </Button>
        <Button type="button" size="lg" variant="ghost" onClick={onClose}>
          Annuler
        </Button>
      </div>
      <FormMessage state={state} />
    </form>
  );
}
