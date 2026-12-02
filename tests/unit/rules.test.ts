import { describe, expect, test } from "vitest";
import {
  hasDerivedType,
  importedType,
  normalizeForMatch,
  resolveOutcome,
  ruleMatches,
} from "@/lib/rules/matching";
import type { OutcomeRule } from "@/lib/rules/matching";
import { describeRetroactiveUpdate } from "@/lib/rules/messages";
import { joinPatterns, splitPatterns } from "@/lib/rules/patterns";
import { moveRuleSchema, ruleFormSchema } from "@/lib/validations/rule";

/** Transaction d'un compte « a1 » portant ce libellé. */
const target = (label: string) => ({ accountId: "a1", haystack: normalizeForMatch(label) });

/** Règle complétée avec des valeurs neutres. */
const rule = (change: Partial<OutcomeRule> & { needle: string }): OutcomeRule => ({
  accountId: null,
  tagId: null,
  replacementLabel: null,
  isTransfer: false,
  ...change,
});

describe("correspondance", () => {
  test.each([
    ["carrefour", "CARREFOUR CITY PARIS 09"],
    ["Carrefour City", "CARREFOUR   CITY PARIS"],
    ["péage", "PEAGE A6 FLEURY"],
    ["peage", "Péage A6"],
    ["free telecom", "PRLV SEPA FREE TELECOM 849302"],
  ])("« %s » reconnaît « %s »", (pattern, label) => {
    expect(ruleMatches(rule({ needle: normalizeForMatch(pattern) }), target(label))).toBe(true);
  });

  test("cherche le texte tel quel, jamais comme une expression régulière", () => {
    expect(ruleMatches(rule({ needle: "a.c" }), target("abc"))).toBe(false);
    expect(ruleMatches(rule({ needle: "(a+)+$" }), target("aaaa"))).toBe(false);
    expect(ruleMatches(rule({ needle: normalizeForMatch("(a+)+$") }), target("x (A+)+$"))).toBe(
      true,
    );
  });

  test("respecte le compte visé, et ignore un mot-clé vide", () => {
    expect(ruleMatches(rule({ needle: "uber", accountId: "a1" }), target("UBER"))).toBe(true);
    expect(ruleMatches(rule({ needle: "uber", accountId: "a2" }), target("UBER"))).toBe(false);
    expect(ruleMatches(rule({ needle: "" }), target("UBER"))).toBe(false);
  });
});

describe("résolution des conflits", () => {
  test("donne chaque action à la première règle qui la définit", () => {
    const rules = [
      rule({ needle: "free", replacementLabel: "Abonnement Free" }),
      rule({ needle: "autre", tagId: "t0" }),
      rule({ needle: "free", tagId: "t1", replacementLabel: "Ignoré" }),
      rule({ needle: "free", tagId: "t2" }),
    ];

    expect(resolveOutcome(rules, target("FREE MOBILE"))).toEqual({
      tagId: "t1",
      label: "Abonnement Free",
      isTransfer: false,
    });
  });

  test("fait un virement interne dès qu'une règle reconnue le demande, quel que soit son rang", () => {
    const rules = [
      rule({ needle: "fr76", tagId: "t1", replacementLabel: "Vers le livret" }),
      rule({ needle: "autre", isTransfer: true }),
      rule({ needle: "virement", isTransfer: true }),
      rule({ needle: "virement", tagId: "t9" }),
    ];

    expect(resolveOutcome(rules, target("VIREMENT FR76 0000"))).toEqual({
      tagId: "t1",
      label: "Vers le livret",
      isTransfer: true,
    });
    expect(resolveOutcome(rules, target("CARTE FR76")).isTransfer).toBe(false);
  });

  test("ne donne rien quand aucune règle ne correspond", () => {
    expect(resolveOutcome([rule({ needle: "uber", tagId: "t1" })], target("AUCHAN"))).toEqual({
      tagId: null,
      label: null,
      isTransfer: false,
    });
  });
});

describe("type d'une opération de relevé", () => {
  test.each([
    [-500, false, "EXPENSE"],
    [500, false, "INCOME"],
    [-500, true, "INTERNAL_TRANSFER"],
    [500, true, "INTERNAL_TRANSFER"],
  ])("pour %i centimes (virement : %s), est %s", (amount, isTransfer, expected) => {
    expect(importedType(amount, isTransfer)).toBe(expected);
  });

  test.each([
    ["CONFIRMED", false, true],
    ["CONFIRMED", true, false],
    // Le type d'une saisie, rapprochée ou non, a été choisi par la personne.
    ["MANUAL", false, false],
    ["RECONCILED", false, false],
  ])("statut %s, type choisi : %s → recalculé : %s", (status, isTypeLocked, expected) => {
    expect(hasDerivedType({ status, isTypeLocked })).toBe(expected);
  });
});

