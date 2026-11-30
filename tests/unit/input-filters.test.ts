import { describe, expect, test } from "vitest";
import { filterAmount, filterHexColor, toggleSign } from "@/lib/input-filters";
import { parseAmountToCents } from "@/lib/money";

describe("filtre d'un montant", () => {
  test.each([
    ["", ""],
    ["7", "7"],
    ["12,", "12,"],
    ["12,5", "12,5"],
    ["12.50", "12,50"],
    [",", "0,"],
    [",5", "0,5"],
    ["21474836,47", "21474836,47"],
    ["1 234,56 €", "1234,56"],
    // Espaces insécables, comme dans un montant copié depuis un relevé.
    ["1 234,56 €", "1234,56"],
    ["+3,10", "3,10"],
    [" ", ""],
  ])("écrit « %s » sous la forme « %s »", (raw, written) => {
    expect(filterAmount(raw, false)).toBe(written);
    expect(filterAmount(raw, true)).toBe(written);
  });

  test.each([
    "abc",
    "12a",
    "1e3",
    "12,345",
    // Séparateurs de milliers : les réécrire changerait le montant.
    "1.234,56",
    "1,234.56",
    "1.234",
    "1,2,3",
    "123456789",
    "12-",
    "--5",
  ])("refuse « %s » en entier", (raw) => {
    expect(filterAmount(raw, false)).toBeNull();
    expect(filterAmount(raw, true)).toBeNull();
  });

  test.each([
    ["-", "-"],
    ["-,", "-0,"],
    ["-45,90 €", "-45,90"],
    // Signe moins typographique et tiret demi-cadratin.
    ["−45,90", "-45,90"],
    ["–45,90", "-45,90"],
  ])("n'admet « %s » que pour un montant signé", (raw, written) => {
    expect(filterAmount(raw, true)).toBe(written);
    expect(filterAmount(raw, false)).toBeNull();
  });

  test.each(["7", "12,", "12,5", "0,", "-0,5", "-12,", "21474836,47"])(
    "laisse un montant que le serveur sait lire : « %s »",
    (raw) => {
      expect(parseAmountToCents(filterAmount(raw, true)!)).not.toBeNull();
    },
  );

  test("ne change pas un montant resté avec sa virgule", () => {
    expect(parseAmountToCents("12,")).toBe(1200);
    expect(parseAmountToCents("-12,")).toBe(-1200);
  });
});

describe("signe d'un montant", () => {
  test.each([
    ["", "-"],
    ["-", ""],
    ["245,30", "-245,30"],
    ["-245,30", "245,30"],
  ])("fait passer « %s » à « %s »", (before, after) => {
    expect(toggleSign(before)).toBe(after);
  });
});

describe("filtre d'une couleur", () => {
  test.each([
    ["", ""],
    ["   ", ""],
    ["#", "#"],
    ["#10", "#10"],
    ["1085ec", "#1085ec"],
    [" #1085EC ", "#1085EC"],
  ])("écrit « %s » sous la forme « %s »", (raw, written) => {
    expect(filterHexColor(raw)).toBe(written);
  });

  test.each(["#1085ecf", "#xyz", "rouge", "##123456", "#12-456"])("refuse « %s »", (raw) => {
    expect(filterHexColor(raw)).toBeNull();
  });
});
