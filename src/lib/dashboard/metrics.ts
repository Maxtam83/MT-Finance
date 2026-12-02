import { addDays, countDays, dayToTime, listDays } from "@/lib/dashboard/period";
import type { Period } from "@/lib/dashboard/period";
import { tagKey, UNCATEGORIZED_KEY, UNCATEGORIZED_LABEL } from "@/lib/dashboard/selection";
import type { DashboardAccount, DashboardMovement, DashboardTag } from "@/lib/dashboard/types";

/*
 * Calculs du tableau de bord, en centimes entiers. Deux familles :
 * - les flux (indicateurs, camemberts, entrées et sorties) ignorent les virements
 *   internes et suivent les filtres de comptes et de tags ;
 * - les soldes suivent le seul filtre de comptes et comptent tous les mouvements :
 *   masquer un tag ne change pas ce qu'il y a sur le compte.
 */

export interface FlowFilter {
  accountIds: ReadonlySet<string>;
  excludedTagKeys: ReadonlySet<string>;
}

/** Entrées et sorties retenues sur une période, virements internes exclus. */
export function selectFlows(
  movements: readonly DashboardMovement[],
  { accountIds, excludedTagKeys }: FlowFilter,
  { from, to }: Period,
): DashboardMovement[] {
  return movements.filter(
    (movement) =>
      movement.kind !== "TRANSFER" &&
      movement.day >= from &&
      movement.day <= to &&
      accountIds.has(movement.accountId) &&
      !excludedTagKeys.has(tagKey(movement.tagId)),
  );
}

export interface Totals {
  /** Positif. */
  expense: number;
  income: number;
  /** Part des dépenses dont le tag est de nature « Plaisir ». */
  pleasureExpense: number;
}

/** Totaux de flux déjà filtrés par `selectFlows`. */
export function computeTotals(
  flows: readonly DashboardMovement[],
  tags: readonly DashboardTag[],
): Totals {
  const pleasureTags = new Set(tags.filter((tag) => tag.isPleasure).map((tag) => tag.id));
  const totals: Totals = { expense: 0, income: 0, pleasureExpense: 0 };
  for (const { kind, amount, tagId } of flows) {
    if (kind === "INCOME") totals.income += amount;
    else {
      totals.expense -= amount;
      if (tagId !== null && pleasureTags.has(tagId)) totals.pleasureExpense -= amount;
    }
  }
  return totals;
}

/** Évolution en pourcentage ; `null` sans rien à comparer. */
export function percentChange(current: number, previous: number): number | null {
  return previous === 0 ? null : ((current - previous) / previous) * 100;
}

/** Part d'un total en pourcentage ; `null` si le total est nul. */
export function percentOf(part: number, whole: number): number | null {
  return whole === 0 ? null : (part / whole) * 100;
}

/**
 * Pourcentages à une décimale dont la somme vaut exactement 100 : les dixièmes
 * restants vont aux parts les plus lésées par l'arrondi.
 */
export function roundShares(amounts: readonly number[]): number[] {
  const total = amounts.reduce((sum, amount) => sum + amount, 0);
  if (total === 0) return amounts.map(() => 0);
  const exact = amounts.map((amount) => (amount * 1000) / total);
  const tenths = exact.map(Math.floor);
  const missing = 1000 - tenths.reduce((sum, value) => sum + value, 0);
  exact
    .map((value, index) => ({ index, rest: value - tenths[index]! }))
    .sort((first, second) => second.rest - first.rest || first.index - second.index)
    .slice(0, missing)
    .forEach(({ index }) => {
      tenths[index]! += 1;
    });
  return tenths.map((value) => value / 10);
}

/** Une part de camembert : un tag, ou les opérations sans tag. */
export interface TagSlice {
  key: string;
  tagId: string | null;
  name: string;
  /** `null` pour « Non catégorisé », dessiné en gris. */
  color: string | null;
  /** Positif. */
  amount: number;
  /** À une décimale ; les parts totalisent 100. */
  percent: number;
}

