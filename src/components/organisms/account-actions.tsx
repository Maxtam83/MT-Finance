"use client";

import { Pencil } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/atoms/button";
import { ArchiveAccountButton } from "@/components/molecules/archive-account-button";
import { RestoreAccountButton } from "@/components/molecules/restore-account-button";
import { AccountForm } from "@/components/organisms/account-form";
import { DeleteAccountForm } from "@/components/organisms/delete-account-form";
import type { AccountSummary } from "@/lib/joint-accounts/queries";

/** Gestion d'un compte par son propriétaire : modification, archivage, suppression. */
export function AccountActions({ account, today }: { account: AccountSummary; today: string }) {
  const [isEditing, setIsEditing] = useState(false);
  const { id, name, isActive, joint } = account;

  return (
    <div className="flex w-full flex-wrap items-center gap-2 border-t border-glass-border pt-4">
      {isEditing ? (
        <AccountForm account={account} today={today} onClose={() => setIsEditing(false)} />
      ) : (
        <>
          <Button variant="outline" size="lg" onClick={() => setIsEditing(true)}>
            <Pencil />
            Modifier
          </Button>
          {isActive ? (
            <ArchiveAccountButton accountId={id} isShared={joint !== null} />
          ) : (
            <RestoreAccountButton accountId={id} />
          )}
          {joint ? (
            <p className="w-full text-xs text-muted-foreground">
              Pour supprimer ce compte, arrêtez d&apos;abord le partage.
            </p>
          ) : (
            <DeleteAccountForm accountId={id} accountName={name} />
          )}
        </>
      )}
    </div>
  );
}
