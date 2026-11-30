import { describe, expect, test } from "vitest";
import { MAX_FILE_BYTES, MAX_IMPORT_LINES } from "@/lib/import/constants";
import { parseCsv } from "@/lib/import/csv";
import {
  cleanLabel,
  daysBetween,
  findPurchaseDate,
  readAmount,
  readDate,
} from "@/lib/import/fields";
import { decodeStatement, parseStatement, readStatementFile } from "@/lib/import/parse-statement";
import { StatementError } from "@/lib/import/types";
import { importRequestSchema } from "@/lib/validations/import";

// Tous les relevés de ce fichier sont inventés : le dépôt est public, aucune
// donnée bancaire réelle ne doit y entrer. Seule leur forme suit les exports.

const BOURSO_HEADER =
  '"Date Opération";"Date Valeur";Libellé;"Libellé Suggéré";Catégorie;"Catégorie Parente";Solde;Commentaire;"Numéro Compte";"Libellé Compte";Solde;Pointage';

/** Ligne d'un export BoursoBank. */
const boursoLine = (date: string, label: string, amount: string, valueDate = date) =>
  `${date};${valueDate};"${label}";"Suggestion fausse";"Catégorie";"Parente";${amount};;000;Compte;100.50;Non`;

const bourso = (...lines: string[]) => [BOURSO_HEADER, ...lines].join("\n");

/** Export de La Banque Postale, avec son en-tête et ses fins de ligne Windows. */
const lbp = (...lines: string[]) =>
  [
    "Numéro Compte   ;0000000X000",
    "Type         ;CCP",
    "Compte tenu en  ;euros",
    "Date            ;30/03/2026",
    "Solde (EUROS)   ;1000,00",
    "",
    "Date;Libellé;Montant(EUROS)",
    ...lines,
    "",
  ].join("\r\n");

const REVOLUT_HEADER =
  "Type,Produit,Date de début,Date de fin,Description,Montant,Frais,Devise,État,Solde";

/** Ligne d'un export Revolut français, complétée avec des valeurs courantes. */
function revolutLine(change: Partial<Record<string, string>> = {}) {
  const line = {
    type: "Paiement par carte",
    product: "Valeur actuelle",
    started: "2026-03-10 09:00:00",
    completed: "2026-03-12 10:00:00",
    label: "Boutique",
    amount: "-10.00",
    fee: "0.00",
    currency: "EUR",
    state: "TERMINÉ",
    balance: "90.00",
    ...change,
  };
  return Object.values(line).join(",");
}

const revolut = (...lines: string[]) => [REVOLUT_HEADER, ...lines].join("\n");

/** Fichier OFX au format SGML : les balises de valeur ne sont pas fermées. */
const ofx = (transactions: string, currency = "<CURDEF>EUR") => `OFXHEADER:100
DATA:OFXSGML
<OFX><BANKMSGSRSV1><STMTTRNRS><STMTRS>
${currency}
<BANKTRANLIST>
${transactions}
</BANKTRANLIST>
</STMTRS></STMTTRNRS></BANKMSGSRSV1></OFX>`;

const ofxEntry = (fields: string) => `<STMTTRN>\n${fields}\n</STMTTRN>`;

/** Lit un relevé destiné à un compte en euros. */
const parse = (text: string) => parseStatement(text, "EUR");

describe("découpage CSV", () => {
  test("gère les guillemets, les séparateurs et retours à la ligne protégés", () => {
    const rows = parseCsv('a;"b;c";"d ""e""";"f\ng"\r\n\r\n;;\r\nh;i "j";;', ";");

    expect(rows).toEqual([
      { line: 1, cells: ["a", "b;c", 'd "e"', "f\ng"] },
      { line: 5, cells: ["h", 'i "j"', "", ""] },
    ]);
  });
});

