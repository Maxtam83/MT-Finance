"use client";

import { archiveAccount } from "@/actions/accounts";
import { ConfirmAction } from "@/components/molecules/confirm-action";
import { useNotifyingAction } from "@/providers/feedback-provider";

/** Désactive un compte sans perdre son historique, après confirmation. */
export function ArchiveAccountButton({
  accountId,
  isShared,
}: {
  accountId: string;
  isShared: boolean;
}) {
  const action = useNotifyingAction(archiveAccount);
  const base = "Le compte sera masqué des calculs ; son historique est conservé.";
  const consequence = isShared
    ? "L'autre personne le verra aussi comme archivé."
    : "Une demande de partage en attente serait annulée.";

  return (
    <ConfirmAction
      action={action}
      fields={{ accountId }}
      triggerLabel="Archiver"
      warning={`${base} ${consequence}`}
      confirmLabel="Archiver le compte"
    />
  );
}
