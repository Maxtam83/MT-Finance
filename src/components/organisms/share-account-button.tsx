"use client";

import { Users } from "lucide-react";
import { Button } from "@/components/atoms/button";
import { DialogClose } from "@/components/atoms/dialog";
import { ActionDialog } from "@/components/molecules/action-dialog";
import { ShareAccountForm } from "@/components/organisms/share-account-form";
import { quote } from "@/lib/format";

/** Transformation d'un compte en compte joint. */
export function ShareAccountButton({
  accountId,
  accountName,
}: {
  accountId: string;
  accountName: string;
}) {
  return (
    <ActionDialog
      title="Transformer en compte joint"
      description={`Partagez ${quote(accountName)} avec une autre personne. Elle devra valider la demande.`}
      trigger={
        <Button variant="outline" size="lg">
          <Users aria-hidden />
          Transformer en compte joint
        </Button>
      }
    >
      {(close) => (
        <ShareAccountForm
          accountId={accountId}
          onSent={close}
          secondaryAction={
            <DialogClose render={<Button type="button" size="lg" variant="ghost" />}>
              Annuler
            </DialogClose>
          }
        />
      )}
    </ActionDialog>
  );
}
