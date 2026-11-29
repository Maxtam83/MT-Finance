/** Titre commun au bouton, à la fenêtre et à l'écran de partage. */
export const SHARE_ACCOUNT_TITLE = "Transformer en compte joint";

/** Phrase d'introduction du partage d'un compte. */
export function describeSharing(accountName: string): string {
  return `Partagez « ${accountName} » avec une autre personne. Elle devra valider la demande.`;
}
