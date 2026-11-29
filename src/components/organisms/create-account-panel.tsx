"use client";

import { Wallet } from "lucide-react";
import { CreatePanel } from "@/components/molecules/create-panel";
import { AccountForm } from "@/components/organisms/account-form";

/** Ajout d'un nouveau compte. */
export function CreateAccountPanel({ today }: { today: string }) {
  return (
    <CreatePanel
      buttonLabel="Nouveau compte"
      title="Nouveau compte"
      description="Il vous appartiendra."
      icon={<Wallet />}
    >
      {(close) => <AccountForm today={today} onClose={close} />}
    </CreatePanel>
  );
}
