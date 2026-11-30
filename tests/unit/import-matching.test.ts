import { beforeAll, describe, expect, test } from "vitest";
import { MAX_IMPORT_LINES } from "@/lib/import/constants";
import { resolveDecisions } from "@/lib/import/decisions";
import { computeImportHashes } from "@/lib/import/fingerprint";
import type { ImportDecision } from "@/lib/import/preview";
import { reconcile } from "@/lib/import/reconcile";
import type { BankEntry, ManualEntry } from "@/lib/import/reconcile";
import { labelSimilarity } from "@/lib/import/similarity";
import type { ImportLine } from "@/lib/import/types";
import {
  describeImportError,
  importCommitSchema,
  importRequestSchema,
} from "@/lib/validations/import";
import { setTestEnv } from "../helpers/env";

beforeAll(() => setTestEnv());

/** Ligne de relevé inventée. */
const bank = (index: number, change: Partial<BankEntry> = {}): BankEntry => ({
  index,
  amount: -250,
  day: "2026-03-10",
  label: "ACHAT CB CAFE DU PORT",
  ...change,
});

/** Saisie manuelle inventée. */
const manual = (id: string, change: Partial<ManualEntry> = {}): ManualEntry => ({
  id,
  amount: -250,
  day: "2026-03-10",
  labels: ["Café"],
  ...change,
});

/** Résultat sous une forme facile à comparer. */
const run = (lines: BankEntry[], manuals: ManualEntry[]) => {
  const { merges, conflicts } = reconcile(lines, manuals);
  return { merges: Object.fromEntries(merges), conflicts: Object.fromEntries(conflicts) };
};

const NOTHING = { merges: {}, conflicts: {} };

describe("ressemblance des libellés", () => {
  test.each([
    ["Café du Port", "ACHAT CB CAFE DU PORT 10.03.26", 1],
    ["Carrefour", "ACHAT CB CARREFOURMARKE", 1],
    ["burgerking", "CARTE 10/03/26 BURGER KING 2 CB*0000", 1],
    ["Resto avec Inès", "CARTE RESTO DU COIN", 0.5],
    ["Courses", "ACHAT CB LAVERIE", 0],
    // Un mot court ne désigne pas ceux qu'il commence.
    ["bar", "CARTE BARBIER", 0],
    // Sans mot utile, rien ne permet de comparer.
    ["12,50 CB", "ACHAT CB 12", 0],
  ])("« %s » face à « %s »", (typed, label, expected) => {
    expect(labelSimilarity(typed, label)).toBe(expected);
  });
});

describe("rapprochement", () => {
  test("fusionne l'unique saisie du même montant, à trois jours près", () => {
    for (const day of ["2026-03-07", "2026-03-10", "2026-03-13"]) {
      expect(run([bank(0)], [manual("m", { day, labels: ["Sans rapport"] })])).toEqual({
        merges: { 0: "m" },
        conflicts: {},
      });
    }
  });

  test.each([
    { day: "2026-03-06" },
    { day: "2026-03-14" },
    { amount: -251 },
    // Le signe compte : une entrée ne confirme pas une dépense.
    { amount: 250 },
  ])("ignore une saisie qui ne remplit pas les critères (%o)", (change) => {
    expect(run([bank(0)], [manual("m", change)])).toEqual(NOTHING);
  });

  test("départage plusieurs saisies par la ressemblance", () => {
    const manuals = [
      manual("laverie", { labels: ["Laverie"] }),
      manual("cafe", { labels: ["Café du port"] }),
    ];

    expect(run([bank(0)], manuals)).toEqual({ merges: { 0: "cafe" }, conflicts: {} });
  });

  test("compare aussi le libellé de substitution, et accepte une saisie sans libellé lisible", () => {
    const manuals = [manual("vide", { labels: [] }), manual("b", { labels: ["x", "Café"] })];

    expect(run([bank(0)], manuals).merges).toEqual({ 0: "b" });
  });

  test("demande de trancher entre deux saisies aussi plausibles, la plus proche en tête", () => {
    const manuals = [manual("loin", { day: "2026-03-08" }), manual("proche")];

    expect(run([bank(0)], manuals)).toEqual({ merges: {}, conflicts: { 0: ["proche", "loin"] } });
  });

  test("demande de trancher quand aucune ressemblance n'est assez forte", () => {
    const manuals = [
      manual("a", { labels: ["Déjeuner café midi"] }),
      manual("b", { labels: ["Autre"] }),
    ];

    expect(run([bank(0)], manuals).conflicts).toEqual({ 0: ["a", "b"] });
  });

  test("ne se sert qu'une fois d'une saisie : deux lignes identiques sont à trancher", () => {
    expect(run([bank(0), bank(1)], [manual("m")])).toEqual({
      merges: {},
      conflicts: { 0: ["m"], 1: ["m"] },
    });
  });

  test("attribue une saisie à la ligne qui lui ressemble nettement, et crée l'autre", () => {
    const lines = [bank(0, { label: "ACHAT CB LAVERIE" }), bank(1)];

    expect(run(lines, [manual("m")])).toEqual({ merges: { 1: "m" }, conflicts: {} });
  });

  test("reprend le calcul après chaque fusion", () => {
    // La ligne 0 hésite tant que la saisie du port n'est pas attribuée à la ligne 1.
    const lines = [bank(0, { label: "ACHAT CB TABAC" }), bank(1)];
    const manuals = [manual("port", { labels: ["Café port"] }), manual("divers", { labels: ["?"] })];

    expect(run(lines, manuals)).toEqual({ merges: { 1: "port", 0: "divers" }, conflicts: {} });
  });

  test("laisse à trancher deux paires interchangeables", () => {
    expect(run([bank(0), bank(1)], [manual("a"), manual("b")]).conflicts).toEqual({
      0: ["a", "b"],
      1: ["a", "b"],
    });
  });
});

