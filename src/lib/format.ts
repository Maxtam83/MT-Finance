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

/** Date longue en français, par exemple « 27 novembre 2026 ». */
export function formatDate(date: Date): string {
  return DATE_FORMAT.format(date);
}
