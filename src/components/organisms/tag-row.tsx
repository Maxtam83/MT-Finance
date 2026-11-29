"use client";

import { Pencil } from "lucide-react";
import { Button } from "@/components/atoms/button";
import { ActionDialog } from "@/components/molecules/action-dialog";
import { DeleteTagButton } from "@/components/molecules/delete-tag-button";
import { TagChip } from "@/components/molecules/tag-chip";
import { TagForm } from "@/components/organisms/tag-form";
import { countLabel, quote } from "@/lib/format";
import { getTagNatureName } from "@/lib/tags/labels";
import type { TagSummary } from "@/lib/tags/queries";

/** Un tag de la liste, avec sa modification et sa suppression. */
export function TagRow({ tag }: { tag: TagSummary }) {
  return (
    <li className="flex flex-wrap items-center gap-2 px-4 py-3">
      <div className="min-w-40 flex-1">
        <TagChip name={tag.name} color={tag.color} />
        <p className="mt-1 text-xs text-muted-foreground">
          {getTagNatureName(tag.nature)} · {countLabel(tag.transactionCount, "transaction")} ·{" "}
          {countLabel(tag.ruleCount, "règle")}
        </p>
      </div>
      <div className="ml-auto flex items-center">
        <ActionDialog
          title="Modifier le tag"
          description={quote(tag.name)}
          trigger={
            <Button variant="ghost" size="icon-lg" aria-label={`Modifier le tag ${tag.name}`}>
              <Pencil />
            </Button>
          }
        >
          {(close) => <TagForm tag={tag} onClose={close} />}
        </ActionDialog>
        <DeleteTagButton tag={tag} />
      </div>
    </li>
  );
}
