"use client";

import { Plus } from "lucide-react";
import { Button } from "@/components/atoms/button";
import { ActionDialog } from "@/components/molecules/action-dialog";
import { AccountForm } from "@/components/organisms/account-form";

/** Ajout d'un nouveau compte. */
export function CreateAccountButton({ today }: { today: string }) {
  return (
    <ActionDialog
      title="Nouveau compte"
      description="Il vous appartiendra."
      trigger={
        <Button size="lg">
          <Plus aria-hidden />
          Nouveau compte
        </Button>
      }
    >
      {(close) => <AccountForm today={today} onClose={close} />}
    </ActionDialog>
  );
}
