"use client";

import { useState } from "react";
import { Dialog, DialogContent } from "@/components/atoms/dialog";
import { ChartCard } from "@/components/molecules/chart-card";
import { DonutChart } from "@/components/molecules/donut-chart";
import { SliceLegend } from "@/components/molecules/slice-legend";
import { TagOperations } from "@/components/organisms/tag-operations";
import { useHistoryDialog } from "@/hooks/use-history-dialog";
import type { TagSlice } from "@/lib/dashboard/metrics";
import type { Period } from "@/lib/dashboard/period";
import type { OperationDirection } from "@/lib/dashboard/types";
import { formatDay } from "@/lib/format";
import { formatCents } from "@/lib/money";

const TEXTS: Record<OperationDirection, { title: string; subject: string; empty: string }> = {
  expense: {
    title: "Dépenses par tag",
    subject: "Dépenses",
    empty: "Aucune dépense sur la période.",
  },
  income: {
    title: "Reçus par tag",
    subject: "Reçus",
    empty: "Aucune entrée d'argent sur la période.",
  },
};

interface TagBreakdownCardProps {
  direction: OperationDirection;
  slices: readonly TagSlice[];
  /** Total de l'indicateur correspondant, que les parts recomposent. */
  total: number;
  period: Period;
  /** Durée de la période, comme « 30 j ». */
  length: string;
  accountIds: readonly string[];
  className?: string;
}

/**
 * Camembert des dépenses ou des reçus par tag. Choisir une part liste ses
 * opérations, dans une fenêtre sur ordinateur et un écran sur mobile.
 */
export function TagBreakdownCard({
  direction,
  slices,
  total,
  period,
  length,
  accountIds,
  className,
}: TagBreakdownCardProps) {
  const screen = useHistoryDialog();
  const [selected, setSelected] = useState<TagSlice | null>(null);
  const texts = TEXTS[direction];

  /** Ouvre le détail d'une part. */
  function open(slice: TagSlice) {
    setSelected(slice);
    screen.setOpen(true);
  }

  return (
    <ChartCard
      title={texts.title}
      headline={{ value: formatCents(total), detail: `${texts.subject} sur ${length}` }}
      className={className}
    >
      {slices.length === 0 ? (
        <p className="py-8 text-center text-sm text-muted-foreground">{texts.empty}</p>
      ) : (
        <>
          <DonutChart slices={slices} onSelect={open} />
          <SliceLegend slices={slices} onSelect={open} />
        </>
      )}
      <Dialog open={screen.isOpen} onOpenChange={screen.setOpen}>
        {selected === null ? null : (
          <DialogContent
            title={`${texts.subject} · ${selected.name}`}
            description={`${formatCents(selected.amount)} du ${formatDay(period.from)} au ${formatDay(period.to)}, sur les comptes cochés.`}
          >
            <TagOperations
              query={{
                from: period.from,
                to: period.to,
                accountIds: [...accountIds],
                tagId: selected.tagId,
                direction,
              }}
              onNavigate={screen.close}
            />
          </DialogContent>
        )}
      </Dialog>
    </ChartCard>
  );
}
