/** Une ligne d'un fichier CSV, avec son numéro dans le fichier. */
export interface CsvRow {
  /** Numéro de la première ligne du fichier occupée par cet enregistrement, à partir de 1. */
  line: number;
  cells: string[];
}

/**
 * Découpe un fichier CSV : champs entre guillemets, guillemets doublés et retours
 * à la ligne à l'intérieur d'un champ. Les lignes vides sont écartées. Un
 * guillemet n'ouvre un champ protégé qu'au début de celui-ci.
 */
export function parseCsv(text: string, separator: "," | ";"): CsvRow[] {
  const rows: CsvRow[] = [];
  let cells: string[] = [];
  let cell = "";
  let isQuoted = false;
  let line = 1;
  let startLine = 1;

  /** Termine l'enregistrement en cours, sauf s'il est vide. */
  function endRow() {
    cells.push(cell);
    if (cells.some((value) => value.trim() !== "")) rows.push({ line: startLine, cells });
    cells = [];
    cell = "";
  }

  for (let index = 0; index < text.length; index += 1) {
    const char = text[index]!;
    if (char === "\n") line += 1;

    if (isQuoted) {
      if (char !== '"') cell += char;
      else if (text[index + 1] === '"') {
        cell += '"';
        index += 1;
      } else isQuoted = false;
    } else if (char === '"' && cell === "") isQuoted = true;
    else if (char === separator) {
      cells.push(cell);
      cell = "";
    } else if (char === "\n") {
      endRow();
      startLine = line;
    } else if (char !== "\r") cell += char;
  }
  endRow();
  return rows;
}
