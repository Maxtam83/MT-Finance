"use client";

import { Trash2 } from "lucide-react";
import { deleteRule } from "@/actions/rules";
import { ConfirmAction } from "@/components/molecules/confirm-action";
import { useNotifyingAction } from "@/providers/feedback-provider";

/** Suppression d'une règle, après rappel de son effet sur le passé. */
export function DeleteRuleButton({ ruleId, label }: { ruleId: string; label: string }) {
  const action = useNotifyingAction(deleteRule);

  return (
    <ConfirmAction
      action={action}
      fields={{ ruleId }}
      triggerLabel={`Supprimer ${label}`}
      triggerIcon={<Trash2 />}
      triggerVariant="ghost"
      warning="Les transactions qu'elle reconnaît seront recalculées avec vos autres règles ; sans autre règle, elles perdront leur tag et leur libellé. Vos corrections manuelles sont conservées."
      confirmLabel="Supprimer la règle"
      confirmVariant="destructive"
    />
  );
}
