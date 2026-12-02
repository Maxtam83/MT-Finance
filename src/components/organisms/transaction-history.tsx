"use client";

import { ListChecks, Search, SlidersHorizontal } from "lucide-react";
import type { FormEvent } from "react";
import { Button } from "@/components/atoms/button";
import { Input } from "@/components/atoms/input";
import { ActionDialog } from "@/components/molecules/action-dialog";
import { EmptyState } from "@/components/molecules/empty-state";
import { HistoryFiltersForm } from "@/components/organisms/history-filters-form";
import { TransactionRow } from "@/components/organisms/transaction-row";
import { TransactionSelectionBar } from "@/components/organisms/transaction-selection-bar";
import { countFilters, useHistorySearch } from "@/hooks/use-history-search";
import { useRowSelection } from "@/hooks/use-row-selection";
import {
  HISTORY_MAX_ROWS,
  HISTORY_STATUS_LABELS,
  TRANSACTION_LABEL_MAX_LENGTH,
} from "@/lib/transactions/constants";
import type { HistoryStatus } from "@/lib/transactions/constants";
import type { HistoryPage, TagOption } from "@/lib/transactions/queries";

interface TransactionHistoryProps {
  accountId: string;
  /** Historique sans filtre, rendu par le serveur. */
  initial: HistoryPage;
  tagChoices: readonly TagOption[];
  usedTags: readonly TagOption[];
  today: string;
  isWritable: boolean;
}

/** Historique d'un compte : recherche, filtres et lignes. */
export function TransactionHistory({
  accountId,
  initial,
  tagChoices,
  usedTags,
  today,
  isWritable,
}: TransactionHistoryProps) {
  const { criteria, apply, showMore, page, isFiltered, isLoading, hasFailed } = useHistorySearch(
    accountId,
    initial,
  );
  const filterCount = countFilters(criteria);
  const selection = useRowSelection(page.rows.map((transaction) => transaction.id));
  // Les opérations masquées se restaurent une à une ; un compte archivé se consulte seulement.
  const canSelect = isWritable && criteria.status !== "hidden" && page.rows.length > 0;

  /** Lance la recherche saisie. */
  function onSearch(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    apply({ search: String(new FormData(event.currentTarget).get("search")) });
  }

  return (
    <section
      aria-label="Historique des opérations"
      // De la place sous la dernière ligne : la barre d'actions la recouvrirait.
      className={`flex flex-col gap-4 ${selection.isActive ? "pb-32" : ""}`}
    >
      <div className="flex gap-2">
        {/* `post` : même sans script, le texte cherché ne passerait pas dans l'adresse. */}
        <form role="search" method="post" onSubmit={onSearch} className="flex min-w-0 flex-1 gap-2">
          <Input
            type="search"
            name="search"
            aria-label="Rechercher dans les libellés"
            // Court pour tenir à 320 px ; le nom accessible reste complet.
            placeholder="Rechercher"
            maxLength={TRANSACTION_LABEL_MAX_LENGTH}
            autoComplete="off"
            enterKeyHint="search"
          />
          <Button type="submit" variant="outline" size="icon-lg" className="size-11" aria-label="Rechercher">
            <Search />
          </Button>
        </form>
        <ActionDialog
          title="Filtrer l'historique"
          description="Les filtres se combinent avec la recherche."
          trigger={
            <Button
              variant="outline"
              size="lg"
              className="px-4"
              aria-label={filterCount > 0 ? `Filtres, ${filterCount} actifs` : "Filtres"}
            >
              <SlidersHorizontal aria-hidden />
              <span className="hidden sm:inline">Filtres</span>
              {filterCount > 0 ? <span aria-hidden>({filterCount})</span> : null}
            </Button>
          }
        >
          {(close) => (
            <HistoryFiltersForm
              criteria={criteria}
              tags={usedTags}
              onApply={apply}
              onClose={close}
            />
          )}
        </ActionDialog>
        {canSelect && !selection.isActive ? (
          <Button
            type="button"
            variant="outline"
            size="lg"
            className="px-4"
            aria-label="Sélectionner des opérations"
            onClick={selection.start}
          >
            <ListChecks aria-hidden />
            <span className="hidden sm:inline">Sélectionner</span>
          </Button>
        ) : null}
      </div>
      <p role="status" className="text-sm text-muted-foreground empty:hidden">
        {isLoading ? "Recherche en cours…" : null}
        {hasFailed ? "La recherche a échoué. Réessayez." : null}
      </p>
      {criteria.status === "all" ? null : (
        <p className="text-sm font-medium text-brand">
          {HISTORY_STATUS_LABELS[criteria.status as HistoryStatus]}
        </p>
      )}
      {page.rows.length > 0 ? (
        <>
          {selection.isActive ? (
            <p className="text-sm text-muted-foreground">
              Cochez les opérations à traiter ensemble : tag, libellé ou suppression.
            </p>
          ) : isWritable && criteria.status !== "hidden" ? (
            <p className="text-sm text-muted-foreground md:hidden">
              Touchez une opération pour la modifier, glissez vers la gauche pour la supprimer.
            </p>
          ) : null}
          <ul
            aria-busy={isLoading}
            className="glass divide-y divide-glass-border overflow-hidden rounded-3xl"
          >
            {page.rows.map((transaction) => (
              <TransactionRow
                key={transaction.id}
                transaction={transaction}
                tags={tagChoices}
                today={today}
                isWritable={isWritable}
                selection={
                  selection.isActive
                    ? {
                        isSelected: selection.isSelected(transaction.id),
                        onToggle: () => selection.toggle(transaction.id),
                      }
                    : undefined
                }
              />
            ))}
          </ul>
        </>
      ) : (
        <EmptyState
          message={
            isFiltered
              ? "Aucune opération ne correspond."
              : "Aucune opération sur ce compte pour le moment."
          }
        />
      )}
      {page.hasMore && page.rows.length < HISTORY_MAX_ROWS ? (
        <div className="flex justify-center">
          <Button variant="outline" size="lg" onClick={showMore} disabled={isLoading}>
            Afficher plus
          </Button>
        </div>
      ) : null}
      {selection.isActive ? (
        <TransactionSelectionBar
          accountId={accountId}
          transactionIds={selection.selectedIds}
          shownCount={page.rows.length}
          tags={tagChoices}
          onSelectAll={selection.selectAll}
          onClear={selection.clear}
          onFinish={selection.finish}
        />
      ) : null}
    </section>
  );
}
