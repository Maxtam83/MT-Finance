"use client";

import { Pencil, Trash2 } from "lucide-react";
import { Button } from "@/components/atoms/button";
import { ActionDialog } from "@/components/molecules/action-dialog";
import { ArchiveAccountButton } from "@/components/molecules/archive-account-button";
import { RestoreAccountButton } from "@/components/molecules/restore-account-button";
import { AccountForm } from "@/components/organisms/account-form";
import { DeleteAccountForm } from "@/components/organisms/delete-account-form";
import { quote } from "@/lib/format";
import type { AccountSummary } from "@/lib/joint-accounts/queries";

/** Gestion d'un compte par son propriétaire : modification, archivage, suppression. */
export function AccountActions({ account, today }: { account: AccountSummary; today: string }) {
  const { id, name, isActive, joint } = account;

  return (
    <div className="flex w-full flex-wrap items-center gap-2 border-t border-glass-border pt-4">
      <ActionDialog
        title="Modifier le compte"
        description={quote(name)}
        trigger={
          <Button variant="outline" size="lg">
            <Pencil aria-hidden />
            Modifier
          </Button>
        }
      >
        {(close) => <AccountForm account={account} today={today} onClose={close} />}
      </ActionDialog>
      {isActive ? (
        <ArchiveAccountButton accountId={id} accountName={name} isShared={joint !== null} />
      ) : (
        <RestoreAccountButton accountId={id} />
      )}
      {joint ? (
        <p className="w-full text-xs text-muted-foreground">
          Pour supprimer ce compte, arrêtez d&apos;abord le partage.
        </p>
      ) : (
        <ActionDialog
          title="Supprimer définitivement"
          description={quote(name)}
          trigger={
            <Button variant="destructive" size="lg">
              <Trash2 aria-hidden />
              Supprimer définitivement
            </Button>
          }
        >
          {(close) => <DeleteAccountForm accountId={id} accountName={name} onDone={close} />}
        </ActionDialog>
      )}
    </div>
  );
}
