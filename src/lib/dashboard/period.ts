import { MIN_START_DATE } from "@/lib/accounts/constants";

/*
 * Périodes du tableau de bord. Un jour est un texte AAAA-MM-JJ : il se compare
 * comme une date et ne dépend d'aucun fuseau. Les calculs passent par minuit UTC.
 */

const DAY_IN_MS = 86_400_000;

export const PERIOD_PRESETS = ["7d", "30d", "90d", "1y", "custom"] as const;

export type PeriodPreset = (typeof PERIOD_PRESETS)[number];

export const DEFAULT_PRESET: PeriodPreset = "30d";

/** Durée des périodes glissantes, aujourd'hui compris. */
const PRESET_DAYS: Record<Exclude<PeriodPreset, "custom">, number> = {
  "7d": 7,
  "30d": 30,
  "90d": 90,
  "1y": 365,
};

/** Libellés des boutons ; la forme courte sert sur les petits écrans. */
export const PRESET_LABELS: Record<PeriodPreset, { short: string; long: string }> = {
  "7d": { short: "7 j", long: "7 derniers jours" },
  "30d": { short: "30 j", long: "30 derniers jours" },
  "90d": { short: "90 j", long: "90 derniers jours" },
  "1y": { short: "1 an", long: "1 an" },
  custom: { short: "Dates", long: "Personnalisé" },
};

/** Environ dix ans : au-delà, les graphiques deviendraient illisibles. */
export const MAX_CUSTOM_DAYS = 3660;

/** Intervalle de jours, bornes comprises. */
export interface Period {
  from: string;
  to: string;
}

/** Minuit UTC d'un jour, en millisecondes. */
export function dayToTime(day: string): number {
  return Date.parse(`${day}T00:00:00Z`);
}

/** Jour d'un instant, au format AAAA-MM-JJ. */
export function timeToDay(time: number): string {
  return new Date(time).toISOString().slice(0, 10);
}

/** Jour décalé de `count` jours, en avant ou en arrière. */
export function addDays(day: string, count: number): string {
  return timeToDay(dayToTime(day) + count * DAY_IN_MS);
}

/** Nombre de jours d'une période, bornes comprises. */
export function countDays({ from, to }: Period): number {
  return Math.round((dayToTime(to) - dayToTime(from)) / DAY_IN_MS) + 1;
}

/** Tous les jours d'une période, dans l'ordre. */
export function listDays(period: Period): string[] {
  return Array.from({ length: countDays(period) }, (_, index) => addDays(period.from, index));
}

/** Période affichée pour un réglage ; `custom` reprend les dates choisies. */
export function resolvePeriod(preset: PeriodPreset, custom: Period, today: string): Period {
  if (preset === "custom") return custom;
  return { from: addDays(today, 1 - PRESET_DAYS[preset]), to: today };
}

/** Période de même durée qui se termine la veille de celle-ci. */
export function previousPeriod(period: Period): Period {
  return { from: addDays(period.from, -countDays(period)), to: addDays(period.from, -1) };
}

/** Mois en cours, du premier jour à aujourd'hui. */
export function monthToDate(today: string): Period {
  return { from: `${today.slice(0, 7)}-01`, to: today };
}

/** Refus d'une période personnalisée, expliqué ; `null` si elle est acceptable. */
export function checkCustomPeriod({ from, to }: Period, today: string): string | null {
  if (!from || !to) return "Indiquez les deux dates.";
  if (from > to) return "La date de début doit précéder la date de fin.";
  if (from < MIN_START_DATE) return "La date de début est trop ancienne.";
  if (to > today) return "La date de fin ne peut pas être dans le futur.";
  if (countDays({ from, to }) > MAX_CUSTOM_DAYS) {
    return "La période est trop longue : dix ans au maximum.";
  }
  return null;
}

/** Durée d'une période, en peu de mots : « 30 j » ou « 1 an ». */
export function describeLength(preset: PeriodPreset, period: Period): string {
  return preset === "1y" ? PRESET_LABELS["1y"].short : `${countDays(period)} j`;
}

/** Période de comparaison, comme « vs 30 j précédents ». */
export function describeComparison(preset: PeriodPreset, period: Period): string {
  const length = describeLength(preset, period);
  return preset === "1y" ? `vs ${length} précédent` : `vs ${length} précédents`;
}
