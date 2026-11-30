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
