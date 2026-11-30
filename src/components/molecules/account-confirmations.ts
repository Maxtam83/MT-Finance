import { archiveAccount } from "@/actions/accounts";
import {
  cancelJointAccountRequest,
  leaveSharedAccount,
  stopAccountSharing,
} from "@/actions/joint-accounts";
import type { RemovalSettings } from "@/components/molecules/confirm-action";

/* Textes et envois des confirmations proposées par le menu d'un compte. */

/** Archivage : le compte est désactivé sans perdre son historique. */
export function archiveConfirmation(accountId: string, isShared: boolean): RemovalSettings {
  const base = "Le compte sera masqué des calculs ; son historique est conservé.";
  const consequence = isShared
    ? "L'autre personne le verra aussi comme archivé."
    : "Une demande de partage en attente serait annulée.";

  return {
    action: archiveAccount,
    fields: { accountId },
    title: "Archiver ce compte",
    warning: `${base} ${consequence}`,
    confirmLabel: "Archiver le compte",
  };
}

/** Fin d'un compte joint : arrêt par le propriétaire, ou départ de l'invité. */
export function endSharingConfirmation(
  accountId: string,
  isOwner: boolean,
  sharedWith: string,
): RemovalSettings {
  const warning = isOwner
    ? `${sharedWith} perdra l'accès immédiatement. Ses tags seront détachés du compte et ses règles propres à ce compte supprimées.`
    : "Vous perdrez l'accès immédiatement. Vos tags seront détachés du compte et vos règles propres à ce compte supprimées.";

  return {
    action: isOwner ? stopAccountSharing : leaveSharedAccount,
    fields: { accountId },
    title: isOwner ? "Arrêter le partage" : "Quitter le compte joint",
    warning,
    confirmLabel: isOwner ? "Confirmer l'arrêt du partage" : "Confirmer mon départ",
    confirmVariant: "destructive",
  };
}

/** Retrait d'une demande de partage envoyée. */
export function cancelRequestConfirmation(requestId: string): RemovalSettings {
  return {
    action: cancelJointAccountRequest,
    fields: { requestId },
    title: "Annuler la demande",
    warning: "La personne ne pourra plus l'accepter.",
    confirmLabel: "Confirmer l'annulation",
    confirmVariant: "destructive",
    cancelLabel: "Garder la demande",
  };
}
