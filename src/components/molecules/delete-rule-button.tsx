"use client";

import { Trash2 } from "lucide-react";
import { deleteRule } from "@/actions/rules";
import { ConfirmAction } from "@/components/molecules/confirm-action";

interface DeleteRuleButtonProps {
  ruleId: string;
  /** Désignation courte, pour le nom accessible du bouton. */
  label: string;
  /** Ce que la règle reconnaît, rappelé dans la fenêtre. */
  subject: string;
}

/** Suppression d'une règle, après rappel de son effet sur le passé. */
export function DeleteRuleButton({ ruleId, label, subject }: DeleteRuleButtonProps) {
  return (
    <ConfirmAction
      action={deleteRule}
      fields={{ ruleId }}
      triggerLabel={`Supprimer ${label}`}
      triggerIcon={<Trash2 />}
      triggerVariant="ghost"
      title="Supprimer la règle"
      subject={subject}
      warning="Les transactions qu'elle reconnaît seront recalculées avec vos autres règles ; sans autre règle, elles perdront leur tag et leur libellé. Vos corrections manuelles sont conservées."
      confirmLabel="Supprimer la règle"
      confirmVariant="destructive"
    />
  );
}