describe("valeurs communes", () => {
  test.each([
    ["2026-03-09", "2026-03-09"],
    ["2026-03-09 13:45:10", "2026-03-09"],
    ["2026-03-09T13:45:10", "2026-03-09"],
    ["09/03/2026", "2026-03-09"],
    ["31/04/2026", null],
    ["2026-13-01", null],
    ["9 mars", null],
    ["2026-03-091", null],
  ])("lit la date « %s »", (value, expected) => {
    expect(readDate(value)).toBe(expected);
  });

  test.each([
    ["-4,64", -464],
    [" 1 403,79 ", 140379],
    ["+3.00", 300],
    ["-12.500", -1250],
    ["1,234.5", null],
    ["", null],
  ])("lit le montant « %s »", (value, expected) => {
    expect(readAmount(value)).toBe(expected);
  });

  test.each([
    ["CARTE 23/03/26 BOUTIQUE CB*0000", "2026-03-23"],
    ["ACHAT CB MARCHE 22.03.26 EUR 13,25", "2026-03-22"],
    ["CARTE X0000 18/03/26 A 18H09 RETRAIT DAB", "2026-03-18"],
    ["AVOIR 20/03/26 BOUTIQUE", "2026-03-20"],
    // Après la banque, trop ancienne, impossible, absente, ou hors d'une opération par carte.
    ["CARTE 26/03/26 BOUTIQUE", null],
    ["CARTE 01/02/26 BOUTIQUE", null],
    ["CARTE 31/02/26 BOUTIQUE", null],
    ["CARTE BOUTIQUE", null],
    ["VIREMENT LOYER 22.03.26", null],
    ["CARTE FACTURE 22/03/2026", null],
  ])("cherche la date d'achat dans « %s »", (label, expected) => {
    expect(findPurchaseDate(label, "2026-03-25")).toBe(expected);
  });

  test("compte les jours entre deux dates", () => {
    expect(daysBetween("2026-03-28", "2026-04-01")).toBe(4);
    expect(daysBetween("2026-04-01", "2026-03-28")).toBe(-4);
  });

  test("met un libellé sur une ligne et le borne", () => {
    expect(cleanLabel("  ACHAT \t CB\u0000  X  ")).toBe("ACHAT CB X");
    expect(cleanLabel(` ${"a".repeat(299)} b`)).toBe("a".repeat(299));
    expect(cleanLabel(" \n ")).toBe("Opération sans libellé");
  });
});

describe("BoursoBank", () => {
  test("lit le montant dans la première colonne « Solde » et ignore les libellés suggérés", () => {
    const statement = parse(bourso(boursoLine("2026-03-17", "CARTE 13/03/26 JEUX CB*0000", "-5,99")));

    expect(statement).toEqual({
      source: "BOURSOBANK_CSV",
      skipped: [],
      warnings: [],
      lines: [
        {
          date: "2026-03-17",
          purchaseDate: "2026-03-13",
          amount: -599,
          label: "CARTE 13/03/26 JEUX CB*0000",
          bankId: null,
          stamp: null,
        },
      ],
    });
  });

  test("ne reconnaît pas un en-tête incomplet", () => {
    expect(() => parse(["Date Opération;Date Valeur", "1;2"].join("\n"))).toThrow(
      "Format non reconnu.",
    );
  });

  test("retient la date de valeur, et la date d'opération à défaut", () => {
    const { lines } = parse(
      bourso(
        boursoLine("2026-03-17", "A", "1,00", "2026-03-19"),
        boursoLine("2026-03-18", "B", "1,00", ""),
      ),
    );

    expect(lines.map((line) => line.date)).toEqual(["2026-03-19", "2026-03-18"]);
  });

  test.each([
    [boursoLine("17 mars", "A", "1,00"), "Ligne 2 : date illisible."],
    [boursoLine("2026-03-17", "A", "gratuit"), "Ligne 2 : montant illisible."],
    ["2026-03-17", "Ligne 2 : montant illisible."],
    ["x", "Ligne 2 : date illisible."],
    [";;", "Aucune opération à importer"],
  ])("arrête tout sur une ligne illisible (%s)", (line, message) => {
    expect(() => parse(bourso(line))).toThrow(message);
  });
});

