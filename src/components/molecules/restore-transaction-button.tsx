"use client";

import { ArchiveRestore } from "lucide-react";
import { useActionState } from "react";
import { initialActionState } from "@/actions/action-state";
import { restoreTransaction } from "@/actions/transactions";
import { Button } from "@/components/atoms/button";
import { FormMessage } from "@/components/atoms/form-message";
import { useNotifyingAction } from "@/providers/feedback-provider";

/** Réaffiche une opération masquée. */
export function RestoreTransactionButton({
  transactionId,
  label,
}: {
  transactionId: string;
  label: string;
}) {
  const action = useNotifyingAction(restoreTransaction);
  const [state, formAction, isPending] = useActionState(action, initialActionState);

  return (
    <form action={formAction} className="flex flex-col items-end gap-1">
      <input type="hidden" name="transactionId" value={transactionId} />
      <Button
        type="submit"
        variant="outline"
        size="lg"
        disabled={isPending}
        aria-label={`Restaurer ${label}`}
      >
        <ArchiveRestore aria-hidden />
        Restaurer
      </Button>
      {/* La réussite est annoncée par le message de la page : seul un refus reste ici. */}
      <FormMessage state={state.status === "error" ? state : initialActionState} />
    </form>
  );
}
