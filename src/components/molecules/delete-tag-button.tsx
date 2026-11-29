"use client";

import { Trash2 } from "lucide-react";
import { deleteTag } from "@/actions/tags";
import { ConfirmAction } from "@/components/molecules/confirm-action";
import type { TagSummary } from "@/lib/tags/queries";
import { useNotifyingAction } from "@/providers/feedback-provider";

/** Annonce ce que la suppression du tag va changer. */
export function describeTagRemoval({ transactionCount, ruleCount }: TagSummary): string {
  const transactions =
    transactionCount === 0
      ? "Aucune transaction ne porte ce tag."
      : `L'étiquette sera retirée de ${transactionCount === 1 ? "1 transaction" : `${transactionCount} transactions`}. Aucune transaction n'est supprimée.`;
  const rules =
    ruleCount === 0
      ? ""
      : ` Règles concernées : ${ruleCount}. Sans libellé de substitution, elles n'auront plus d'effet.`;
  return transactions + rules;
}

/** Suppression d'un tag, après rappel de ses usages. */
export function DeleteTagButton({ tag }: { tag: TagSummary }) {
  const action = useNotifyingAction(deleteTag);

  return (
    <ConfirmAction
      action={action}
      fields={{ tagId: tag.id }}
      triggerLabel={`Supprimer le tag ${tag.name}`}
      triggerIcon={<Trash2 />}
      triggerVariant="ghost"
      warning={describeTagRemoval(tag)}
      confirmLabel="Supprimer le tag"
      confirmVariant="destructive"
    />
  );
}
