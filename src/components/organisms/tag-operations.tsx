"use client";

import Link from "next/link";
import { Button } from "@/components/atoms/button";
import { useTagOperations } from "@/hooks/use-tag-operations";
import type { OperationQuery } from "@/lib/dashboard/types";
import { formatDay } from "@/lib/format";
import { formatSignedCents } from "@/lib/money";
import { HISTORY_MAX_ROWS } from "@/lib/transactions/constants";
import { cn } from "@/lib/utils";

/** Opérations d'une part de camembert. Le nom du compte mène à son historique. */
export function TagOperations({
  query,
  onNavigate,
}: {
  query: Omit<OperationQuery, "limit">;
  /** Referme la fenêtre quand on la quitte pour un compte. */
  onNavigate: () => void;
}) {
  const { page, isLoading, hasFailed, showMore } = useTagOperations(query);

  if (hasFailed) {
    return (
      <p role="alert" className="text-sm text-destructive">
        Les opérations n&apos;ont pas pu être chargées. Fermez puis réessayez.
      </p>
    );
  }

  return (
    <div className="flex flex-col gap-3">
      <p role="status" className="text-sm text-muted-foreground empty:hidden">
        {isLoading ? "Chargement des opérations…" : null}
        {!isLoading && page?.rows.length === 0 ? "Aucune opération à afficher." : null}
      </p>
      {page === null ? null : (
        <ul aria-busy={isLoading} className="flex flex-col divide-y divide-glass-border">
          {page.rows.map((operation) => (
            <li key={operation.id} className="grid grid-cols-[1fr_auto] gap-x-3 gap-y-0.5 py-3">
              <p className="min-w-0 font-semibold wrap-anywhere">{operation.label}</p>
              <p
                className={cn(
                  "font-semibold whitespace-nowrap tabular-nums",
                  operation.amount > 0 && "text-success",
                )}
              >
                {formatSignedCents(operation.amount)}
              </p>
              <p className="col-span-2 text-sm wrap-anywhere text-muted-foreground">
                {formatDay(operation.day)} ·{" "}
                <Link
                  href={`/comptes/${operation.accountId}`}
                  onClick={onNavigate}
                  className="text-brand underline-offset-4 hover:underline"
                >
                  {operation.accountName}
                </Link>
              </p>
            </li>
          ))}
        </ul>
      )}
      {page?.hasMore && page.rows.length < HISTORY_MAX_ROWS ? (
        <Button type="button" variant="outline" size="lg" onClick={showMore} disabled={isLoading}>
          Afficher plus
        </Button>
      ) : null}
    </div>
  );
}
