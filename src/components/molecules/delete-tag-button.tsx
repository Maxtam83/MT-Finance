"use client";

import { Trash2 } from "lucide-react";
import { deleteTag } from "@/actions/tags";
import { ConfirmAction } from "@/components/molecules/confirm-action";
import type { RemovalSettings } from "@/components/molecules/confirm-action";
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

/** Confirmation de la suppression d'un tag, avec ses usages. */
export function tagRemoval(tag: TagSummary): RemovalSettings {
  return {
    action: deleteTag,
    fields: { tagId: tag.id },
    title: "Supprimer le tag",
    warning: describeTagRemoval(tag),
    confirmLabel: "Supprimer le tag",
    confirmVariant: "destructive",
  };
}

/** Suppression d'un tag depuis son icône, sur ordinateur. */
export function DeleteTagButton({ tag }: { tag: TagSummary }) {
  return (
    <ConfirmAction
      {...tagRemoval(tag)}
      triggerLabel={`Supprimer le tag ${tag.name}`}
      triggerIcon={<Trash2 />}
      triggerVariant="ghost"
      subject={quote(tag.name)}
    />
  );
}
