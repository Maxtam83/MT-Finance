"use client";

import { useActionState, useState } from "react";
import { deleteAccount } from "@/actions/accounts";
import { initialActionState } from "@/actions/action-state";
import { Button } from "@/components/atoms/button";
import { DialogClose } from "@/components/atoms/dialog";
import { FormMessage } from "@/components/atoms/form-message";
import { FormField } from "@/components/molecules/form-field";
import { quote } from "@/lib/format";
import { useNotifyingAction } from "@/providers/feedback-provider";

interface DeleteAccountFormProps {
  accountId: string;
  accountName: string;
  onDone: () => void;
}

/** Suppression définitive : le bouton ne s'active qu'une fois le nom du compte saisi. */
export function DeleteAccountForm({ accountId, accountName, onDone }: DeleteAccountFormProps) {
  const [typed, setTyped] = useState("");
  const action = useNotifyingAction(deleteAccount, onDone);
  const [state, formAction, isPending] = useActionState(action, initialActionState);

  return (
    <form action={formAction} className="flex flex-col gap-4">
      <input type="hidden" name="accountId" value={accountId} />
      <p className="text-sm">
        Cette suppression est définitive&nbsp;: le compte, ses transactions, ses valorisations et les
        règles qui le visent seront effacés. Pour le masquer sans rien perdre, archivez-le.
      </p>
      <FormField
        id={`delete-account-${accountId}`}
        name="confirmation"
        label={`Pour confirmer, saisissez ${quote(accountName)}`}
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
        <DialogClose render={<Button type="button" size="lg" variant="ghost" />}>
          Annuler
        </DialogClose>
      </div>
      <FormMessage state={state} />
    </form>
  );
}
