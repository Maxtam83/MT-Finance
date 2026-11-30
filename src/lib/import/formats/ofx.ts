import { MAX_BANK_ID_LENGTH } from "@/lib/import/constants";
import {
  cleanLabel,
  findPurchaseDate,
  plausiblePurchaseDate,
  readAmount,
  required,
  toIsoDay,
} from "@/lib/import/fields";
import { StatementError } from "@/lib/import/types";
import type { ParsedStatement } from "@/lib/import/types";

/*
 * Fichiers OFX et QFX, en SGML (balises non fermées) comme en XML. La lecture se
 * limite aux balises utiles, sans interpréter le reste du document.
 */

const ENTITIES: Record<string, string> = {
  amp: "&",
  lt: "<",
  gt: ">",
  quot: '"',
  apos: "'",
  nbsp: " ",
};

/** Remplace les entités XML d'une valeur. */
function decodeEntities(value: string): string {
  return value.replace(/&(#x?[0-9a-f]+|[a-z]+);/gi, (entity, name: string) => {
    if (!name.startsWith("#")) return ENTITIES[name.toLowerCase()] ?? entity;
    const isHex = name[1]?.toLowerCase() === "x";
    const code = Number.parseInt(name.slice(isHex ? 2 : 1), isHex ? 16 : 10);
    return code <= 0x10ffff ? String.fromCodePoint(code) : entity;
  });
}

/** Valeur de la première balise de ce nom, vide si elle manque. */
function readTag(block: string, tag: string): string {
  const match = new RegExp(`<${tag}>([^<\\r\\n]*)`, "i").exec(block);
  return decodeEntities(match?.[1] ?? "").trim();
}

/** Jour d'une date OFX `AAAAMMJJ`, suivie ou non d'une heure et d'un fuseau. */
function readOfxDate(value: string): string | null {
  const match = /^(\d{4})(\d{2})(\d{2})/.exec(value);
  return match ? toIsoDay(match[1]!, match[2]!, match[3]!) : null;
}

/** Libellé brut : le nom et le mémo, sans les répéter s'ils sont identiques. */
function readLabel(block: string): string {
  const name = readTag(block, "NAME");
  const memo = readTag(block, "MEMO");
  return cleanLabel(memo === name ? name : `${name} ${memo}`);
}

/** Indique si le texte est un fichier OFX. */
export function isOfx(text: string): boolean {
  return /<OFX>/i.test(text);
}

/** Lit les opérations d'un fichier OFX qui porte sur un seul compte. */
export function parseOfx(text: string, currency: string): ParsedStatement {
  // Un fichier à plusieurs comptes mêlerait leurs opérations sur un seul.
  if ((text.match(/<(?:CC)?STMTRS>/gi)?.length ?? 0) > 1) {
    throw new StatementError("Ce fichier contient plusieurs comptes : exportez-les un par un.");
  }
  const fileCurrency = readTag(text, "CURDEF").toUpperCase();
  const statement: ParsedStatement = { source: "OFX", lines: [], skipped: [], warnings: [] };
  // Chaque opération commence à sa balise ; la fin de la liste n'en fait pas partie.
  const blocks = text
    .split(/<STMTTRN>/i)
    .slice(1)
    .map((part) => part.split(/<\/STMTTRN>|<\/BANKTRANLIST>/i)[0]!);

  blocks.forEach((block, index) => {
    const where = `Opération ${index + 1}`;
    const date = required(readOfxDate(readTag(block, "DTPOSTED")), where, "date");
    const amount = required(readAmount(readTag(block, "TRNAMT")), where, "montant");
    const label = readLabel(block);

    if (fileCurrency !== "" && fileCurrency !== currency.toUpperCase()) {
      statement.skipped.push({ reason: "OTHER_CURRENCY", date, label, amount });
      return;
    }
    if (amount === 0) {
      statement.skipped.push({ reason: "ZERO_AMOUNT", date, label, amount });
      return;
    }
    const fitid = readTag(block, "FITID");
    const isUsable = fitid !== "" && fitid.length <= MAX_BANK_ID_LENGTH;
    const userDay = readOfxDate(readTag(block, "DTUSER"));
    statement.lines.push({
      date,
      purchaseDate:
        userDay === null ? findPurchaseDate(label, date) : plausiblePurchaseDate(userDay, date),
      amount,
      label,
      bankId: required(isUsable ? fitid : null, where, "identifiant bancaire (FITID)"),
      stamp: null,
    });
  });
  return statement;
}