describe("La Banque Postale", () => {
  test("saute l'en-tête, garde les lignes identiques et écarte l'opération en cours", () => {
    const statement = parse(
      lbp(
        '27/03/2026;"ACHAT CB EN COURS FRANCE";-4,41',
        '25/03/2026;"ACHAT CB LAVERIE     24.03.26 CARTE NUMERO     000  ";-3,50',
        '25/03/2026;"ACHAT CB LAVERIE     24.03.26 CARTE NUMERO     000  ";-3,50',
        '10/03/2026;"VIREMENT DE EMPLOYEUR";1403,79',
      ),
    );

    expect(statement.source).toBe("LBP_CSV");
    expect(statement.lines).toHaveLength(3);
    expect(statement.lines[0]).toEqual({
      date: "2026-03-25",
      purchaseDate: "2026-03-24",
      amount: -350,
      label: "ACHAT CB LAVERIE 24.03.26 CARTE NUMERO 000",
      bankId: null,
      stamp: null,
    });
    expect(statement.lines[1]).toEqual(statement.lines[0]);
    expect(statement.skipped).toEqual([
      { reason: "PENDING", date: "2026-03-27", label: "ACHAT CB EN COURS FRANCE", amount: -441 },
    ]);
    // Le numéro de compte et le solde de l'en-tête ne sont repris nulle part.
    expect(JSON.stringify(statement)).not.toContain("0000000X000");
  });

  test.each([
    ["31/02/2026;A;1,00", "Ligne 8 : date illisible."],
    ["10/03/2026;A;un", "Ligne 8 : montant illisible."],
    ["10/03/2026", "Ligne 8 : montant illisible."],
  ])("arrête tout sur une ligne illisible (%s)", (line, message) => {
    expect(() => parse(lbp(line))).toThrow(message);
  });

  test("refuse un compte dans une autre devise", () => {
    expect(() => parseStatement(lbp("10/03/2026;A;1,00"), "USD")).toThrow(
      "Ce relevé est en euros, mais le compte choisi est en USD.",
    );
  });
});

