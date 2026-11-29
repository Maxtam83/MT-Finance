"use client";

import { useEffect, useState } from "react";
import { searchHistory } from "@/actions/transactions";
import { HISTORY_PAGE_SIZE } from "@/lib/transactions/constants";
import type { HistoryPage } from "@/lib/transactions/queries";
import type { HistoryQuery } from "@/lib/validations/transaction";

export type HistoryCriteria = Omit<HistoryQuery, "accountId" | "limit">;

export const NO_CRITERIA: HistoryCriteria = {
  from: "",
  to: "",
  tagId: "",
  status: "all",
  search: "",
};

/** Nombre de réglages actifs dans la fenêtre des filtres, recherche exclue. */
export function countFilters({ from, to, tagId, status }: HistoryCriteria): number {
  return [from, to, tagId, status === "all" ? "" : status].filter(Boolean).length;
}

/** Réponse reçue, avec la demande à laquelle elle répond. */
interface Answer {
  key: string;
  page: HistoryPage | null;
}

/**
 * Filtres de l'historique. Ils restent dans la page, jamais dans l'adresse : le
 * texte cherché ne doit pas finir dans des journaux. Sans filtre, la page rendue
 * par le serveur est affichée ; sinon le serveur est interrogé, puis de nouveau
 * dès que cette page change, après une modification par exemple.
 */
export function useHistorySearch(accountId: string, initial: HistoryPage) {
  const [criteria, setCriteria] = useState(NO_CRITERIA);
  const [limit, setLimit] = useState(HISTORY_PAGE_SIZE);
  const [answer, setAnswer] = useState<Answer | null>(null);
  const [failedKey, setFailedKey] = useState<string | null>(null);

  const isDefault =
    limit === HISTORY_PAGE_SIZE &&
    countFilters(criteria) === 0 &&
    criteria.search.trim() === "";
  const key = JSON.stringify({ ...criteria, accountId, limit } satisfies HistoryQuery);

  useEffect(() => {
    if (isDefault) return;
    let isOutdated = false;
    searchHistory(JSON.parse(key) as HistoryQuery).then(
      (page) => {
        if (isOutdated) return;
        setAnswer({ key, page });
        setFailedKey(page ? null : key);
      },
      () => {
        if (!isOutdated) setFailedKey(key);
      },
    );
    return () => {
      isOutdated = true;
    };
  }, [key, isDefault, initial]);

  const isCurrent = answer?.key === key;
  const hasFailed = !isDefault && failedKey === key;

  return {
    criteria,
    /** Applique de nouveaux critères et revient à la première page. */
    apply(change: Partial<HistoryCriteria>) {
      setCriteria((current) => ({ ...current, ...change }));
      setLimit(HISTORY_PAGE_SIZE);
    },
    showMore: () => setLimit((current) => current + HISTORY_PAGE_SIZE),
    // En attendant la réponse, les lignes précédentes restent affichées.
    page: isDefault ? initial : (answer?.page ?? initial),
    isFiltered: countFilters(criteria) > 0 || criteria.search.trim() !== "",
    isLoading: !isDefault && !isCurrent && !hasFailed,
    hasFailed,
  };
}
