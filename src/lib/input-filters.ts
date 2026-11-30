import { MAX_AMOUNT_CENTS } from "@/lib/money";

/*
 * Filtres de saisie : ils empêchent d'écrire dans un champ ce qui ne pourra pas
 * être lu. C'est un confort ; le serveur revérifie toujours chaque valeur.
 *
 * Un filtre rend le texte à afficher, ou `null` pour refuser la modification en
 * entier : il ne coupe jamais une saisie, ce qui changerait un montant en silence.
 */
export type InputFilter = (raw: string) => string | null;

/** Chiffres que peut compter la partie entière du plus grand montant enregistrable. */
const MAX_UNIT_DIGITS = String(Math.trunc(MAX_AMOUNT_CENTS / 100)).length;

/** Montant complet ou en cours de frappe : signe, euros, puis virgule et centimes. */
const AMOUNT_DRAFT = new RegExp(`^(-?)(\\d{0,${MAX_UNIT_DIGITS}})(,\\d{0,2})?$`);

/** Couleur complète ou en cours de frappe. */
const HEX_COLOR_DRAFT = /^#[0-9a-fA-F]{0,6}$/;

/**
 * Montant : chiffres, une seule virgule et deux décimales au plus. Le point du
 * pavé numérique devient une virgule ; les espaces et le symbole € d'un montant
 * collé sont retirés. Le signe moins n'est admis que si `isSigned`.
 */
export function filterAmount(raw: string, isSigned: boolean): string | null {
  const compact = raw
    .replace(/[\s€]/g, "")
    .replace(/\./g, ",")
    // Signe moins typographique ou tiret demi-cadratin, copiés depuis certains sites.
    .replace(/[−–]/g, "-")
    .replace(/^\+/, "");
  const match = AMOUNT_DRAFT.exec(compact);
  if (!match) return null;

  const [, sign, units, cents = ""] = match;
  if (sign && !isSigned) return null;
  // « ,5 » devient « 0,5 », la forme que le serveur sait lire.
  return `${sign}${cents && !units ? "0" : units}${cents}`;
}

/** Ajoute ou retire le signe moins d'un montant, même encore vide. */
export function toggleSign(amount: string): string {
  return amount.startsWith("-") ? amount.slice(1) : `-${amount}`;
}

/** Code couleur : « # » puis six caractères hexadécimaux au plus. Le « # » est ajouté s'il manque. */
export function filterHexColor(raw: string): string | null {
  const compact = raw.replace(/\s/g, "");
  if (compact === "") return "";
  const prefixed = compact.startsWith("#") ? compact : `#${compact}`;
  return HEX_COLOR_DRAFT.test(prefixed) ? prefixed : null;
}

/** Remplace le contenu d'un champ en laissant le curseur à sa place dans la saisie. */
export function replaceInputValue(input: HTMLInputElement, next: string): void {
  const current = input.value;
  if (next === current) return;
  const caret = input.selectionStart ?? current.length;
  input.value = next;
  // Le texte après le curseur ne bouge pas : seul ce qui le précède a changé de longueur.
  const position = Math.min(next.length, Math.max(0, caret + next.length - current.length));
  input.setSelectionRange(position, position);
}