describe("Revolut", () => {
  test("garde les opérations terminées, avec la date de début et le solde", () => {
    const statement = parse(revolut(revolutLine()));

    expect(statement).toEqual({
      source: "REVOLUT_CSV",
      skipped: [],
      warnings: [],
      lines: [
        {
          date: "2026-03-12",
          purchaseDate: "2026-03-10",
          amount: -1000,
          label: "Boutique",
          bankId: null,
          stamp: { completedAt: "2026-03-12 10:00:00", balance: 9000 },
        },
      ],
    });
  });

  test("lit aussi un export en anglais", () => {
    const { lines } = parse(
      [
        "Type,Product,Started Date,Completed Date,Description,Amount,Fee,Currency,State,Balance",
        "Card,Current,,2026-03-12 10:00:00,Shop,-10.00,,eur,COMPLETED,",
      ].join("\n"),
    );

    expect(lines).toEqual([
      expect.objectContaining({
        purchaseDate: null,
        amount: -1000,
        stamp: { completedAt: "2026-03-12 10:00:00", balance: null },
      }),
    ]);
  });

  test.each(["EN ATTENTE", "ANNULÉ", "REVERTED", "FAILED", "DECLINED", "PENDING"])(
    "écarte une opération « %s »",
    (state) => {
      const statement = parse(
        revolut(revolutLine(), revolutLine({ state, completed: "", balance: "" })),
      );

      expect(statement.lines).toHaveLength(1);
      expect(statement.skipped).toEqual([
        { reason: "NOT_COMPLETED", date: "2026-03-10", label: "Boutique", amount: -1000 },
      ]);
    },
  );

  test("écarte les autres devises, les montants nuls et l'épargne mêlée au courant", () => {
    const statement = parse(
      revolut(
        revolutLine(),
        revolutLine({ currency: "USD" }),
        revolutLine({ amount: "0.00" }),
        revolutLine({ product: "Épargne" }),
      ),
    );

    expect(statement.lines).toHaveLength(1);
    expect(statement.skipped.map((line) => line.reason)).toEqual([
      "OTHER_CURRENCY",
      "ZERO_AMOUNT",
      "OTHER_PRODUCT",
    ]);
  });

  test("importe un relevé qui ne contient que de l'épargne", () => {
    expect(parse(revolut(revolutLine({ product: "Savings" }))).lines).toHaveLength(1);
  });

  test("déduit les frais du montant, et les confirme avec le solde", () => {
    const statement = parse(
      revolut(
        revolutLine({ balance: "100.00" }),
        revolutLine({ amount: "-20.00", fee: "1.50", balance: "78.50" }),
        // Des frais seuls : le montant est nul, l'opération ne l'est pas.
        revolutLine({ amount: "0.00", fee: "7.99", balance: "70.51" }),
      ),
    );

    expect(statement.lines.map((line) => line.amount)).toEqual([-1000, -2150, -799]);
    expect(statement.warnings).toEqual([]);
  });

  test("avertit quand le solde ne confirme pas les frais", () => {
    const statement = parse(
      revolut(
        revolutLine({ balance: "100.00" }),
        revolutLine({ amount: "-20.00", fee: "1.50", balance: "80.00" }),
      ),
    );

    expect(statement.warnings).toEqual([
      "Le solde du relevé ne confirme pas le calcul des frais sur 1 ligne(s) : vérifiez leur montant avant de valider.",
    ]);
  });

  test.each([
    [{ completed: "" }, "date"],
    [{ fee: "x" }, "montant des frais"],
    [{ amount: "x" }, "montant"],
    [{ balance: "x" }, "solde"],
  ])("arrête tout sur une valeur illisible (%o)", (change, what) => {
    expect(() => parse(revolut(revolutLine(change)))).toThrow(`Ligne 2 : ${what} illisible.`);
  });

  test("ignore une date de début illisible et tolère une ligne incomplète", () => {
    expect(parse(revolut(revolutLine({ started: "hier" }))).lines[0]?.purchaseDate).toBeNull();

    const { skipped } = parse(revolut(revolutLine(), "Carte,Valeur actuelle"));
    expect(skipped).toEqual([
      { reason: "NOT_COMPLETED", date: null, label: "Opération sans libellé", amount: null },
    ]);
  });
});

const SG_HEADER =
  "Date de l'opération;Libellé;Détail de l'écriture;Montant de l'opération;Devise";

/** Ligne d'un export Société Générale : le libellé court coupe le détail. */
const sgLine = (date: string, detail: string, amount: string, currency = "EUR") =>
  `${date};${detail.slice(0, 18)};${detail};${amount};${currency}`;

/** Export de la Société Générale : une ligne de compte, une ligne vide, puis le tableau. */
const sgFile = (lines: string[], count: number = lines.length) =>
  [
    `00000000000;01/03/2026;30/03/2026;${count};27/03/2026;1000.00 EUR`,
    "",
    SG_HEADER,
    ...lines,
    "",
  ].join("\r\n");

