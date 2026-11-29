import { countLabel } from "@/lib/format";
import { TAG_NATURE_LABELS, TAG_NATURES } from "@/lib/tags/constants";

/** Nom français d'une nature de tag ; la valeur brute si elle est inconnue. */
export function getTagNatureName(nature: string): string {
  const known = TAG_NATURES.find((value) => value === nature);
  return known ? TAG_NATURE_LABELS[known].name : nature;
}

/** Point médian précédé d'une espace insécable. */
const SEPARATOR = `${String.fromCharCode(160)}· `;

/** Nature d'un tag, suivie de ses usages. Un usage nul n'est pas affiché. */
export function describeTagUsage(tag: {
  nature: string;
  transactionCount: number;
  ruleCount: number;
}): string {
  const usages = [
    { count: tag.transactionCount, noun: "transaction" },
    { count: tag.ruleCount, noun: "règle" },
  ].flatMap(({ count, noun }) => (count > 0 ? [countLabel(count, noun)] : []));
  // Un retour à la ligne se fait après le point médian, jamais avant.
  return [getTagNatureName(tag.nature), ...usages].join(SEPARATOR);
}
