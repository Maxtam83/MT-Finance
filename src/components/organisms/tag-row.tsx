"use client";

import { Pencil } from "lucide-react";
import { Button } from "@/components/atoms/button";
import { ColorDot } from "@/components/atoms/color-dot";
import { ActionDialog } from "@/components/molecules/action-dialog";
import { DeleteTagButton, tagRemoval } from "@/components/molecules/delete-tag-button";
import { GestureRow } from "@/components/molecules/gesture-row";
import { TagForm } from "@/components/organisms/tag-form";
import { quote } from "@/lib/format";
import { describeTagUsage } from "@/lib/tags/labels";
import type { TagSummary } from "@/lib/tags/queries";

/** Un tag de la liste, avec sa modification et sa suppression. */
export function TagRow({ tag }: { tag: TagSummary }) {
  /** Formulaire de modification, pour la fenêtre comme pour l'écran tactile. */
  function renderForm(close: () => void) {
    return <TagForm tag={tag} onClose={close} />;
  }

  return (
    <GestureRow
      label={`le tag ${tag.name}`}
      subject={quote(tag.name)}
      editTitle="Modifier le tag"
      editContent={renderForm}
      removal={tagRemoval(tag)}
      className="grid grid-cols-[1fr] items-center gap-x-3 px-4 py-3 md:grid-cols-[1fr_auto]"
    >
      {/* La pastille a sa colonne : la seconde ligne s'aligne sous le nom. */}
      <div className="grid min-w-0 grid-cols-[auto_1fr] items-start gap-x-2.5 gap-y-1">
        <span className="flex h-6 items-center">
          <ColorDot color={tag.color} />
        </span>
        <p className="text-base font-semibold wrap-anywhere">{tag.name}</p>
        <p className="col-start-2 text-sm text-muted-foreground">{describeTagUsage(tag)}</p>
      </div>
      {/* Boutons réservés à l'ordinateur : sur mobile, les gestes les remplacent. */}
      <div className="hidden md:-mr-2 md:flex md:items-center">
        <ActionDialog
          title="Modifier le tag"
          description={quote(tag.name)}
          trigger={
            <Button variant="ghost" size="icon-lg" aria-label={`Modifier le tag ${tag.name}`}>
              <Pencil />
            </Button>
          }
        >
          {renderForm}
        </ActionDialog>
        <DeleteTagButton tag={tag} />
      </div>
    </GestureRow>
  );
}