describe("Société Générale", () => {
  const purchase = "CARTE X0000 24/03 BOUTIQUE 000000000000001IOPD";

  test("lit le détail de chaque opération, sans rien retenir de la ligne de compte", () => {
    const statement = parse(
      sgFile([
        sgLine("25/03/2026", purchase, "-7,77"),
        sgLine("20/03/2026", "VIR RECU    000000 DE: EMPLOYEUR MOTIF: PAIE", "1200,00"),
      ]),
    );

    expect(statement).toEqual({
      source: "SG_CSV",
      skipped: [],
      warnings: [],
      lines: [
        {
          date: "2026-03-25",
          purchaseDate: "2026-03-24",
          amount: -777,
          label: purchase,
          bankId: null,
          stamp: null,
        },
        {
          date: "2026-03-20",
          purchaseDate: null,
          amount: 120000,
          label: "VIR RECU 000000 DE: EMPLOYEUR MOTIF: PAIE",
          bankId: null,
          stamp: null,
        },
      ],
    });
  });

  test("prend le libellé court quand le détail manque, et garde les lignes identiques", () => {
    const { lines } = parse(
      sgFile([
        "25/03/2026;COTISATION;  ;-2,45;EUR",
        sgLine("25/03/2026", "COTISATION", "-2,45"),
      ]),
    );

    expect(lines.map((line) => line.label)).toEqual(["COTISATION", "COTISATION"]);
  });

  test.each([
    ["CARTE X0000 24/03 BOUTIQUE", "2026-03-24"],
    ["CARTE X0000 25/03 BOUTIQUE", "2026-03-25"],
    ["CARTE X0000 24/03", "2026-03-24"],
    // Un remboursement porte la date de l'achat remboursé.
    ["CARTE X0000 REMBT 20/03 BOUTIQUE", null],
    // Après la banque, trop ancienne, impossible, ou hors d'une opération par carte.
    ["CARTE X0000 26/03 BOUTIQUE", null],
    ["CARTE X0000 10/02 BOUTIQUE", null],
    ["CARTE X0000 31/02 BOUTIQUE", null],
    ["VIR INSTANTANE EMIS DATE: 24/03/2026 23:12", null],
  ])("lit la date d'achat de « %s »", (detail, expected) => {
    const [line] = parse(sgFile([sgLine("25/03/2026", detail, "-1,00")])).lines;

    expect(line!.purchaseDate).toBe(expected);
  });

  test("rend à décembre un achat comptabilisé en janvier", () => {
    const [line] = parse(
      sgFile([sgLine("02/01/2026", "CARTE X0000 30/12 BOUTIQUE", "-1,00")]),
    ).lines;

    expect(line!.purchaseDate).toBe("2025-12-30");
  });

  test("écarte une autre devise et un montant nul", () => {
    const statement = parse(
      sgFile([
        sgLine("25/03/2026", "ACHAT EN DOLLARS", "-4,00", "USD"),
        sgLine("25/03/2026", "REGULARISATION", "0,00"),
        sgLine("25/03/2026", "COTISATION", "-2,45", " eur "),
      ]),
    );

    expect(statement.skipped).toEqual([
      { reason: "OTHER_CURRENCY", date: "2026-03-25", label: "ACHAT EN DOLLARS", amount: -400 },
      { reason: "ZERO_AMOUNT", date: "2026-03-25", label: "REGULARISATION", amount: 0 },
    ]);
    expect(statement.lines).toHaveLength(1);
  });

  test("avertit quand le nombre d'opérations annoncé n'est pas celui du fichier", () => {
    const { warnings } = parse(sgFile([sgLine("25/03/2026", "COTISATION", "-2,45")], 3));

    expect(warnings).toEqual([
      "Opérations annoncées par le relevé : 3, trouvées : 1. Vérifiez que le fichier est complet avant de valider.",
    ]);
  });

  test.each([
    ["sans ligne de compte", []],
    ["avec une ligne de compte sans nombre", ["00000000000;01/03/2026"]],
    ["avec un nombre illisible", ["00000000000;01/03/2026;30/03/2026;?"]],
  ])("n'avertit de rien %s", (_, preamble) => {
    const text = [...preamble, SG_HEADER, sgLine("25/03/2026", "COTISATION", "-2,45")].join("\n");

    expect(parse(text).warnings).toEqual([]);
  });

  test("reconnaît le fichier dans l'ancien encodage Windows et avec une apostrophe courbe", () => {
    const windows = Buffer.from(sgFile([sgLine("25/03/2026", "PRELEVEMENT", "-1,00")]), "latin1");
    const curly = sgFile([sgLine("25/03/2026", "PRELEVEMENT", "-1,00")]).replaceAll("'", "’");

    expect(parse(decodeStatement(windows)).source).toBe("SG_CSV");
    expect(parse(curly).source).toBe("SG_CSV");
  });

  test.each([
    [sgLine("25 mars", "A", "1,00"), "Ligne 4 : date illisible."],
    [sgLine("25/03/2026", "A", "gratuit"), "Ligne 4 : montant illisible."],
    ["25/03/2026;A;B", "Ligne 4 : montant illisible."],
    // Un « ; » non protégé décalerait les colonnes : tout s'arrête.
    ["25/03/2026;A;B;C;-1,00;EUR", "Ligne 4 : montant illisible."],
    ["x", "Ligne 4 : date illisible."],
  ])("arrête tout sur une ligne illisible (%s)", (line, message) => {
    expect(() => parse(sgFile([line]))).toThrow(message);
  });

  test.each([
    ["aux colonnes différentes", SG_HEADER.replace(";Devise", ";Solde")],
    ["incomplet", SG_HEADER.replace(";Montant de l'opération;Devise", "")],
  ])("ne reconnaît pas un tableau %s", (_, header) => {
    const text = [header, "25/03/2026;A;B;1,00;EUR"].join("\n");

    expect(() => parse(text)).toThrow("Format non reconnu.");
  });

  test("produit des lignes que le serveur accepte", () => {
    const { source, lines } = parse(sgFile([sgLine("25/03/2026", purchase, "-7,77")]));

    expect(importRequestSchema.safeParse({ accountId: "c1", source, lines }).success).toBe(true);
  });
});

