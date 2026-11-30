import { ACCEPTED_EXTENSIONS, MAX_FILE_BYTES, MAX_IMPORT_LINES } from "@/lib/import/constants";
import { parseCsv } from "@/lib/import/csv";
import { isBoursoBank, parseBoursoBank } from "@/lib/import/formats/boursobank";
import { findLbpHeader, parseLbp } from "@/lib/import/formats/lbp";
import { isOfx, parseOfx } from "@/lib/import/formats/ofx";
import { findRevolutColumns, parseRevolut } from "@/lib/import/formats/revolut";
import {
  findSocieteGeneraleHeader,
  parseSocieteGenerale,
} from "@/lib/import/formats/societe-generale";
import { StatementError } from "@/lib/import/types";
import type { ParsedStatement } from "@/lib/import/types";

/*
 * Point d'entrée de la lecture des relevés. Tout se passe dans le navigateur : le
 * fichier n'est jamais envoyé au serveur.
 */

const UNKNOWN_FORMAT =
  "Format non reconnu. Formats pris en charge : CSV de BoursoBank, La Banque Postale, Revolut et Société Générale, et fichiers OFX ou QFX.";

/** Texte du fichier : en UTF-8, sinon dans l'ancien encodage Windows de certaines banques. */
export function decodeStatement(bytes: ArrayBuffer | Uint8Array): string {
  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(bytes);
  } catch {
    return new TextDecoder("windows-1252").decode(bytes);
  }
}

/** Reconnaît le format d'après le contenu, et non d'après le nom du fichier. */
function detectAndParse(text: string, currency: string): ParsedStatement {
  if (isOfx(text)) return parseOfx(text, currency);

  const semicolons = parseCsv(text, ";");
  const first = semicolons[0];
  if (first && isBoursoBank(first)) return parseBoursoBank(semicolons);
  const lbpHeader = findLbpHeader(semicolons);
  if (lbpHeader >= 0) return parseLbp(semicolons, lbpHeader);
  const sgHeader = findSocieteGeneraleHeader(semicolons);
  if (sgHeader >= 0) return parseSocieteGenerale(semicolons, sgHeader, currency);

  const commas = parseCsv(text, ",");
  const columns = commas[0] ? findRevolutColumns(commas[0]) : null;
  if (columns) return parseRevolut(commas, columns, currency);

  throw new StatementError(UNKNOWN_FORMAT);
}

/** Lit le texte d'un relevé destiné à un compte tenu dans la devise donnée. */
export function parseStatement(text: string, currency: string): ParsedStatement {
  const statement = detectAndParse(text, currency);
  // La Banque Postale et BoursoBank exportent des relevés en euros.
  const isEuroOnly = statement.source === "LBP_CSV" || statement.source === "BOURSOBANK_CSV";
  if (isEuroOnly && currency.toUpperCase() !== "EUR") {
    throw new StatementError(`Ce relevé est en euros, mais le compte choisi est en ${currency}.`);
  }
  if (statement.lines.length === 0) {
    throw new StatementError("Aucune opération à importer dans ce fichier.");
  }
  if (statement.lines.length > MAX_IMPORT_LINES) {
    throw new StatementError(
      `Ce relevé compte ${statement.lines.length} opérations, au-delà de ${MAX_IMPORT_LINES} : exportez-le en plusieurs périodes, sans couper une journée.`,
    );
  }
  return statement;
}

/** Vérifie le fichier choisi, le lit dans le navigateur et en extrait les opérations. */
export async function readStatementFile(file: File, currency: string): Promise<ParsedStatement> {
  const name = file.name.toLowerCase();
  if (/\.xlsx?$/.test(name)) {
    throw new StatementError("Les classeurs Excel ne sont pas pris en charge : exportez en CSV.");
  }
  if (!ACCEPTED_EXTENSIONS.some((extension) => name.endsWith(extension))) {
    throw new StatementError("Choisissez un fichier .csv, .ofx ou .qfx.");
  }
  if (file.size > MAX_FILE_BYTES) {
    throw new StatementError("Ce fichier dépasse 3 Mo : exportez une période plus courte.");
  }
  return parseStatement(decodeStatement(await file.arrayBuffer()), currency);
}
