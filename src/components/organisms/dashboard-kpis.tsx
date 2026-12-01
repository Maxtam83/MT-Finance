import { EvolutionNote } from "@/components/molecules/evolution-note";
import { KpiCard } from "@/components/molecules/kpi-card";
import { percentChange, percentOf } from "@/lib/dashboard/metrics";
import type { CurrentBalance, Totals } from "@/lib/dashboard/metrics";
import { countLabel, formatMonthName, formatPercent } from "@/lib/format";
import { formatCents, formatSignedCents } from "@/lib/money";

interface DashboardKpisProps {
  balance: CurrentBalance;
  accountCount: number;
  /** Flux de la période affichée. */
  totals: Totals;
  /** Dépenses de la période précédente, de même durée. */
  previousExpense: number;
  /** Flux du mois en cours, pour la vue mobile. */
  monthTotals: Totals;
  today: string;
  comparison: string;
}

/** Part de plaisir en pourcentage, ou un tiret sans aucune dépense. */
function describePleasure({ pleasureExpense, expense }: Totals): string {
  const share = percentOf(pleasureExpense, expense);
  return share === null ? "—" : formatPercent(share);
}

/** Montant de la part de plaisir rapporté aux dépenses. */
function describePleasureAmounts({ pleasureExpense, expense }: Totals): string {
  return `${formatCents(pleasureExpense)} sur ${formatCents(expense)}`;
}

/** Précise les opérations à venir, déjà comptées dans le solde. */
function UpcomingNote({ upcoming }: { upcoming: number }) {
  if (upcoming === 0) return null;
  return <p>Dont {formatSignedCents(upcoming)} datés après aujourd&apos;hui</p>;
}

/** Les quatre chiffres clés sur ordinateur ; une version condensée sur mobile. */
export function DashboardKpis({
  balance,
  accountCount,
  totals,
  previousExpense,
  monthTotals,
  today,
  comparison,
}: DashboardKpisProps) {
  const share = percentOf(totals.pleasureExpense, totals.expense) ?? 0;

  return (
    <>
      {/* Quatre de front à partir de 1 280 px : en dessous, les montants se coupent. */}
      <div className="hidden gap-4 md:grid md:grid-cols-2 xl:grid-cols-4">
        <KpiCard label="Solde actuel cumulé" value={formatCents(balance.total)}>
          <p>{countLabel(accountCount, "compte")}, à ce jour</p>
          <UpcomingNote upcoming={balance.upcoming} />
        </KpiCard>
        <KpiCard label="Total dépensé" value={formatCents(totals.expense)}>
          <EvolutionNote
            change={percentChange(totals.expense, previousExpense)}
            comparison={comparison}
          />
        </KpiCard>
        <KpiCard label="Total reçu" value={formatCents(totals.income)}>
          <p>Hors virements internes</p>
        </KpiCard>
        <KpiCard label="Part de plaisir" value={describePleasure(totals)}>
          <p>{describePleasureAmounts(totals)}</p>
        </KpiCard>
      </div>
      <div className="grid grid-cols-2 gap-3 md:hidden">
        <KpiCard label="Solde global" value={formatCents(balance.total)}>
          <p>{countLabel(accountCount, "compte")}</p>
          <UpcomingNote upcoming={balance.upcoming} />
        </KpiCard>
        <KpiCard
          label={`Reste · ${formatMonthName(today)}`}
          value={formatSignedCents(monthTotals.income - monthTotals.expense)}
        >
          <p>Reçu {formatCents(monthTotals.income)}</p>
          <p>Dépensé {formatCents(monthTotals.expense)}</p>
        </KpiCard>
        <KpiCard
          label="Part de plaisir dans les dépenses"
          value={describePleasure(totals)}
          className="col-span-2"
        >
          {/* Jauge décorative : le pourcentage est écrit au-dessus. */}
          <div aria-hidden className="my-1.5 h-2 overflow-hidden rounded-full bg-brand/15">
            <div className="h-full rounded-full bg-chart-balance" style={{ width: `${share}%` }} />
          </div>
          <p>{describePleasureAmounts(totals)}</p>
        </KpiCard>
      </div>
    </>
  );
}