/**
 * Répartition par tag des dépenses ou des entrées, de la plus grande part à la
 * plus petite ; « Non catégorisé » vient en dernier.
 */
export function breakdownByTag(
  flows: readonly DashboardMovement[],
  kind: "EXPENSE" | "INCOME",
  tags: readonly DashboardTag[],
): TagSlice[] {
  const byId = new Map(tags.map((tag) => [tag.id, tag]));
  const sums = new Map<string, number>();
  for (const flow of flows) {
    if (flow.kind !== kind) continue;
    const key = tagKey(flow.tagId);
    sums.set(key, (sums.get(key) ?? 0) + Math.abs(flow.amount));
  }

  const entries = [...sums]
    .map(([key, amount]) => {
      const tag = byId.get(key);
      return {
        key,
        tagId: key === UNCATEGORIZED_KEY ? null : key,
        name: tag?.name ?? UNCATEGORIZED_LABEL,
        color: tag?.color ?? null,
        amount,
      };
    })
    .sort(
      (first, second) =>
        Number(first.tagId === null) - Number(second.tagId === null) ||
        second.amount - first.amount ||
        first.name.localeCompare(second.name, "fr"),
    );
  const shares = roundShares(entries.map((entry) => entry.amount));

  return entries.map((entry, index) => ({ ...entry, percent: shares[index]! }));
}

/** Mouvements qui entrent dans le solde d'un compte : à partir de son jour de départ. */
function countedMovements(
  accounts: readonly DashboardAccount[],
  movements: readonly DashboardMovement[],
): DashboardMovement[] {
  const startDays = new Map(accounts.map((account) => [account.id, account.startDay]));
  return movements.filter((movement) => {
    const startDay = startDays.get(movement.accountId);
    return startDay !== undefined && movement.day >= startDay;
  });
}

/** Somme des montants. */
function sumAmounts(movements: readonly DashboardMovement[]): number {
  return movements.reduce((sum, movement) => sum + movement.amount, 0);
}

export interface CurrentBalance {
  /** Même calcul que le solde de la page « Comptes ». */
  total: number;
  /** Part du solde due à des opérations datées après aujourd'hui. */
  upcoming: number;
}

/** Solde cumulé à ce jour des comptes donnés. */
export function currentBalance(
  accounts: readonly DashboardAccount[],
  movements: readonly DashboardMovement[],
  today: string,
): CurrentBalance {
  const counted = countedMovements(accounts, movements);
  const initial = accounts.reduce((sum, account) => sum + account.initialBalance, 0);
  return {
    total: initial + sumAmounts(counted),
    upcoming: sumAmounts(counted.filter((movement) => movement.day > today)),
  };
}

export interface BalancePoint {
  day: string;
  /** Solde à la clôture du jour ; `null` tant qu'aucun compte n'a de solde connu. */
  balance: number | null;
}

export interface BalanceSeries {
  points: BalancePoint[];
  /**
   * Solde de départ : celui de la veille de la période, ou le solde initial des
   * premiers comptes si la courbe commence en cours de route. `null` sans solde.
   */
  reference: number | null;
  /**
   * Somme des mouvements de la période. Le solde initial d'un compte qui entre
   * dans la courbe n'en fait pas partie : ce n'est pas un gain.
   */
  change: number;
}

/**
 * Solde total jour par jour. Chaque compte part de son solde initial à son jour de
 * départ, et n'est pas compté avant : son solde d'alors n'est pas connu, et rien
 * n'est reconstitué à rebours.
 */
