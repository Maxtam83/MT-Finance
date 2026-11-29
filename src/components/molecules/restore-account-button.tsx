"use client";

import { ArchiveRestore } from "lucide-react";
import { useActionState } from "react";
import { restoreAccount } from "@/actions/accounts";
import { initialActionState } from "@/actions/action-state";
import { Button } from "@/components/atoms/button";
import { FormMessage } from "@/components/atoms/form-message";
import { useNotifyingAction } from "@/providers/feedback-provider";

/** Réactive un compte archivé. */
export function RestoreAccountButton({ accountId }: { accountId: string }) {
  const action = useNotifyingAction(restoreAccount);
  const [state, formAction, isPending] = useActionState(action, initialActionState);

  return (
    <form action={formAction} className="flex flex-wrap items-center gap-2">
      <input type="hidden" name="accountId" value={accountId} />
      <Button type="submit" variant="outline" size="lg" disabled={isPending}>
        <ArchiveRestore />
        Réactiver
      </Button>
      <FormMessage state={state} />
    </form>
  );
}
