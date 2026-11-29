import { TAG_NATURE_LABELS, TAG_NATURES } from "@/lib/tags/constants";

/** Nom français d'une nature de tag ; la valeur brute si elle est inconnue. */
export function getTagNatureName(nature: string): string {
  const known = TAG_NATURES.find((value) => value === nature);
  return known ? TAG_NATURE_LABELS[known].name : nature;
}
