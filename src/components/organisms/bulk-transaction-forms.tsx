"use client";

import { bulkTransactions } from "@/actions/transactions";
import type { ActionState } from "@/actions/action-state";
import { Button } from "@/components/atoms/button";
import { FormMessage } from "@/components/atoms/form-message";
import { ConfirmForm } from "@/components/molecules/confirm-action";
import { FormField } from "@/components/molecules/form-field";
import { RadioOptionGroup } from "@/components/molecules/radio-option-group";
import { SelectField } from "@/components/molecules/select-field";
import { useActionForm } from "@/hooks/use-action-form";
import { countLabel } from "@/lib/format";
import { TRANSACTION_LABEL_MAX_LENGTH } from "@/lib/transactions/constants";
import type { TagOption } from "@/lib/transactions/queries";
import { useNotifyingAction } from "@/providers/feedback-provider";

/** Opérations visées par une action en lot. */
export interface BulkTarget {
  accountId: string;
  transactionIds: readonly string[];
}

interface BulkFormProps extends BulkTarget {
  /** Appelé après un succès : referme l'écran et quitte la sélection. */
  onDone: () => void;
  onCancel: () => void;
}

/** Champs communs : le compte et chaque opération choisie. */
function TargetFields({ accountId, transactionIds, operation }: BulkTarget & { operation: string }) {
  return (
    <>
      <input type="hidden" name="accountId" value={accountId} />
      <input type="hidden" name="operation" value={operation} />
      {transactionIds.map((id) => (
        <input key={id} type="hidden" name="transactionIds" value={id} />
      ))}
    </>
  );
}

/** Boutons et message communs aux formulaires en lot. */
function BulkSubmit({
  isPending,
  onCancel,
  state,
}: {
  isPending: boolean;
  onCancel: () => void;
  state: ActionState;
}) {
  return (
    <>
      <div className="flex flex-wrap gap-2">
        <Button type="submit" size="lg" disabled={isPending}>
          Appliquer
        </Button>
        <Button type="button" size="lg" variant="ghost" onClick={onCancel}>
          Annuler
        </Button>
      </div>
      <FormMessage state={state} />
    </>
  );
}

/** Pose, change ou retire le tag des opérations choisies. */
export function BulkTagForm({
  tags,
  onDone,
  onCancel,
  ...target
}: BulkFormProps & { tags: readonly TagOption[] }) {
  const action = useNotifyingAction(bulkTransactions, onDone);
  const { state, isPending, formProps } = useActionForm(action);

  return (
    <form {...formProps} className="flex w-full flex-col gap-4">
      <TargetFields {...target} operation="tag" />
      <SelectField
        id="bulk-tag"
        name="tagId"
        label="Tag"
        hint="Poser, changer ou retirer le tag protège ces opérations : les règles ne les modifieront plus."
        options={[
          { value: "", label: "Aucun tag (retirer le tag)" },
          ...tags.map((tag) => ({ value: tag.id, label: tag.name })),
        ]}
        defaultValue=""
      />
      <BulkSubmit isPending={isPending} onCancel={onCancel} state={state} />
    </form>
  );
}

/** Pose, change ou retire le libellé de substitution des opérations choisies. */
export function BulkLabelForm({ onDone, onCancel, ...target }: BulkFormProps) {
  const action = useNotifyingAction(bulkTransactions, onDone);
  const { state, isPending, formProps } = useActionForm(action);

  return (
    <form {...formProps} className="flex w-full flex-col gap-4">
      <TargetFields {...target} operation="label" />
      <FormField
        id="bulk-label"
        name="customLabel"
        label="Libellé de substitution"
        maxLength={TRANSACTION_LABEL_MAX_LENGTH}
      />
      <p className="text-xs text-muted-foreground">
        Laissez le champ vide pour retirer le libellé de substitution : le libellé d&apos;origine
        reprend sa place. Le libellé d&apos;origine n&apos;est jamais modifié.
      </p>
      <BulkSubmit isPending={isPending} onCancel={onCancel} state={state} />
    </form>
  );
}

const BULK_DELETE_CHOICES = [
  { value: "hide", label: "Masquer les opérations importées : un nouvel import ne les recréera pas" },
  { value: "delete", label: "Tout supprimer définitivement : un nouvel import recréera les importées" },
];

/** Confirmation de la suppression des opérations choisies. */
export function BulkDeleteForm({ accountId, transactionIds, onDone }: BulkFormProps) {
  return (
    <ConfirmForm
      action={bulkTransactions}
      fields={{ accountId, operation: "delete", transactionIds }}
      warning={`Supprimer ${countLabel(transactionIds.length, "opération")} ? Les saisies sont effacées pour de bon et les soldes recalculés. Un virement lié suit le même sort, sauf s'il touche un compte archivé ou auquel vous n'avez pas accès : il est alors ignoré.`}
      choices={
        <RadioOptionGroup
          name="mode"
          legend="Que faire des opérations venues d'un relevé ?"
          options={BULK_DELETE_CHOICES}
          defaultValue="hide"
        />
      }
      confirmLabel="Confirmer"
      confirmVariant="destructive"
      onDone={onDone}
    />
  );
}