export function buildBalanceSeries(
  accounts: readonly DashboardAccount[],
  movements: readonly DashboardMovement[],
  period: Period,
): BalanceSeries {
  // Ce que chaque jour ajoute au total, soldes initiaux compris.
  const changes = new Map<string, number>();
  /** Ajoute un montant à ce que change un jour. */
  const addChange = (day: string, amount: number) => {
    changes.set(day, (changes.get(day) ?? 0) + amount);
  };
  const counted = countedMovements(accounts, movements);
  for (const account of accounts) addChange(account.startDay, account.initialBalance);
  for (const { day, amount } of counted) addChange(day, amount);

  // Solde d'ouverture : tout ce qui précède la période.
  let running = 0;
  for (const [day, amount] of changes) {
    if (day < period.from) running += amount;
  }
  const opening = running;
  const firstStart = accounts.reduce<string | null>(
    (first, { startDay }) => (first === null || startDay < first ? startDay : first),
    null,
  );
  const hasBalance = firstStart !== null && firstStart <= period.to;
  const startsBefore = hasBalance && firstStart < period.from;
  /** Comptes dont le solde initial forme le départ d'une courbe commencée en route. */
  const founders = startsBefore ? [] : accounts.filter(({ startDay }) => startDay === firstStart);

  return {
    points: listDays(period).map((day) => {
      running += changes.get(day) ?? 0;
      return { day, balance: firstStart !== null && day >= firstStart ? running : null };
    }),
    reference: !hasBalance
      ? null
      : startsBefore
        ? opening
        : founders.reduce((sum, { initialBalance }) => sum + initialBalance, 0),
    change: sumAmounts(
      counted.filter(({ day }) => day >= period.from && day <= period.to),
    ),
  };
}

/** Courbe de solde d'un seul compte, sur les mêmes jours que la courbe du total. */
export interface AccountCurve {
  accountId: string;
  points: BalancePoint[];
}

/**
 * Solde de chaque compte jour par jour. Un compte n'a pas de solde avant son jour
 * de départ : ses points restent alors vides plutôt que de montrer un zéro.
 */
export function buildAccountCurves(
  accounts: readonly DashboardAccount[],
  movements: readonly DashboardMovement[],
  period: Period,
): AccountCurve[] {
  return accounts.map((account) => ({
    accountId: account.id,
    points: buildBalanceSeries([account], movements, period).points,
  }));
}

export type Granularity = "day" | "week" | "month";

/** Pas des barres, choisi pour qu'elles restent lisibles. */
export function granularityFor(days: number): Granularity {
  if (days <= 45) return "day";
  return days <= 180 ? "week" : "month";
}

/** Barres d'un intervalle ; les montants sont positifs. */
export interface FlowBucket {
  /** Premier et dernier jour couverts, limités à la période. */
  from: string;
  to: string;
  income: number;
  expense: number;
}

/** Repère commun aux jours d'un même intervalle : jour, lundi de la semaine ou mois. */
function bucketKey(day: string, granularity: Granularity): string {
  if (granularity === "day") return day;
  if (granularity === "month") return day.slice(0, 7);
  // La semaine commence le lundi ; `getUTCDay` compte à partir du dimanche.
  return addDays(day, -((new Date(dayToTime(day)).getUTCDay() + 6) % 7));
}

/** Entrées et sorties par intervalle, intervalles vides compris. */
export function buildFlowBuckets(
  flows: readonly DashboardMovement[],
  period: Period,
): { granularity: Granularity; buckets: FlowBucket[] } {
  const granularity = granularityFor(countDays(period));
  const buckets: FlowBucket[] = [];
  const bucketOfDay = new Map<string, FlowBucket>();
  let currentKey: string | null = null;

  for (const day of listDays(period)) {
    const key = bucketKey(day, granularity);
    if (key !== currentKey) {
      currentKey = key;
      buckets.push({ from: day, to: day, income: 0, expense: 0 });
    }
    const bucket = buckets[buckets.length - 1]!;
    bucket.to = day;
    bucketOfDay.set(day, bucket);
  }

  for (const { day, kind, amount } of flows) {
    const bucket = bucketOfDay.get(day);
    if (!bucket) continue;
    if (kind === "INCOME") bucket.income += amount;
    if (kind === "EXPENSE") bucket.expense -= amount;
  }

  return { granularity, buckets };
}
