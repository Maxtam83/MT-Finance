import { MAX_IMPORT_LABEL_LENGTH, MAX_PURCHASE_DELAY_DAYS } from "@/lib/import/constants";
import { StatementError } from "@/lib/import/types";
import { parseAmountToCents } from "@/lib/money";

/* Lecture des valeurs communes aux différents formats de relevé. */

const DAY_IN_MS = 86_400_000;

/** Nombre de jours entre deux dates AAAA-MM-JJ ; positif si `to` suit `from`. */
export function daysBetween(from: string, to: string): number {
  return Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / DAY_IN_MS);
}

/** Date AAAA-MM-JJ réellement présente au calendrier, sinon `null`. */
export function toIsoDay(year: string, month: string, day: string): string | null {
  const iso = `${year}-${month}-${day}`;
  const time = Date.parse(`${iso}T00:00:00Z`);
  // `Date` reporte le 31 avril au 1er mai : la date relue doit être identique.
  return !Number.isNaN(time) && new Date(time).toISOString().startsWith(iso) ? iso : null;
}

/** Date écrite `AAAA-MM-JJ` (suivie ou non d'une heure) ou `JJ/MM/AAAA`. */
export function readDate(value: string): string | null {
  const iso = /^(\d{4})-(\d{2})-(\d{2})(?:$|[ T])/.exec(value);
  if (iso) return toIsoDay(iso[1]!, iso[2]!, iso[3]!);
  const french = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(value);
  return french ? toIsoDay(french[3]!, french[2]!, french[1]!) : null;
}

/** Montant d'un relevé en centimes, ou `null`. Les zéros après les centimes sont admis. */
export function readAmount(value: string): number | null {
  return parseAmountToCents(value.trim().replace(/([.,]\d{2})0+$/, "$1"));
}

/** Rend une valeur obligatoire : une ligne illisible arrête l'import, sans rien perdre en silence. */
export function required<Value>(value: Value | null, where: string, what: string): Value {
  if (value === null) {
    throw new StatementError(`${where} : ${what} illisible. Aucune opération n'a été importée.`);
  }
  return value;
}

/** Libellé sur une ligne : sans caractère de contrôle ni espaces répétées, et borné. */
export function cleanLabel(value: string): string {
  const text = value.replace(/[\p{Cc}\s]+/gu, " ").trim();
  return text.slice(0, MAX_IMPORT_LABEL_LENGTH).trim() || "Opération sans libellé";
}

/** Débuts de libellés bancaires qui portent la date d'un achat ou d'un retrait. */
const CARD_LABEL = /^(?:ACHAT CB|CARTE|AVOIR|RETRAIT|PAIEMENT PAR CARTE)\b/i;
const DATE_IN_LABEL = /\b(\d{2})[./](\d{2})[./](\d{2})\b/;

/**
 * Jour de l'achat écrit dans le libellé d'une opération par carte, par exemple
 * « CARTE 23/11/26 » ou « ACHAT CB … 22.11.26 ». La banque la comptabilise
 * souvent plusieurs jours après.
 */
export function findPurchaseDate(label: string, bankDate: string): string | null {
  if (!CARD_LABEL.test(label)) return null;
  const match = DATE_IN_LABEL.exec(label);
  if (!match) return null;
  const day = toIsoDay(`20${match[3]}`, match[2]!, match[1]!);
  return day === null ? null : plausiblePurchaseDate(day, bankDate);
}

/** Une date d'achat précède la date bancaire d'un mois au plus ; sinon elle est ignorée. */
export function plausiblePurchaseDate(day: string, bankDate: string): string | null {
  const delay = daysBetween(day, bankDate);
  return delay >= 0 && delay <= MAX_PURCHASE_DELAY_DAYS ? day : null;
}
