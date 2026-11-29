"use client";

import { Trash2 } from "lucide-react";
import { removePasskey } from "@/actions/passkeys";
import { ConfirmAction } from "@/components/molecules/confirm-action";

/** Suppression d'une passkey, après confirmation. */
export function RemovePasskeyButton({ id, label }: { id: string; label: string }) {
  return (
    <ConfirmAction
      action={removePasskey}
      fields={{ passkeyId: id }}
      triggerLabel={`Supprimer ${label}`}
      triggerIcon={<Trash2 />}
      triggerVariant="ghost"
      title="Supprimer la passkey"
      subject={label}
      warning="Elle ne permettra plus de se connecter, mais les sessions déjà ouvertes restent actives : fermez-les dans le bloc Sessions. Effacez-la aussi de l'appareil, qui peut continuer à la proposer."
      confirmLabel="Supprimer la passkey"
      confirmVariant="destructive"
    />
  );
}
