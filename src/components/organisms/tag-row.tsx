"use client";

import { Pencil } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/atoms/button";
import { DeleteTagButton } from "@/components/molecules/delete-tag-button";
import { TagChip } from "@/components/molecules/tag-chip";
import { TagForm } from "@/components/organisms/tag-form";
import { countLabel } from "@/lib/format";
import { getTagNatureName } from "@/lib/tags/labels";
import type { TagSummary } from "@/lib/tags/queries";

/** Un tag de la liste, modifiable sur place. */
export function TagRow({ tag }: { tag: TagSummary }) {
  const [isEditing, setIsEditing] = useState(false);

  if (isEditing) {
    return (
      <li className="p-4">
        <TagForm tag={tag} onClose={() => setIsEditing(false)} />
      </li>
    );
  }

  return (
    <li className="flex flex-wrap items-center gap-2 px-4 py-3">
      <div className="min-w-40 flex-1">
        <TagChip name={tag.name} color={tag.color} />
        <p className="mt-1 text-xs text-muted-foreground">
          {getTagNatureName(tag.nature)} · {countLabel(tag.transactionCount, "transaction")} ·{" "}
          {countLabel(tag.ruleCount, "règle")}
        </p>
      </div>
      <div className="ml-auto flex max-w-full flex-wrap items-center justify-end has-[form]:w-full">
        <Button
          variant="ghost"
          size="icon-lg"
          aria-label={`Modifier le tag ${tag.name}`}
          onClick={() => setIsEditing(true)}
        >
          <Pencil />
        </Button>
        <DeleteTagButton tag={tag} />
      </div>
    </li>
  );
}
