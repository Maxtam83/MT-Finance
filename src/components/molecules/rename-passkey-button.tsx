"use client";

import { Pencil } from "lucide-react";
import { renamePasskey } from "@/actions/passkeys";
import { Button } from "@/components/atoms/button";
import { DialogClose } from "@/components/atoms/dialog";
import { FormMessage } from "@/components/atoms/form-message";
import { ActionDialog } from "@/components/molecules/action-dialog";
import { FormField } from "@/components/molecules/form-field";
import { useActionForm } from "@/hooks/use-action-form";
import { PASSKEY_NAME_MAX_LENGTH } from "@/lib/validations/passkey";
import { useNotifyingAction } from "@/providers/feedback-provider";

interface RenamePasskeyButtonProps {
  id: string;
  /** Nom affiché, proposé comme point de départ. */
  currentName: string;
  /** Désignation précise de la passkey. */
  label: string;
}

/** Champ de renommage ; la fenêtre se referme seulement après un succès. */
function RenamePasskeyForm({
  id,
  currentName,
  onDone,
}: {
  id: string;
  currentName: string;
  onDone: () => void;
}) {
  const action = useNotifyingAction(renamePasskey, onDone);
  const { state, isPending, formProps } = useActionForm(action);

  return (
    <form {...formProps} className="flex flex-col gap-4">
      <input type="hidden" name="passkeyId" value={id} />
      <FormField
        id={`passkey-name-${id}`}
        name="name"
        label="Nouveau nom"
        defaultValue={currentName}
        maxLength={PASSKEY_NAME_MAX_LENGTH}
        required
      />
      <div className="flex flex-wrap gap-2">
        <Button type="submit" size="lg" disabled={isPending}>
          Enregistrer
        </Button>
        <DialogClose render={<Button type="button" size="lg" variant="ghost" />}>
          Annuler
        </DialogClose>
      </div>
      <FormMessage state={state} />
    </form>
  );
}

/** Renommage d'une passkey. */
export function RenamePasskeyButton({ id, currentName, label }: RenamePasskeyButtonProps) {
  return (
    <ActionDialog
      title="Renommer la passkey"
      description={label}
      trigger={
        <Button type="button" variant="ghost" size="icon-lg" aria-label={`Renommer ${label}`}>
          <Pencil />
        </Button>
      }
    >
      {(close) => <RenamePasskeyForm id={id} currentName={currentName} onDone={close} />}
    </ActionDialog>
  );
}
