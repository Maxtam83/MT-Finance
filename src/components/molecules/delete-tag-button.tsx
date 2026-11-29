"use client";

import { Trash2 } from "lucide-react";
import { deleteTag } from "@/actions/tags";
import { ConfirmAction } from "@/components/molecules/confirm-action";
import { quote } from "@/lib/format";
import type { TagSummary } from "@/lib/tags/queries";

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
  return (
    <ConfirmAction
      action={deleteTag}
      fields={{ tagId: tag.id }}
      triggerLabel={`Supprimer le tag ${tag.name}`}
      triggerIcon={<Trash2 />}
      triggerVariant="ghost"
      title="Supprimer le tag"
      subject={quote(tag.name)}
      warning={describeTagRemoval(tag)}
      confirmLabel="Supprimer le tag"
      confirmVariant="destructive"
    />
  );
}
