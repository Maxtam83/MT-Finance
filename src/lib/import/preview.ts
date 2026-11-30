/* Ce que le serveur renvoie à la page d'import. Aucune empreinte n'en fait partie. */

export interface PreviewTag {
  name: string;
  color: string;
}

/** Ligne du relevé qui n'a pas encore été importée. */
export interface PreviewLine {
  /** Rang de la ligne dans l'envoi : il désigne la ligne dans les choix. */
  index: number;
  /** Date bancaire, au format AAAA-MM-JJ. */
  date: string;
  purchaseDate: string | null;
  label: string;
  /** En centimes, signé. */
  amount: number;
  /** Ce que les règles donneront à la ligne ; vide si elles ne sont pas montrées. */
  customLabel: string | null;
  tag: PreviewTag | null;
  isTransfer: boolean;
}

/** Saisie manuelle qu'une ligne du relevé peut confirmer. */
export interface PreviewManual {
  id: string;
  date: string;
  /** Libellé affiché dans l'historique avant la fusion. */
  label: string;
  tag: PreviewTag | null;
}

export interface PreviewMerge {
  line: PreviewLine;
  manual: PreviewManual;
}

export interface PreviewConflict {
  line: PreviewLine;
  candidates: PreviewManual[];
}

export interface ImportPreview {
  /** Signature du récapitulatif : la validation est refusée s'il n'est plus exact. */
  digest: string;
  accountName: string;
  /** Lignes déjà importées, opérations masquées comprises. */
  duplicates: number;
  /** Lignes antérieures à la date de départ du compte : elles restent hors solde. */
  beforeStart: number;
  additions: PreviewLine[];
  merges: PreviewMerge[];
  conflicts: PreviewConflict[];
  /** Compte joint dont une autre personne est le référent : l'effet de ses règles n'est pas montré. */
  areRulesHidden: boolean;
}

/** Choix fait pour une ligne : confirmer une saisie, ou créer une opération distincte. */
export type ImportDecision =
  | { index: number; action: "create" }
  | { index: number; action: "merge"; manualId: string };

export interface ImportReport {
  added: number;
  merged: number;
  duplicates: number;
}

export type PreviewResult =
  | { status: "error"; message: string }
  | { status: "ready"; preview: ImportPreview };

export type CommitResult =
  | { status: "error"; message: string }
  /** La situation a changé : rien n'est écrit et un nouveau récapitulatif est fourni. */
  | { status: "stale"; message: string; preview: ImportPreview }
  | { status: "done"; report: ImportReport };