describe("choix reçus", () => {
  const assignment = {
    merges: new Map([[0, "auto"]]),
    conflicts: new Map([
      [1, ["a", "b"]],
      [2, ["a"]],
    ]),
  };
  const create = (index: number): ImportDecision => ({ index, action: "create" });
  const merge = (index: number, manualId: string): ImportDecision => ({
    index,
    action: "merge",
    manualId,
  });
  const resolve = (decisions: ImportDecision[]) => {
    const result = resolveDecisions(assignment, decisions);
    return result === null ? null : Object.fromEntries(result);
  };

  test("gardent les fusions automatiques et appliquent les arbitrages", () => {
    expect(resolve([merge(1, "b"), merge(2, "a")])).toEqual({ 0: "auto", 1: "b", 2: "a" });
    expect(resolve([create(1), create(2)])).toEqual({ 0: "auto" });
    expect(resolve([create(0), create(1), create(2)])).toEqual({});
  });

  test.each<[string, ImportDecision[]]>([
    ["un conflit non tranché", [create(1)]],
    ["une saisie utilisée deux fois", [merge(1, "a"), merge(2, "a")]],
    ["la saisie d'une fusion automatique réutilisée", [merge(1, "auto"), create(2)]],
    ["une saisie non proposée à la ligne", [merge(2, "b"), create(1)]],
    ["deux choix pour la même ligne", [create(1), create(1), create(2)]],
    ["un choix sur une ligne sans rapprochement", [create(1), create(2), create(9)]],
    ["une autre saisie imposée à une fusion", [merge(0, "a"), create(1), create(2)]],
  ])("refusent %s", (_case, decisions) => {
    expect(resolve(decisions)).toBeNull();
  });
});

/** Ligne lue d'un relevé inventé. */
const line = (change: Partial<ImportLine> = {}): ImportLine => ({
  date: "2026-03-10",
  purchaseDate: null,
  amount: -250,
  label: "CAFE",
  bankId: null,
  stamp: null,
  ...change,
});

