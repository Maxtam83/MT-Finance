"use client";

import { useActionState, useState } from "react";
import { deleteAccount } from "@/actions/accounts";
import { initialActionState } from "@/actions/action-state";
import { Button } from "@/components/atoms/button";
import { FormMessage } from "@/components/atoms/form-message";
import { FormField } from "@/components/molecules/form-field";
import { useNotifyingAction } from "@/providers/feedback-provider";

/** Suppression définitive : le bouton ne s'active qu'une fois le nom du compte saisi. */
export function DeleteAccountForm({
  accountId,
  accountName,
}: {
  accountId: string;
  accountName: string;
}) {
  const [isOpen, setIsOpen] = useState(false);
  const [typed, setTyped] = useState("");
  const action = useNotifyingAction(deleteAccount);
  const [state, formAction, isPending] = useActionState(action, initialActionState);

  if (!isOpen) {
    return (
      <Button type="button" variant="destructive" size="lg" onClick={() => setIsOpen(true)}>
        Supprimer définitivement
      </Button>
    );
  }

  /** Referme le formulaire et oublie la saisie. */
  function close() {
    setIsOpen(false);
    setTyped("");
  }

  return (
    <form
      action={formAction}
      className="flex w-full flex-col gap-3 rounded-2xl border border-destructive/30 p-3"
    >
      <input type="hidden" name="accountId" value={accountId} />
      <p className="text-sm">
        Cette suppression est définitive&nbsp;: le compte, ses transactions, ses valorisations et les
        règles qui le visent seront effacés. Pour le masquer sans rien perdre, archivez-le.
      </p>
      <FormField
        id={`delete-account-${accountId}`}
        name="confirmation"
        label={`Pour confirmer, saisissez «\u00a0${accountName}\u00a0»`}
        value={typed}
        onChange={(event) => setTyped(event.target.value)}
        required
      />
      <div className="flex flex-wrap gap-2">
        <Button
          type="submit"
          size="lg"
          variant="destructive"
          disabled={isPending || typed.trim() !== accountName}
        >
          Supprimer ce compte
        </Button>
        <Button type="button" size="lg" variant="ghost" onClick={close}>
          Annuler
        </Button>
      </div>
      <FormMessage state={state} />
    </form>
  );
}
