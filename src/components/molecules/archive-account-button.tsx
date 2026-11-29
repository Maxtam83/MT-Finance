"use client";

import { archiveAccount } from "@/actions/accounts";
import { ConfirmAction } from "@/components/molecules/confirm-action";
import { quote } from "@/lib/format";

/** Désactive un compte sans perdre son historique, après confirmation. */
export function ArchiveAccountButton({
  accountId,
  accountName,
  isShared,
}: {
  accountId: string;
  accountName: string;
  isShared: boolean;
}) {
  const base = "Le compte sera masqué des calculs ; son historique est conservé.";
  const consequence = isShared
    ? "L'autre personne le verra aussi comme archivé."
    : "Une demande de partage en attente serait annulée.";

  return (
    <ConfirmAction
      action={archiveAccount}
      fields={{ accountId }}
      triggerLabel="Archiver"
      title="Archiver ce compte"
      subject={quote(accountName)}
      warning={`${base} ${consequence}`}
      confirmLabel="Archiver le compte"
    />
  );
}
