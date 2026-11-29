"use client";

import { acceptJointAccountRequest, declineJointAccountRequest } from "@/actions/joint-accounts";
import { ConfirmAction } from "@/components/molecules/confirm-action";
import { quote } from "@/lib/format";
import type { ReceivedRequest } from "@/lib/joint-accounts/queries";

/**
 * Validation ou refus d'une demande reçue, chacun après confirmation. La fenêtre
 * masque la carte : elle rappelle ce à quoi la personne consent.
 */
export function RequestDecision({ request }: { request: ReceivedRequest }) {
  const { id, accountName, requesterEmail, tagOwner } = request;
  const subject = `Compte ${quote(accountName)} proposé par ${requesterEmail}.`;
  const tags =
    tagOwner === "INVITEE"
      ? `Vos tags s'y appliqueront ; ceux que ${requesterEmail} a posés sur ses opérations seront détachés, sans retour possible.`
      : `Les tags de ${requesterEmail} s'y appliqueront.`;

  return (
    <div className="flex flex-wrap gap-2">
      <ConfirmAction
        action={acceptJointAccountRequest}
        fields={{ requestId: id }}
        triggerLabel="Accepter"
        triggerVariant="default"
        title="Accepter la demande"
        subject={subject}
        warning={`Le compte deviendra un compte joint : vous accéderez à tout son historique et à ses futures opérations. ${tags}`}
        confirmLabel="Valider le compte joint"
      />
      <ConfirmAction
        action={declineJointAccountRequest}
        fields={{ requestId: id }}
        triggerLabel="Refuser"
        title="Refuser la demande"
        subject={subject}
        warning="La demande sera définitivement refusée."
        confirmLabel="Confirmer le refus"
        confirmVariant="destructive"
      />
    </div>
  );
}
