"use client";

import { SlidersHorizontal } from "lucide-react";
import { Button } from "@/components/atoms/button";
import { SegmentButton, SegmentGroup } from "@/components/atoms/segment";
import { ActionDialog } from "@/components/molecules/action-dialog";
import { FilterChecklist } from "@/components/molecules/filter-checklist";
import { FilterMenu } from "@/components/molecules/filter-menu";
import { ResponsiveLabel } from "@/components/molecules/responsive-label";
import { CustomPeriodForm } from "@/components/organisms/custom-period-form";
import type { DashboardFilters } from "@/hooks/use-dashboard-filters";
import { PERIOD_PRESETS, PRESET_LABELS } from "@/lib/dashboard/period";
import { SCOPE_CHOICE_LABELS, SCOPE_CHOICES } from "@/lib/dashboard/selection";
import { formatDay } from "@/lib/format";

/** Réglages communs à tous les indicateurs et graphiques. */
export function DashboardFilterBar({
  filters,
  today,
}: {
  filters: DashboardFilters;
  today: string;
}) {
  const { preset, period, accountFilter, tagFilter } = filters;

  return (
    <section aria-label="Filtres du tableau de bord" className="flex flex-col gap-2">
      <div className="flex flex-col gap-2 md:flex-row md:flex-wrap md:items-center">
        <SegmentGroup label="Période">
          {PERIOD_PRESETS.filter((choice) => choice !== "custom").map((choice) => (
            <SegmentButton
              key={choice}
              isActive={preset === choice}
              onClick={() => filters.choosePreset(choice)}
            >
              <ResponsiveLabel {...PRESET_LABELS[choice]} />
            </SegmentButton>
          ))}
          <ActionDialog
            title="Choisir la période"
            description="Les deux jours choisis sont compris."
            trigger={
              <SegmentButton isActive={preset === "custom"}>
                <ResponsiveLabel {...PRESET_LABELS.custom} />
              </SegmentButton>
            }
          >
            {(close) => (
              <CustomPeriodForm
                initial={period}
                today={today}
                onApply={filters.applyCustom}
                onClose={close}
              />
            )}
          </ActionDialog>
        </SegmentGroup>
        {filters.hasProAccount ? (
          <SegmentGroup label="Périmètre des comptes">
            {SCOPE_CHOICES.map((choice) => (
              <SegmentButton
                key={choice}
                isActive={filters.scope === choice}
                onClick={() => filters.chooseScope(choice)}
              >
                <ResponsiveLabel {...SCOPE_CHOICE_LABELS[choice]} />
              </SegmentButton>
            ))}
          </SegmentGroup>
        ) : null}
        {/* Sur ordinateur, des menus : le tableau de bord reste visible pendant le choix. */}
        <div className="hidden gap-2 md:flex">
          <FilterMenu title="Comptes" filter={accountFilter} />
          <FilterMenu title="Tags" filter={tagFilter} />
        </div>
        <div className="md:hidden">
          <ActionDialog
            title="Comptes et tags"
            description="Le tableau de bord suit chaque case cochée."
            trigger={
              <Button variant="outline" size="lg" className="w-full">
                <SlidersHorizontal aria-hidden />
                Comptes {accountFilter.checkedKeys.size}/{accountFilter.options.length} · Tags{" "}
                {tagFilter.checkedKeys.size}/{tagFilter.options.length}
              </Button>
            }
          >
            {(close) => (
              <div className="flex flex-col gap-6">
                <FilterChecklist title="Comptes" filter={accountFilter} />
                <FilterChecklist title="Tags" filter={tagFilter} />
                <Button type="button" size="lg" onClick={close}>
                  Voir le tableau de bord
                </Button>
              </div>
            )}
          </ActionDialog>
        </div>
      </div>
      <p className="text-sm text-muted-foreground">
        Du {formatDay(period.from)} au {formatDay(period.to)}
      </p>
    </section>
  );
}
