import { MATCH_WINDOW_DAYS } from "@/lib/import/constants";
import { daysBetween } from "@/lib/import/fields";
import { labelSimilarity } from "@/lib/import/similarity";

/*
 * Rapprochement des lignes nouvelles avec les saisies manuelles. Le calcul porte
 * sur l'ensemble des lignes : une saisie ne confirme qu'une seule opération.
 */

/** Ressemblance minimale, et avance sur le suivant, pour départager sans demander. */
const MIN_SCORE = 0.5;
const MIN_LEAD = 0.25;

export interface BankEntry {
  index: number;
  /** En centimes, signé. */
  amount: number;
  /** Jour comparé à la saisie : celui de l'achat s'il est connu, sinon la date bancaire. */
  day: string;
  label: string;
}

export interface ManualEntry {
  id: string;
  amount: number;
  day: string;
  /** Libellés connus de la saisie : saisi, et de substitution. */
  labels: readonly string[];
}

export interface Assignment {
  /** Lignes fusionnées d'office : rang de la ligne vers la saisie. */
  merges: Map<number, string>;
  /** Lignes à trancher : rang vers les saisies encore libres, la plus probable en tête. */
  conflicts: Map<number, string[]>;
}

/** Ressemblance entre une saisie et une ligne : celle de son libellé le plus proche. */
function score(manual: ManualEntry, line: BankEntry): number {
  return Math.max(0, ...manual.labels.map((label) => labelSimilarity(label, line.label)));
}

/** Les trois critères : même montant au centime, et au plus trois jours d'écart. */
function isCandidate(manual: ManualEntry, line: BankEntry): boolean {
  return (
    manual.amount === line.amount &&
    Math.abs(daysBetween(manual.day, line.day)) <= MATCH_WINDOW_DAYS
  );
}

/** Le seul élément, ou celui dont la ressemblance l'emporte nettement ; sinon `null`. */
function pickClear<Item>(items: readonly Item[], rate: (item: Item) => number): Item | null {
  if (items.length < 2) return items[0] ?? null;
  const [first, second] = items
    .map((item) => ({ item, value: rate(item) }))
    .sort((left, right) => right.value - left.value);
  return first!.value >= MIN_SCORE && first!.value - second!.value >= MIN_LEAD ? first!.item : null;
}

/** Saisies proposées pour une ligne : la plus ressemblante, puis la plus proche en date. */
function rank(line: BankEntry, manuals: readonly ManualEntry[]): string[] {
  const distance = (manual: ManualEntry) => Math.abs(daysBetween(manual.day, line.day));
  return [...manuals]
    .sort((a, b) => score(b, line) - score(a, line) || distance(a) - distance(b))
    .map((manual) => manual.id);
}

/**
 * Une fusion est automatique quand le choix est net des deux côtés : la saisie est
 * la seule ou la meilleure pour la ligne, et la ligne la seule ou la meilleure
 * pour la saisie. Chaque fusion libère le calcul des autres. Les lignes qui
 * gardent au moins une saisie possible sont à trancher ; les autres sont à créer.
 */
export function reconcile(
  lines: readonly BankEntry[],
  manuals: readonly ManualEntry[],
): Assignment {
  const merges = new Map<number, string>();
  const free = new Set(manuals);
  // Seules les lignes qui ont une saisie possible entrent dans le calcul.
  const open = new Map(
    lines.flatMap((line) => {
      const candidates = manuals.filter((manual) => isCandidate(manual, line));
      return candidates.length > 0 ? [[line, candidates] as const] : [];
    }),
  );
  /** Saisies encore libres qu'une ligne peut confirmer. */
  const candidatesOf = (line: BankEntry) => open.get(line)!.filter((manual) => free.has(manual));

  // Ligne que désigne chaque saisie, gardée jusqu'à la fusion suivante : sans
  // cela, de nombreuses lignes identiques la feraient recalculer pour chacune.
  const preferred = new Map<ManualEntry, BankEntry | null>();
  /** La seule ligne qui vise cette saisie, ou celle qui lui ressemble nettement. */
  function preferredLine(manual: ManualEntry): BankEntry | null {
    if (!preferred.has(manual)) {
      const claimants = [...open.keys()].filter((line) => candidatesOf(line).includes(manual));
      preferred.set(manual, pickClear(claimants, (line) => score(manual, line)));
    }
    return preferred.get(manual)!;
  }

  let hasProgressed = true;
  while (hasProgressed) {
    hasProgressed = false;
    for (const line of open.keys()) {
      const best = pickClear(candidatesOf(line), (manual) => score(manual, line));
      if (!best || preferredLine(best) !== line) continue;

      merges.set(line.index, best.id);
      free.delete(best);
      open.delete(line);
      preferred.clear();
      hasProgressed = true;
    }
  }

  const conflicts = new Map<number, string[]>();
  for (const line of open.keys()) {
    const remaining = candidatesOf(line);
    if (remaining.length > 0) conflicts.set(line.index, rank(line, remaining));
  }
  return { merges, conflicts };
}