describe("OFX et QFX", () => {
  test("lit un fichier SGML : identifiant, date, montant, nom et mémo", () => {
    const statement = parse(
      ofx(
        [
          ofxEntry(
            "<TRNTYPE>DEBIT\n<DTPOSTED>20260317120000.000[+1:CET]\n<DTUSER>20260313\n<TRNAMT>-5,99\n<FITID>ID-1\n<NAME>JEUX &amp; CO\n<MEMO>CARTE &#233;t&#xE9; &inconnu; &#99999999;",
          ),
          // Sans balise de fin : l'opération s'arrête à la fin de la liste.
          "<STMTTRN>\n<DTPOSTED>20260318\n<TRNAMT>+12.5\n<FITID>ID-2\n<NAME>CARTE 16/03/26 AVOIR\n<MEMO>CARTE 16/03/26 AVOIR",
        ].join("\n"),
      ),
    );

    expect(statement.source).toBe("OFX");
    expect(statement.lines).toEqual([
      {
        date: "2026-03-17",
        purchaseDate: "2026-03-13",
        amount: -599,
        label: "JEUX & CO CARTE été &inconnu; &#99999999;",
        bankId: "ID-1",
        stamp: null,
      },
      {
        date: "2026-03-18",
        purchaseDate: "2026-03-16",
        amount: 1250,
        label: "CARTE 16/03/26 AVOIR",
        bankId: "ID-2",
        stamp: null,
      },
    ]);
  });

  test("lit un fichier XML dont les balises sont fermées, sans devise déclarée", () => {
    const { lines } = parse(
      ofx(
        "<STMTTRN><DTPOSTED>20260317</DTPOSTED><TRNAMT>-1.00</TRNAMT><FITID>X</FITID><MEMO>Café &lt;1&gt; &quot;a&quot; &apos;b&apos;&nbsp;</MEMO></STMTTRN>",
        "",
      ),
    );

    expect(lines[0]).toMatchObject({ label: "Café <1> \"a\" 'b'", bankId: "X" });
  });

  test("écarte les montants nuls et les autres devises", () => {
    const entry = (amount: string) =>
      ofxEntry(`<DTPOSTED>20260317\n<TRNAMT>${amount}\n<FITID>${amount}\n<NAME>A`);

    expect(parse(ofx(entry("0.00") + entry("1.00"))).skipped).toEqual([
      expect.objectContaining({ reason: "ZERO_AMOUNT" }),
    ]);
    expect(() => parse(ofx(entry("1.00"), "<CURDEF>USD"))).toThrow(
      "Aucune opération à importer dans ce fichier.",
    );
  });

  test("lit les opérations d'un fichier réduit à leurs balises", () => {
    const text = `<OFX>${ofxEntry("<DTPOSTED>20260317<TRNAMT>1.00<FITID>a")}</OFX>`;

    expect(parse(text).lines).toHaveLength(1);
  });

  test("refuse un fichier qui réunit plusieurs comptes", () => {
    const text = "<OFX><STMTRS></STMTRS><CCSTMTRS></CCSTMTRS></OFX>";

    expect(() => parse(text)).toThrow("Ce fichier contient plusieurs comptes");
  });

  test.each([
    ["<TRNAMT>1.00\n<FITID>a", "date"],
    ["<DTPOSTED>hier\n<TRNAMT>1.00\n<FITID>a", "date"],
    ["<DTPOSTED>20260317\n<FITID>a", "montant"],
    ["<DTPOSTED>20260317\n<TRNAMT>1.00", "identifiant bancaire (FITID)"],
    [`<DTPOSTED>20260317\n<TRNAMT>1.00\n<FITID>${"a".repeat(256)}`, "identifiant bancaire (FITID)"],
  ])("arrête tout sur une opération incomplète (%s)", (fields, what) => {
    expect(() => parse(ofx(ofxEntry(fields)))).toThrow(`Opération 1 : ${what} illisible.`);
  });
});

