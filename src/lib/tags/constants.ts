/** Règles des tags, utilisables côté client et serveur. */

export const TAG_NATURES = ["ESSENTIAL", "PLEASURE", "PRO", "INCOME"] as const;

export type TagNature = (typeof TAG_NATURES)[number];

/** La nature alimentera les indicateurs, comme la part de plaisir dans les dépenses. */
export const TAG_NATURE_LABELS: Record<TagNature, { name: string; examples: string }> = {
  ESSENTIAL: { name: "Essentiel", examples: "dépenses contraintes : loyer, courses, factures" },
  PLEASURE: { name: "Plaisir", examples: "dépenses libres : sorties, loisirs, restaurants" },
  PRO: { name: "Professionnel", examples: "activité indépendante" },
  INCOME: { name: "Revenu", examples: "salaires, factures encaissées, remboursements" },
};

export const TAG_NAME_MAX_LENGTH = 40;

export const DEFAULT_TAG_COLOR = "#1085ec";

/** Couleur au format hexadécimal complet, seul accepté. */
export const TAG_COLOR_PATTERN = /^#[0-9a-fA-F]{6}$/;
