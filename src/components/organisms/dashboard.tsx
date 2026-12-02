"use client";

import { ChevronDown } from "lucide-react";
import Link from "next/link";
import { useId, useState } from "react";
import { Button, buttonVariants } from "@/components/atoms/button";
import { TagFilterNotice } from "@/components/molecules/tag-filter-notice";
import { BalanceChartCard } from "@/components/organisms/balance-chart-card";
import { CashFlowCard } from "@/components/organisms/cash-flow-card";
import { DashboardFilterBar } from "@/components/organisms/dashboard-filter-bar";
import { DashboardKpis } from "@/components/organisms/dashboard-kpis";
import { TagBreakdownCard } from "@/components/organisms/tag-breakdown-card";
import { useDashboardFilters } from "@/hooks/use-dashboard-filters";
import {
  breakdownByTag,
  buildAccountCurves,
  buildBalanceSeries,
  buildFlowBuckets,
  computeTotals,
  currentBalance,
  selectFlows,
} from "@/lib/dashboard/metrics";
import {
  describeComparison,
  describeLength,
  monthToDate,
  previousPeriod,
} from "@/lib/dashboard/period";
import type { Period } from "@/lib/dashboard/period";
import { accountColor } from "@/lib/dashboard/account-colors";
import type { DashboardData } from "@/lib/dashboard/types";
import { cn } from "@/lib/utils";

/** Invite à créer un compte que le tableau de bord sait afficher. */
function NoAccount() {
  return (
    <div className="glass flex flex-col items-center gap-4 rounded-3xl px-6 py-12 text-center">
      <p className="text-sm text-muted-foreground">
        Créez un compte courant, professionnel ou d&apos;épargne pour voir votre tableau de bord.
      </p>
      <Link href="/comptes" className={buttonVariants({ variant: "outline", size: "lg" })}>
        Gérer mes comptes
      </Link>
    </div>
  );
}

/**
 * Tableau de bord des flux. Le navigateur recalcule tout à partir des mouvements
 * reçus : un filtre agit sans attendre le serveur.
 */
export function Dashboard({ data, today }: { data: DashboardData; today: string }) {
  const filters = useDashboardFilters(data, today);
  const [hasMoreShown, setMoreShown] = useState(false);
  const moreId = useId();

  if (data.accounts.length === 0) return <NoAccount />;

  const { period, preset, selectedAccounts, excludedTagKeys } = filters;
  const accountIds = selectedAccounts.map((account) => account.id);
  const flowFilter = { accountIds: new Set(accountIds), excludedTagKeys };
  /** Flux d'une période, selon les comptes et les tags cochés. */
  const flowsIn = (range: Period) => selectFlows(data.movements, flowFilter, range);
  const flows = flowsIn(period);
  const totals = computeTotals(flows, data.tags);
  const length = describeLength(preset, period);
  const breakdownProps = { period, length, accountIds };
  // Une courbe par compte n'a de sens qu'à partir de deux comptes cochés ; les couleurs
  // suivent l'ordre de tous les comptes pour ne pas changer quand on en décoche un.
  const curves =
    selectedAccounts.length > 1
      ? buildAccountCurves(selectedAccounts, data.movements, period).map(({ accountId, points }) => {
          const index = data.accounts.findIndex((candidate) => candidate.id === accountId);
          return {
            key: accountId,
            label: data.accounts[index]!.name,
            color: accountColor(index),
            points,
          };
        })
      : [];

  return (
    <div className="flex flex-col gap-4">
      <DashboardFilterBar filters={filters} today={today} />
      {filters.isTagFiltered ? (
        <TagFilterNotice onReset={() => filters.tagFilter.setAll(true)} />
      ) : null}
      {selectedAccounts.length === 0 ? (
        <div className="glass flex flex-col items-center gap-4 rounded-3xl px-6 py-12 text-center">
          <p className="text-sm text-muted-foreground">Aucun compte coché pour ce choix.</p>
          <Button type="button" variant="outline" size="lg" onClick={() => filters.chooseScope("all")}>
            Cocher tous les comptes
          </Button>
        </div>
      ) : (
        <>
          <DashboardKpis
            balance={currentBalance(selectedAccounts, data.movements, today)}
            accountCount={selectedAccounts.length}
            totals={totals}
            previousExpense={computeTotals(flowsIn(previousPeriod(period)), data.tags).expense}
            monthTotals={computeTotals(flowsIn(monthToDate(today)), data.tags)}
            today={today}
            comparison={describeComparison(preset, period)}
          />
          {/*
            L'ordre de lecture du mobile ; sur ordinateur, les barres suivent la
            courbe. Les camemberts ne sont côte à côte qu'à partir de 1 024 px :
            en dessous, le menu latéral ne leur laisse pas assez de place.
          */}
          <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-2">
            <BalanceChartCard
              series={buildBalanceSeries(selectedAccounts, data.movements, period)}
              length={length}
              curves={curves}
              isSplit={filters.splitByAccount}
              onSplitChange={filters.setSplitByAccount}
              className="md:order-1 lg:col-span-2"
            />
            <TagBreakdownCard
              {...breakdownProps}
              direction="expense"
              slices={breakdownByTag(flows, "EXPENSE", data.tags)}
              total={totals.expense}
              className="md:order-3"
            />
            <Button
              type="button"
              variant="outline"
              size="lg"
              aria-expanded={hasMoreShown}
              aria-controls={moreId}
              onClick={() => setMoreShown((current) => !current)}
              className="md:hidden"
            >
              {hasMoreShown ? "Voir moins de détails" : "Voir plus de détails"}
              <ChevronDown aria-hidden className={cn(hasMoreShown && "rotate-180")} />
            </Button>
            {/* À partir de 768 px, l'accordéon s'efface : son contenu rejoint la grille. */}
            <div
              id={moreId}
              className={cn(hasMoreShown ? "flex flex-col gap-4" : "hidden", "md:contents")}
            >
              <TagBreakdownCard
                {...breakdownProps}
                direction="income"
                slices={breakdownByTag(flows, "INCOME", data.tags)}
                total={totals.income}
                className="md:order-4"
              />
              <CashFlowCard {...buildFlowBuckets(flows, period)} className="md:order-2 lg:col-span-2" />
            </div>
          </div>
        </>
      )}
    </div>
  );
}
