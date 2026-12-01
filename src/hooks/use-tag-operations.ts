"use client";

import { useEffect, useState } from "react";
import { listTagOperations } from "@/actions/dashboard";
import type { OperationPage, OperationQuery } from "@/lib/dashboard/types";
import { HISTORY_PAGE_SIZE } from "@/lib/transactions/constants";

/** Réponse reçue, avec la demande à laquelle elle répond ; `null` si elle a échoué. */
interface Answer {
  key: string;
  page: OperationPage | null;
}

/** Opérations d'une part de camembert, chargées à l'ouverture de son détail. */
export function useTagOperations(query: Omit<OperationQuery, "limit">) {
  const [limit, setLimit] = useState(HISTORY_PAGE_SIZE);
  const [answer, setAnswer] = useState<Answer | null>(null);
  const key = JSON.stringify({ ...query, limit } satisfies OperationQuery);

  useEffect(() => {
    let isOutdated = false;
    /** Retient la réponse, sauf si une autre demande l'a remplacée. */
    const keep = (page: OperationPage | null) => {
      if (!isOutdated) setAnswer({ key, page });
    };
    listTagOperations(JSON.parse(key) as OperationQuery).then(keep, () => keep(null));
    return () => {
      isOutdated = true;
    };
  }, [key]);

  const isCurrent = answer?.key === key;

  return {
    // En attendant la suite, les lignes déjà reçues restent affichées.
    page: answer?.page ?? null,
    isLoading: !isCurrent,
    hasFailed: isCurrent && answer.page === null,
    showMore: () => setLimit((current) => current + HISTORY_PAGE_SIZE),
  };
}
