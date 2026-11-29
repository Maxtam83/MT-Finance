"use client";

import { Trash2 } from "lucide-react";
import { deleteRule } from "@/actions/rules";
import { ConfirmAction } from "@/components/molecules/confirm-action";
import type { RemovalSettings } from "@/components/molecules/confirm-action";

/** Confirmation de la suppression d'une règle, avec son effet sur le passé. */
export function ruleRemoval(ruleId: string): RemovalSettings {
  return {
    action: deleteRule,
    fields: { ruleId },
    title: "Supprimer la règle",
    warning:
      "Les transactions qu'elle reconnaît seront recalculées avec vos autres règles ; sans autre règle, elles perdront leur tag et leur libellé. Vos corrections manuelles sont conservées.",
    confirmLabel: "Supprimer la règle",
    confirmVariant: "destructive",
  };
}

interface DeleteRuleButtonProps {
  ruleId: string;
  /** Désignation courte, pour le nom accessible du bouton. */
  label: string;
  /** Ce que la règle reconnaît, rappelé dans la fenêtre. */
  subject: string;
}

/** Suppression d'une règle depuis son icône, sur ordinateur. */
export function DeleteRuleButton({ ruleId, label, subject }: DeleteRuleButtonProps) {
  return (
    <ConfirmAction
      {...ruleRemoval(ruleId)}
      triggerLabel={`Supprimer ${label}`}
      triggerIcon={<Trash2 />}
      triggerVariant="ghost"
      subject={subject}
    />
  );
}
