"use client";

import { Tag } from "lucide-react";
import { CreatePanel } from "@/components/molecules/create-panel";
import { EmptyState } from "@/components/molecules/empty-state";
import { TagForm } from "@/components/organisms/tag-form";
import { TagRow } from "@/components/organisms/tag-row";
import type { TagSummary } from "@/lib/tags/queries";

/** Onglet des tags : création et liste. */
export function TagsPanel({ tags }: { tags: readonly TagSummary[] }) {
  return (
    <section aria-label="Tags" className="flex flex-col gap-4">
      <div>
        <CreatePanel
          buttonLabel="Nouveau tag"
          title="Nouveau tag"
          description="Il n'est visible que par vous."
          icon={<Tag />}
        >
          {(close) => <TagForm onClose={close} />}
        </CreatePanel>
      </div>
      {tags.length > 0 ? (
        <ul className="glass divide-y divide-glass-border overflow-hidden rounded-3xl">
          {tags.map((tag) => (
            <TagRow key={tag.id} tag={tag} />
          ))}
        </ul>
      ) : (
        <EmptyState message="Aucun tag pour le moment. Créez-en un pour catégoriser vos opérations." />
      )}
    </section>
  );
}