describe("confirmation", () => {
  test.each([
    [0, "Règle enregistrée — aucune transaction passée à mettre à jour."],
    [1, "Règle enregistrée — 1 transaction passée mise à jour."],
    [14, "Règle enregistrée — 14 transactions passées mises à jour."],
  ])("annonce %i transaction(s)", (count, expected) => {
    expect(describeRetroactiveUpdate("Règle enregistrée", count)).toBe(expected);
  });
});

describe("champs d'une règle", () => {
  const valid = { pattern: " Carrefour ", accountId: "", tagId: "t1", replacementLabel: "  " };

  test("traitent un champ vide comme une absence de valeur", () => {
    expect(ruleFormSchema.parse(valid)).toEqual({
      pattern: "Carrefour",
      accountId: null,
      tagId: "t1",
      replacementLabel: null,
      isTransfer: false,
    });
    expect(
      ruleFormSchema.parse({ ...valid, accountId: "a1", tagId: "", replacementLabel: " Free " }),
    ).toMatchObject({ accountId: "a1", tagId: null, replacementLabel: "Free" });
  });

  test.each([
    [{ pattern: "" }, "Indiquez un mot-clé."],
    [{ pattern: "a" }, "Le mot-clé doit compter au moins 2 caractères."],
    // Un accent combiné seul disparaît à la comparaison : il ne compte pas.
    [{ pattern: "é́" }, "Le mot-clé doit compter au moins 2 caractères."],
    [{ pattern: "a".repeat(101) }, "La saisie est limitée à 100 caractères."],
    [{ replacementLabel: "a".repeat(121) }, "La saisie est limitée à 120 caractères."],
    [
      { tagId: "" },
      "Choisissez au moins une action : un tag, un libellé de substitution ou le virement interne.",
    ],
    [{ tagId: "../x" }, "Identifiant invalide."],
    [{ accountId: "a b" }, "Identifiant invalide."],
  ])("refusent %o", (change, message) => {
    const result = ruleFormSchema.safeParse({ ...valid, ...change });

    expect(result.error?.issues[0]?.message).toBe(message);
  });

  test("acceptent plusieurs mots-clés, un par ligne, sans ligne vide ni doublon", () => {
    const parsed = ruleFormSchema.parse({
      ...valid,
      pattern: " McDo \r\n\n Burger King\nMCDO\nkfc ",
    });

    expect(parsed.pattern).toBe("McDo\nBurger King\nkfc");
  });

  test.each([
    ["mcdo\na", "Le mot-clé doit compter au moins 2 caractères."],
    [`mcdo\n${"a".repeat(101)}`, "La saisie est limitée à 100 caractères."],
    ["mcdo\nkf\tc", "La saisie contient un caractère non autorisé."],
    [" \n \n", "Indiquez un mot-clé."],
    [
      Array.from({ length: 21 }, (_, index) => `mot${index}`).join("\n"),
      "Une règle compte au plus 20 mots-clés.",
    ],
  ])("refusent les mots-clés %j", (pattern, message) => {
    const result = ruleFormSchema.safeParse({ ...valid, pattern });

    expect(result.error?.issues[0]?.message).toBe(message);
  });

  test("acceptent une règle qui ne fait que marquer un virement interne", () => {
    expect(ruleFormSchema.parse({ ...valid, tagId: "", isTransfer: "on" })).toMatchObject({
      tagId: null,
      replacementLabel: null,
      isTransfer: true,
    });
    // Une case décochée n'envoie rien.
    expect(ruleFormSchema.parse({ ...valid, isTransfer: null }).isTransfer).toBe(false);
  });

  test("n'acceptent que deux sens de déplacement", () => {
    expect(moveRuleSchema.safeParse({ ruleId: "r1", direction: "up" }).success).toBe(true);
    expect(moveRuleSchema.safeParse({ ruleId: "r1", direction: "top" }).success).toBe(false);
  });
});

describe("mots-clés d'une règle", () => {
  test("se lisent ligne par ligne et se rejoignent sans perte", () => {
    expect(splitPatterns(" mcdo\r\n\n burger king \nkfc")).toEqual(["mcdo", "burger king", "kfc"]);
    expect(splitPatterns("")).toEqual([]);
    expect(joinPatterns(["mcdo", "kfc"])).toBe("mcdo\nkfc");
    expect(splitPatterns(joinPatterns(["a b", "c"]))).toEqual(["a b", "c"]);
  });
});
