"use client";

import { Plus } from "lucide-react";
import { Button } from "@/components/atoms/button";
import { ActionDialog } from "@/components/molecules/action-dialog";
import { EmptyState } from "@/components/molecules/empty-state";
import { TagForm } from "@/components/organisms/tag-form";
import { TagRow } from "@/components/organisms/tag-row";
import type { TagSummary } from "@/lib/tags/queries";

/** Onglet des tags : création et liste. */
export function TagsPanel({ tags }: { tags: readonly TagSummary[] }) {
  return (
    <section aria-label="Tags" className="flex flex-col gap-4">
      <div>
        <ActionDialog
          title="Nouveau tag"
          description="Il n'est visible que par vous."
          trigger={
            <Button size="lg">
              <Plus aria-hidden />
              Nouveau tag
            </Button>
          }
        >
          {(close) => <TagForm onClose={close} />}
        </ActionDialog>
      </div>
      {tags.length > 0 ? (
        <>
          <p className="text-sm text-muted-foreground md:hidden">
            Touchez un tag pour le modifier, glissez vers la gauche pour le supprimer.
          </p>
          <ul className="glass divide-y divide-glass-border overflow-hidden rounded-3xl">
            {tags.map((tag) => (
              <TagRow key={tag.id} tag={tag} />
            ))}
          </ul>
        </>
      ) : (
        <EmptyState message="Aucun tag pour le moment. Créez-en un pour catégoriser vos opérations." />
      )}
    </section>
  );
}
