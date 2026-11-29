"use client";

import { Pencil } from "lucide-react";
import { useState } from "react";
import type { ActionState } from "@/actions/action-state";
import { renamePasskey } from "@/actions/passkeys";
import { Button } from "@/components/atoms/button";
import { FormMessage } from "@/components/atoms/form-message";
import { FormField } from "@/components/molecules/form-field";
import { useActionForm } from "@/hooks/use-action-form";
import { PASSKEY_NAME_MAX_LENGTH } from "@/lib/validations/passkey";

interface RenamePasskeyFormProps {
  id: string;
  /** Nom affiché, proposé comme point de départ. */
  currentName: string;
  /** Désignation précise de la passkey, pour le nom accessible du bouton. */
  label: string;
}

/** Champ de renommage ouvert à la demande ; il se referme après un succès. */
function RenameFields({ id, currentName, onClose }: {
  id: string;
  currentName: string;
  onClose: () => void;
}) {
  /** Enregistre le nom et ne referme le champ que si le serveur l'a accepté. */
  async function rename(previous: ActionState, formData: FormData): Promise<ActionState> {
    const result = await renamePasskey(previous, formData);
    if (result.status === "success") onClose();
    return result;
  }

  const { state, isPending, formProps } = useActionForm(rename);

  return (
    <form {...formProps} className="flex w-full flex-col gap-2">
      <input type="hidden" name="passkeyId" value={id} />
      <FormField
        id={`passkey-name-${id}`}
        name="name"
        label="Nouveau nom"
        defaultValue={currentName}
        maxLength={PASSKEY_NAME_MAX_LENGTH}
        required
        autoFocus
      />
      <div className="flex flex-wrap justify-end gap-2">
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

/** Renommage d'une passkey. */
export function RenamePasskeyForm({ id, currentName, label }: RenamePasskeyFormProps) {
  const [isEditing, setIsEditing] = useState(false);

  if (isEditing) {
    return <RenameFields id={id} currentName={currentName} onClose={() => setIsEditing(false)} />;
  }

  return (
    <Button
      type="button"
      variant="ghost"
      size="icon-lg"
      aria-label={`Renommer ${label}`}
      onClick={() => setIsEditing(true)}
    >
      <Pencil />
    </Button>
  );
}
