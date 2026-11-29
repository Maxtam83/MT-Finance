/** Confirmation qui annonce l'effet d'un changement de règle sur le passé. */
export function describeRetroactiveUpdate(prefix: string, count: number): string {
  if (count === 0) return `${prefix} — aucune transaction passée à mettre à jour.`;
  if (count === 1) return `${prefix} — 1 transaction passée mise à jour.`;
  return `${prefix} — ${count} transactions passées mises à jour.`;
}
