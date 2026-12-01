/** Données du tableau de bord, telles que le serveur les envoie. Montants en centimes. */

export interface DashboardAccount {
  id: string;
  name: string;
  type: string;
  /** `PERSONAL` ou `PRO`. */
  scope: string;
  isShared: boolean;
  /** Solde au jour de départ. */
  initialBalance: number;
  /** Jour de départ, au format AAAA-MM-JJ. */
  startDay: string;
}

export interface DashboardTag {
  id: string;
  name: string;
  color: string;
  /**
   * Seule précision de nature envoyée : le reste ne sert à aucun calcul, et le
   * tag peut appartenir à une autre personne.
   */
  isPleasure: boolean;
  /** Tag d'une autre personne, vu sur un compte joint. */
  isShared: boolean;
}

export type MovementKind = "EXPENSE" | "INCOME" | "TRANSFER";

/**
 * Somme des opérations d'un compte pour un jour, un tag et un sens donnés. Aucun
 * libellé n'est envoyé : les indicateurs et les graphiques n'en ont pas besoin.
 */
export interface DashboardMovement {
  accountId: string;
  /** Au format AAAA-MM-JJ. */
  day: string;
  tagId: string | null;
  kind: MovementKind;
  /** Signé. */
  amount: number;
}

export interface DashboardData {
  accounts: DashboardAccount[];
  tags: DashboardTag[];
  movements: DashboardMovement[];
}

export const OPERATION_DIRECTIONS = ["expense", "income"] as const;

/** Sens d'un détail demandé : les dépenses ou les entrées. */
export type OperationDirection = (typeof OPERATION_DIRECTIONS)[number];

/** Opération listée au détail d'une part de camembert. */
export interface DashboardOperation {
  id: string;
  /** Libellé de substitution, sinon libellé d'origine. */
  label: string;
  /** Signé. */
  amount: number;
  day: string;
  accountId: string;
  accountName: string;
}

export interface OperationPage {
  rows: DashboardOperation[];
  hasMore: boolean;
}

/** Détail demandé au serveur ; les jours sont au format AAAA-MM-JJ. */
export interface OperationQuery {
  from: string;
  to: string;
  accountIds: string[];
  /** `null` désigne les opérations sans tag. */
  tagId: string | null;
  direction: OperationDirection;
  limit: number;
}
