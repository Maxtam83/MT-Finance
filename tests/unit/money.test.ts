import { describe, expect, test } from "vitest";
import { getAccountScopeLabel } from "@/lib/accounts/labels";
import { todayIsoDay } from "@/lib/format";
import { formatCents, formatCentsForInput, MAX_AMOUNT_CENTS, parseAmountToCents } from "@/lib/money";
import { accountFormSchema } from "@/lib/validations/account";

/** Remplace les espaces insécables du format français par des espaces simples. */
const plain = (text: string) => text.replace(/\s/g, " ");

describe("saisie d'un montant", () => {
  test.each([
    ["0", 0],
    ["12", 1200],
    ["12,5", 1250],
    ["12.05", 1205],
    ["0,07", 7],
    ["1 234,56 €", 123456],
    ["1 234 567,89", 123456789],
    ["+3,10", 310],
    ["-45,90", -4590],
    ["-0,00", 0],
    ["21474836,47", MAX_AMOUNT_CENTS],
  ])("convertit « %s » en centimes sans perte", (input, cents) => {
    expect(parseAmountToCents(input)).toBe(cents);
    expect(Object.is(parseAmountToCents(input), -0)).toBe(false);
  });

  test.each([
    "",
    "abc",
    "12,345",
    "1.234,56",
    "1,2,3",
    "--5",
    "1e3",
    "Infinity",
    "21474836,48",
    "99999999999",
  ])("refuse « %s »", (input) => {
    expect(parseAmountToCents(input)).toBeNull();
  });
});

describe("affichage d'un montant", () => {
  test("écrit les euros à la française", () => {
    expect(plain(formatCents(123456))).toBe("1 234,56 €");
    expect(plain(formatCents(-5))).toBe("-0,05 €");
  });

  test.each([
    [0, "0,00"],
    [7, "0,07"],
    [123456, "1234,56"],
    [-4590, "-45,90"],
    [-7, "-0,07"],
  ])("préremplit %i et le relit à l'identique", (cents, text) => {
    expect(formatCentsForInput(cents)).toBe(text);
    expect(parseAmountToCents(text)).toBe(cents);
  });
});

describe("jour courant", () => {
  test("suit le fuseau de Paris", () => {
    expect(todayIsoDay(new Date("2026-11-29T23:30:00Z"))).toBe("2026-11-30");
    expect(todayIsoDay(new Date("2026-06-30T21:59:00Z"))).toBe("2026-06-30");
  });
});

describe("champs d'un compte", () => {
  const valid = {
    name: "  Boursobank Courant ",
    type: "CHECKING",
    scope: "PERSONAL",
    initialBalance: "1 000,50",
    initialBalanceDate: "2026-01-15",
  };

  test("sont nettoyés et convertis dans les unités de la base", () => {
    expect(accountFormSchema.parse(valid)).toEqual({
      name: "Boursobank Courant",
      type: "CHECKING",
      scope: "PERSONAL",
      initialBalance: 100050,
      initialBalanceDate: new Date("2026-01-15T00:00:00Z"),
    });
  });

  test.each(["PEA", "PEE", "CRYPTO"])("laissent le solde facultatif pour %s", (type) => {
    expect(accountFormSchema.parse({ ...valid, type, initialBalance: "" }).initialBalance).toBe(0);
  });

  test.each(["CHECKING", "PRO", "SAVINGS"])("exigent le solde pour %s", (type) => {
    const result = accountFormSchema.safeParse({ ...valid, type, initialBalance: " " });

    expect(result.error?.issues[0]?.message).toBe(
      "Le solde initial est obligatoire pour ce type de compte.",
    );
  });

  test.each([
    [{ name: "" }, "Donnez un nom au compte."],
    [{ name: "a".repeat(81) }, "La saisie est limitée à 80 caractères."],
    [{ name: "a\nb" }, "La saisie contient un caractère non autorisé."],
    [{ type: "LIVRET" }, "Choisissez un type de compte."],
    [{ scope: "AUTRE" }, "Choisissez un périmètre."],
    [{ initialBalance: null }, "Indiquez le solde initial."],
    [{ initialBalance: "beaucoup" }, "Solde initial illisible ou trop grand. Exemple : 1 234,56"],
    [{ initialBalanceDate: "2026-02-30" }, "Indiquez une date de départ valide."],
    [{ initialBalanceDate: "1969-12-31" }, "La date de départ est trop ancienne."],
    [{ initialBalanceDate: "2999-01-01" }, "La date de départ ne peut pas être dans le futur."],
  ])("refusent %o", (change, message) => {
    const result = accountFormSchema.safeParse({ ...valid, ...change });

    expect(result.error?.issues[0]?.message).toBe(message);
  });

  test("nomment le périmètre, personnel par défaut", () => {
    expect(getAccountScopeLabel("PRO")).toBe("Professionnel");
    expect(getAccountScopeLabel("PERSONAL")).toBe("Personnel");
  });
});
