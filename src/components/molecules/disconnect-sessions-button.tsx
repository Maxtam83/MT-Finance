"use client";

import { disconnectOtherSessions } from "@/actions/sessions";
import { ConfirmAction } from "@/components/molecules/confirm-action";

/** Déconnexion des autres appareils, après confirmation. */
export function DisconnectSessionsButton() {
  return (
    <ConfirmAction
      action={disconnectOtherSessions}
      fields={{}}
      triggerLabel="Déconnecter les autres appareils"
      title="Déconnecter les autres appareils"
      warning="Ils devront se reconnecter. Un appareil perdu peut revenir avec sa passkey, ou avec un compte GitHub ou Google resté ouvert : supprimez d'abord sa passkey et sécurisez ces comptes."
      confirmLabel="Confirmer la déconnexion"
      confirmVariant="destructive"
    />
  );
}
