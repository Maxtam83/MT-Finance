"use client";

import { cancelJointAccountRequest } from "@/actions/joint-accounts";
import { ConfirmAction } from "@/components/molecules/confirm-action";

/** Retire une demande envoyée, après confirmation. */
export function CancelRequestButton({
  requestId,
  inviteeEmail,
}: {
  requestId: string;
  inviteeEmail: string;
}) {
  return (
    <ConfirmAction
      action={cancelJointAccountRequest}
      fields={{ requestId }}
      triggerLabel="Annuler la demande"
      title="Annuler la demande"
      subject={`Demande envoyée à ${inviteeEmail}.`}
      warning="La personne ne pourra plus l'accepter."
      confirmLabel="Confirmer l'annulation"
      confirmVariant="destructive"
      cancelLabel="Garder la demande"
    />
  );
}