describe("lecture d'un fichier", () => {
  const content = lbp('10/03/2026;"Dépôt été";1,00');
  /** Encode un texte comme les anciens exports Windows : un octet par caractère. */
  const latin1 = (text: string) => Uint8Array.from(text, (char) => char.charCodeAt(0));

  test("accepte l'UTF-8 comme l'ancien encodage Windows", () => {
    expect(decodeStatement(new TextEncoder().encode(content))).toBe(content);
    expect(decodeStatement(latin1(content))).toBe(content);
    // La marque d'ordre des octets disparaît au décodage.
    expect(decodeStatement(new Uint8Array([0xef, 0xbb, 0xbf, 0x61]))).toBe("a");
  });

  test("lit un fichier choisi, quelle que soit la casse de son extension", async () => {
    const file = new File([latin1(content)], "RELEVE.CSV");

    const statement = await readStatementFile(file, "EUR");

    expect(statement.lines[0]?.label).toBe("Dépôt été");
  });

  test.each([
    ["releve.xlsx", "Les classeurs Excel ne sont pas pris en charge : exportez en CSV."],
    ["releve.xls", "Les classeurs Excel ne sont pas pris en charge : exportez en CSV."],
    ["releve.pdf", "Choisissez un fichier .csv, .ofx ou .qfx."],
  ])("refuse « %s »", async (name, message) => {
    await expect(readStatementFile(new File(["x"], name), "EUR")).rejects.toThrow(message);
  });

  test("refuse un fichier trop lourd sans le lire", async () => {
    const file = new File([new Uint8Array(MAX_FILE_BYTES + 1)], "gros.csv");

    await expect(readStatementFile(file, "EUR")).rejects.toThrow("dépasse 3 Mo");
  });

  test.each(["", "a,b,c\n1,2,3", "Date Opération;autre\n1;2"])(
    "refuse un format inconnu (%j)",
    (text) => {
      expect(() => parse(text)).toThrow(StatementError);
      expect(() => parse(text)).toThrow("Format non reconnu.");
    },
  );

  test("demande de découper un relevé trop long", () => {
    const lines = Array.from({ length: MAX_IMPORT_LINES + 1 }, () => "10/03/2026;A;1,00");

    expect(() => parse(lbp(...lines))).toThrow(
      `Ce relevé compte ${MAX_IMPORT_LINES + 1} opérations, au-delà de ${MAX_IMPORT_LINES}`,
    );
  });
});