describe("empreintes", () => {
  const hashes = (lines: ImportLine[], account = "a1") =>
    computeImportHashes(account, "LBP_CSV", lines);

  test("distinguent deux lignes identiques, et les retrouvent à l'import suivant", () => {
    const [first, second] = hashes([line(), line()]);

    expect(first).toMatch(/^[0-9a-f]{64}$/);
    expect(second).not.toBe(first);
    expect(hashes([line()])).toEqual([first]);
    expect(hashes([line(), line(), line()]).slice(0, 2)).toEqual([first, second]);
  });

  test("ne dépendent pas de la date d'achat, mais du compte, de la date, du montant et du libellé", () => {
    const [reference] = hashes([line()]);

    expect(hashes([line({ purchaseDate: "2026-03-09" })])).toEqual([reference]);
    for (const other of [
      hashes([line()], "a2")[0],
      hashes([line({ date: "2026-03-11" })])[0],
      hashes([line({ amount: -251 })])[0],
      hashes([line({ label: "THE" })])[0],
      computeImportHashes("a1", "BOURSOBANK_CSV", [line()])[0],
    ]) {
      expect(other).not.toBe(reference);
    }
  });

  test("suivent le FITID de la banque quand il existe", () => {
    const [reference] = hashes([line({ bankId: "F1" })]);

    expect(hashes([line({ bankId: "F1", label: "Libellé retouché", amount: -1 })])).toEqual([
      reference,
    ]);
    expect(hashes([line({ bankId: "F2" })])[0]).not.toBe(reference);
  });

  test("suivent l'horodatage et le solde pour Revolut", () => {
    const stamp = { completedAt: "2026-03-10 10:00:00", balance: 100 };
    const [reference] = hashes([line({ stamp })]);

    expect(hashes([line({ stamp, date: "2026-03-11" })])).toEqual([reference]);
    expect(hashes([line({ stamp: { ...stamp, balance: 90 } })])[0]).not.toBe(reference);
    expect(hashes([line({ stamp: { ...stamp, completedAt: "x" } })])[0]).not.toBe(reference);
  });
});

describe("contrôle des envois", () => {
  const request = { accountId: "a1", source: "LBP_CSV", lines: [line()] };
  const check = (change: Record<string, unknown>) =>
    importRequestSchema.safeParse({ ...request, lines: [{ ...line(), ...change }] });

  test("accepte un envoi conforme et écarte les champs inconnus", () => {
    const parsed = importRequestSchema.parse({
      ...request,
      userId: "intrus",
      lines: [{ ...line(), importHash: "choisi", tagId: "t1" }],
    });

    expect(parsed).toEqual(request);
  });

  test.each([
    { date: "2026-02-30" },
    { date: "1969-12-31" },
    { date: "2999-01-01" },
    { purchaseDate: "2026-03-11" },
    { purchaseDate: "2026-01-01" },
    { purchaseDate: "hier" },
    { amount: 0 },
    { amount: 1.5 },
    { amount: 2_147_483_648 },
    { amount: "250" },
    { label: "" },
    { label: "a".repeat(301) },
    { label: "a\u0000" },
    { bankId: "" },
    { bankId: "a".repeat(256) },
    { stamp: { completedAt: "<script>", balance: 0 } },
    { stamp: { completedAt: "2026-03-10 10:00:00", balance: 0.5 } },
  ])("refuse une ligne invalide (%o) en la désignant", (change) => {
    const result = check(change);

    expect(result.success).toBe(false);
    expect(describeImportError(result.error!)).toBe(
      "Relevé refusé : l'opération 1 contient une valeur invalide.",
    );
  });

  test("borne le nombre de lignes", () => {
    for (const lines of [[], Array.from({ length: MAX_IMPORT_LINES + 1 }, () => line())]) {
      const { error } = importRequestSchema.safeParse({ ...request, lines });

      expect(describeImportError(error!)).toContain(`de 1 à ${MAX_IMPORT_LINES} opérations`);
    }
  });

  test.each([{ accountId: "../x" }, { source: "XLSX" }])("refuse %o", (change) => {
    const { error } = importRequestSchema.safeParse({ ...request, ...change });

    expect(describeImportError(error!)).toContain("Demande d'import invalide");
  });

  test("exige une signature et des choix bien formés pour valider", () => {
    const commit = { ...request, digest: "a".repeat(64), decisions: [] };

    expect(importCommitSchema.safeParse(commit).success).toBe(true);
    for (const change of [
      { digest: "abc" },
      { decisions: [{ index: -1, action: "create" }] },
      { decisions: [{ index: 0, action: "supprimer" }] },
      { decisions: [{ index: 0, action: "merge" }] },
    ]) {
      expect(importCommitSchema.safeParse({ ...commit, ...change }).success).toBe(false);
    }
  });
});
