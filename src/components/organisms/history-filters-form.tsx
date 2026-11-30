"use client";

import type { FormEvent } from "react";
import { Button } from "@/components/atoms/button";
import { FormField } from "@/components/molecules/form-field";
import { SelectField } from "@/components/molecules/select-field";
import { NO_CRITERIA } from "@/hooks/use-history-search";
import type { HistoryCriteria } from "@/hooks/use-history-search";
import { HISTORY_STATUS_LABELS, HISTORY_STATUSES } from "@/lib/transactions/constants";
import type { TagOption } from "@/lib/transactions/queries";

interface HistoryFiltersFormProps {
  criteria: HistoryCriteria;
  tags: readonly TagOption[];
  onApply: (change: Partial<HistoryCriteria>) => void;
  onClose: () => void;
}

/** Plage de dates, tag et statut. Rien n'est envoyé avant « Appliquer ». */
export function HistoryFiltersForm({ criteria, tags, onApply, onClose }: HistoryFiltersFormProps) {
  /** Applique les choix du formulaire, sans l'envoyer au navigateur. */
  function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const fields = new FormData(event.currentTarget);
    onApply({
      from: String(fields.get("from")),
      to: String(fields.get("to")),
      tagId: String(fields.get("tagId")),
      status: String(fields.get("status")),
    });
    onClose();
  }

  /** Retire tous les filtres ; la recherche textuelle est conservée. */
  function reset() {
    const { from, to, tagId, status } = NO_CRITERIA;
    onApply({ from, to, tagId, status });
    onClose();
  }

  return (
    <form onSubmit={onSubmit} className="flex w-full flex-col gap-4">
      <FormField
        id="filter-from"
        name="from"
        type="date"
        label="Du"
        defaultValue={criteria.from}
      />
      <FormField id="filter-to" name="to" type="date" label="Au" defaultValue={criteria.to} />
      <SelectField
        id="filter-tag"
        name="tagId"
        label="Tag"
        options={[
          { value: "", label: "Tous les tags" },
          ...tags.map((tag) => ({ value: tag.id, label: tag.name })),
        ]}
        defaultValue={criteria.tagId}
      />
      <SelectField
        id="filter-status"
        name="status"
        label="Statut"
        options={HISTORY_STATUSES.map((value) => ({ value, label: HISTORY_STATUS_LABELS[value] }))}
        defaultValue={criteria.status}
      />
      <div className="flex flex-wrap gap-2">
        <Button type="submit" size="lg">
          Appliquer
        </Button>
        <Button type="button" size="lg" variant="ghost" onClick={reset}>
          Tout effacer
        </Button>
      </div>
    </form>
  );
}
