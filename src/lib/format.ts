// Fuseau fixé : le rendu est identique sur le serveur et dans le navigateur.
const DATE_FORMAT = new Intl.DateTimeFormat("fr-FR", {
  dateStyle: "long",
  timeZone: "Europe/Paris",
});

const DATE_TIME_FORMAT = new Intl.DateTimeFormat("fr-FR", {
  dateStyle: "long",
  timeStyle: "short",
  timeZone: "Europe/Paris",
});

/** Date et heure en français, par exemple « 27 novembre 2026 à 14:05 ». */
export function formatDateTime(date: Date): string {
  return DATE_TIME_FORMAT.format(date);
}

/** Espace insécable : évite un retour à la ligne après « ou avant ». */
const NBSP = String.fromCharCode(160);

/** Texte entre guillemets français. */
export function quote(text: string): string {
  return `«${NBSP}${text}${NBSP}»`;
}

/** Nombre suivi de son nom, accordé et jamais séparé de lui : « 1 règle », « 3 règles ». */
export function countLabel(count: number, noun: string): string {
  return `${count}${NBSP}${noun}${count > 1 ? "s" : ""}`;
}

// « en-CA » écrit les dates au format AAAA-MM-JJ.
const ISO_DAY_IN_PARIS = new Intl.DateTimeFormat("en-CA", {
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  timeZone: "Europe/Paris",
});

/** Jour courant à Paris au format AAAA-MM-JJ, attendu par les champs de date. */
export function todayIsoDay(now: Date = new Date()): string {
  return ISO_DAY_IN_PARIS.format(now);
}

/** Date longue en français, par exemple « 27 novembre 2026 ». */
export function formatDate(date: Date): string {
  return DATE_FORMAT.format(date);
}

/** Comme `formatDate`, pour un jour au format AAAA-MM-JJ. */
export function formatDay(day: string): string {
  return formatDate(new Date(`${day}T00:00:00Z`));
}

// Ces formats lisent des jours AAAA-MM-JJ, placés à minuit UTC.
const SHORT_DAY_FORMAT = new Intl.DateTimeFormat("fr-FR", {
  day: "numeric",
  month: "short",
  timeZone: "UTC",
});
const SHORT_MONTH_FORMAT = new Intl.DateTimeFormat("fr-FR", {
  month: "short",
  year: "numeric",
  timeZone: "UTC",
});
const MONTH_FORMAT = new Intl.DateTimeFormat("fr-FR", { month: "long", timeZone: "UTC" });

/** Jour abrégé des axes de graphique, par exemple « 12 nov. ». */
export function formatShortDay(day: string): string {
  return SHORT_DAY_FORMAT.format(new Date(`${day}T00:00:00Z`));
}

/** Mois abrégé avec son année, par exemple « nov. 2026 ». */
export function formatShortMonth(day: string): string {
  return SHORT_MONTH_FORMAT.format(new Date(`${day}T00:00:00Z`));
}

/** Nom du mois d'un jour, par exemple « novembre ». */
export function formatMonthName(day: string): string {
  return MONTH_FORMAT.format(new Date(`${day}T00:00:00Z`));
}

const PERCENT_FORMAT = new Intl.NumberFormat("fr-FR", {
  style: "percent",
  minimumFractionDigits: 1,
  maximumFractionDigits: 1,
});
const CHANGE_FORMAT = new Intl.NumberFormat("fr-FR", {
  style: "percent",
  maximumFractionDigits: 0,
  signDisplay: "exceptZero",
});

/** Pourcentage à une décimale, par exemple « 24,5 % ». */
export function formatPercent(value: number): string {
  return PERCENT_FORMAT.format(value / 100);
}

/** Évolution arrondie et signée, par exemple « -8 % ». */
export function formatPercentChange(value: number): string {
  return CHANGE_FORMAT.format(value / 100);
}
