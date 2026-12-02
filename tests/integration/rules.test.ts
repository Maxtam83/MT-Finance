import { afterAll, beforeAll, beforeEach, describe, expect, test, vi } from "vitest";
import { initialActionState } from "@/actions/action-state";
import { createTestDatabase } from "../helpers/database";
import {
  formData,
  nextHeadersMock,
  nextNavigationMock,
  RedirectSignal,
  requestState,
} from "../helpers/next";
import { createPeople } from "../helpers/people";
import type { Person } from "../helpers/people";

const revalidatePath = vi.hoisted(() => vi.fn());
vi.mock("next/headers", () => nextHeadersMock);
vi.mock("next/navigation", () => nextNavigationMock);
vi.mock("next/cache", () => ({ revalidatePath }));

const database = await createTestDatabase();
const { auth } = await import("@/lib/auth/server");
const { decrypt, encrypt } = await import("@/lib/crypto");
const { prisma } = await import("@/lib/prisma");
const actions = await import("@/actions/rules");
const { listRuleAccounts, listRules } = await import("@/lib/rules/queries");
const { READ_BATCH_SIZE, reapplyRules } = await import("@/lib/rules/engine");

let people: Record<"alice" | "mallory", Person>;

/** Champs d'une règle, complétés avec des valeurs vides. */
const fields = (change: Record<string, string>) => ({
  pattern: "carrefour",
  accountId: "",
  tagId: "",
  replacementLabel: "",
  ...change,
});

/** Appelle une action de règle avec les champs donnés. */
const run = (name: keyof typeof actions, data: Record<string, string>) =>
  actions[name](initialActionState, formData(data));

/** Crée une règle par l'action, avec la session en cours. */
const create = (change: Record<string, string>) => run("createRule", fields(change));

/** Identifiants des règles d'une personne, dans l'ordre d'application. */
const ruleIds = async (who: "alice" | "mallory" = "alice") =>
  (await listRules(people[who].id)).map((rule) => rule.id);

/** Compte appartenant à alice, ou à la personne désignée. */
const addAccount = (id: string, who: "alice" | "mallory" = "alice") =>
  prisma.account.create({
    data: {
      id,
      name: encrypt(`Compte ${id}`),
      type: "CHECKING",
      scope: "PERSONAL",
      members: { create: { userId: people[who].id, role: "OWNER" } },
    },
  });

/** Transforme le compte en compte joint d'alice et mallory. */
const share = async (accountId: string, referent: "alice" | "mallory") => {
  await prisma.accountMember.create({
    data: { accountId, userId: people.mallory.id, role: "MEMBER" },
  });
  await prisma.account.update({
    where: { id: accountId },
    data: { tagOwnerId: people[referent].id },
  });
};

let sequence = 0;

/** Ajoute une transaction et renvoie son identifiant. */
const addTransaction = async (
  accountId: string,
  label: string,
  extra: { isManualEdit?: boolean; tagId?: string; customLabel?: string; rawLabel?: string } = {},
) => {
  sequence += 1;
  const { id } = await prisma.transaction.create({
    data: {
      id: `tx${String(sequence).padStart(5, "0")}`,
      accountId,
      amount: -100,
      date: new Date(),
      type: "EXPENSE",
      status: "CONFIRMED",
      rawLabel: encrypt(label),
      ...extra,
    },
  });
  return id;
};

/** Tag et libellé de substitution d'une transaction, déchiffrés. */
const read = async (id: string) => {
  const { tagId, customLabel } = await prisma.transaction.findUniqueOrThrow({ where: { id } });
  return { tagId, label: customLabel === null ? null : decrypt(customLabel) };
};

const NOTHING = { tagId: null, label: null };

beforeAll(async () => {
  people = await createPeople(auth, prisma);
});

beforeEach(async () => {
  requestState.cookie = people.alice.cookie;
  revalidatePath.mockClear();
  await prisma.rule.deleteMany();
  await prisma.account.deleteMany();
  await prisma.tag.deleteMany();
  for (const [id, who] of [
    ["courses", "alice"],
    ["loisirs", "alice"],
    ["pro", "alice"],
    ["secret", "mallory"],
  ] as const) {
    await prisma.tag.create({
      data: { id, name: id, color: "#000000", nature: "ESSENTIAL", userId: people[who].id },
    });
  }
  await addAccount("perso");
  await addAccount("activite");
  await addAccount("chez-mallory", "mallory");
});

afterAll(async () => {
  vi.unstubAllGlobals();
  await prisma.$disconnect();
  await database.remove();
});

describe("création d'une règle", () => {
  test("chiffre la règle et catégorise aussitôt les transactions passées", async () => {
    const city = await addTransaction("perso", "CARREFOUR CITY PARIS 09");
    const market = await addTransaction("activite", "Carrefour Market");
    const other = await addTransaction("perso", "AUCHAN");

    expect(await create({ tagId: "courses", replacementLabel: "Courses" })).toEqual({
      status: "success",
      message: "Règle enregistrée — 2 transactions passées mises à jour.",
    });

    const expected = { tagId: "courses", label: "Courses" };
    expect(await read(city)).toEqual(expected);
    expect(await read(market)).toEqual(expected);
    expect(await read(other)).toEqual(NOTHING);
    const [stored] = await prisma.rule.findMany();
    expect(stored?.pattern).not.toContain("carrefour");
    expect(stored?.replacementLabel).not.toContain("Courses");
    expect(stored).toMatchObject({ priority: 1, userId: people.alice.id });
    expect(revalidatePath).toHaveBeenCalledWith("/regles-tags");
  });

  test("reconnaît chacun des mots-clés d'une même règle", async () => {
    const mcdo = await addTransaction("perso", "CB MCDONALDS PARIS");
    const king = await addTransaction("perso", "CB BURGER KING LYON");
    const kfc = await addTransaction("perso", "CB KFC NICE");
    const other = await addTransaction("perso", "CB CARREFOUR");

    expect(
      await create({ pattern: "mcdonalds\nburger king\nkfc", tagId: "loisirs" }),
    ).toMatchObject({ message: "Règle enregistrée — 3 transactions passées mises à jour." });

    expect((await read(mcdo)).tagId).toBe("loisirs");
    expect((await read(king)).tagId).toBe("loisirs");
    expect((await read(kfc)).tagId).toBe("loisirs");
    expect(await read(other)).toEqual(NOTHING);
    const [summary] = await listRules(people.alice.id);
    expect(summary?.pattern).toBe("mcdonalds\nburger king\nkfc");
  });

  test("retire l'effet d'un mot-clé supprimé de la règle", async () => {
    const kept = await addTransaction("perso", "CB KFC NICE");
    const dropped = await addTransaction("perso", "CB BURGER KING LYON");
    await create({ pattern: "kfc\nburger king", tagId: "loisirs" });
    const [ruleId = ""] = await ruleIds();

    await run("updateRule", { ...fields({ pattern: "kfc", tagId: "loisirs" }), ruleId });

    expect((await read(kept)).tagId).toBe("loisirs");
    expect(await read(dropped)).toEqual(NOTHING);
  });

  test("ne recalcule rien pour une règle sans mot-clé lisible", async () => {
    expect(await reapplyRules(people.alice.id, [{ pattern: " \n ", accountId: null }])).toBe(0);
  });

  test("chiffre différemment deux libellés identiques et garde le libellé bancaire", async () => {
    const first = await addTransaction("perso", "PRLV SEPA FREE TELECOM 849302");
    const second = await addTransaction("perso", "PRLV SEPA FREE TELECOM 849303");

    await create({ pattern: "free telecom", replacementLabel: "Abonnement Free" });

    const rows = await prisma.transaction.findMany({
      where: { id: { in: [first, second] } },
      orderBy: { id: "asc" },
    });
    expect(rows[0]?.customLabel).not.toBe(rows[1]?.customLabel);
    expect(decrypt(rows[0]?.rawLabel ?? "")).toBe("PRLV SEPA FREE TELECOM 849302");
    expect(await read(first)).toEqual({ tagId: null, label: "Abonnement Free" });
  });

  test("ne touche jamais une transaction corrigée à la main", async () => {
    const corrected = await addTransaction("perso", "CARREFOUR", {
      isManualEdit: true,
      tagId: "loisirs",
      customLabel: encrypt("Cadeau"),
    });
    await addTransaction("perso", "CARREFOUR");

    expect(await create({ tagId: "courses" })).toMatchObject({
      message: "Règle enregistrée — 1 transaction passée mise à jour.",
    });

    expect(await read(corrected)).toEqual({ tagId: "loisirs", label: "Cadeau" });
  });

  test("restreint la règle au compte visé", async () => {
    const business = await addTransaction("activite", "UBER TRIP");
    const private_ = await addTransaction("perso", "UBER TRIP");

    await create({ pattern: "uber", accountId: "activite", tagId: "pro" });
    await create({ pattern: "uber", accountId: "perso", tagId: "loisirs" });

    expect(await read(business)).toMatchObject({ tagId: "pro" });
    expect(await read(private_)).toMatchObject({ tagId: "loisirs" });
  });

  test("combine les actions, la règle la plus haute l'emportant sur un conflit", async () => {
    const operation = await addTransaction("perso", "FREE MOBILE");

    await create({ pattern: "free", replacementLabel: "Abonnement Free" });
    await create({ pattern: "mobile", tagId: "courses", replacementLabel: "Ignoré" });
    await create({ pattern: "free mobile", tagId: "loisirs" });

    expect(await read(operation)).toEqual({ tagId: "courses", label: "Abonnement Free" });
    expect((await listRules(people.alice.id)).map((rule) => rule.pattern)).toEqual([
      "free",
      "mobile",
      "free mobile",
    ]);
  });

  test("applique aussi la règle aux comptes archivés", async () => {
    await prisma.account.update({ where: { id: "perso" }, data: { isActive: false } });
    const operation = await addTransaction("perso", "CARREFOUR");

    await create({ tagId: "courses" });

    expect(await read(operation)).toMatchObject({ tagId: "courses" });
  });

  test("traite plus de transactions qu'un lot de lecture n'en contient", async () => {
    const total = READ_BATCH_SIZE + 1;
    await prisma.transaction.createMany({
      data: Array.from({ length: total }, (_, index) => ({
        accountId: "perso",
        amount: -1,
        date: new Date(),
        type: "EXPENSE",
        status: "CONFIRMED",
        rawLabel: encrypt(`CARREFOUR ${index}`),
      })),
    });

    expect(await create({ tagId: "courses" })).toMatchObject({
      message: `Règle enregistrée — ${total} transactions passées mises à jour.`,
    });
    expect(await prisma.transaction.count({ where: { tagId: "courses" } })).toBe(total);
  });
});

describe("modification et suppression", () => {
  test("recalcule ce qu'un mot-clé trop large avait catégorisé", async () => {
    const groceries = await addTransaction("perso", "CARREFOUR");
    const card = await addTransaction("perso", "CARTE RETRAIT");
    await create({ pattern: "car", tagId: "courses", replacementLabel: "Courses" });
    const [ruleId = ""] = await ruleIds();

    expect(
      await run("updateRule", {
        ...fields({ tagId: "courses", replacementLabel: "Courses" }),
        ruleId,
      }),
    ).toEqual({
      status: "success",
      message: "Règle enregistrée — 1 transaction passée mise à jour.",
    });

    expect(await read(card)).toEqual(NOTHING);
    expect(await read(groceries)).toEqual({ tagId: "courses", label: "Courses" });
  });

  test("ne compte rien quand rien ne change", async () => {
    await addTransaction("perso", "CARREFOUR");
    await create({ tagId: "courses", replacementLabel: "Courses" });
    const [ruleId = ""] = await ruleIds();

    expect(
      await run("updateRule", {
        ...fields({ tagId: "courses", replacementLabel: "Courses" }),
        ruleId,
      }),
    ).toMatchObject({ message: "Règle enregistrée — aucune transaction passée à mettre à jour." });
  });

  test("change le tag sans réécrire un libellé inchangé", async () => {
    const operation = await addTransaction("perso", "CARREFOUR");
    await create({ tagId: "courses", replacementLabel: "Courses" });
    const before = await prisma.transaction.findUniqueOrThrow({ where: { id: operation } });
    const [ruleId = ""] = await ruleIds();

    await run("updateRule", {
      ...fields({ tagId: "loisirs", replacementLabel: "Courses" }),
      ruleId,
    });

    const after = await prisma.transaction.findUniqueOrThrow({ where: { id: operation } });
    expect(after.tagId).toBe("loisirs");
    expect(after.customLabel).toBe(before.customLabel);
  });

  test("à la suppression, laisse la place aux autres règles, sinon efface", async () => {
    const both = await addTransaction("perso", "CARREFOUR CITY");
    const single = await addTransaction("perso", "CARREFOUR MARKET");
    await create({ pattern: "carrefour", tagId: "courses", replacementLabel: "Courses" });
    await create({ pattern: "city", tagId: "loisirs" });
    const [first = ""] = await ruleIds();

    expect(await run("deleteRule", { ruleId: first })).toEqual({
      status: "success",
      message: "Règle supprimée — 2 transactions passées mises à jour.",
    });

    expect(await read(both)).toEqual({ tagId: "loisirs", label: null });
    expect(await read(single)).toEqual(NOTHING);
  });

  test("garde les corrections manuelles à la suppression", async () => {
    await create({ tagId: "courses" });
    const corrected = await addTransaction("perso", "CARREFOUR", {
      isManualEdit: true,
      tagId: "courses",
    });
    const [ruleId = ""] = await ruleIds();

    await run("deleteRule", { ruleId });

    expect(await read(corrected)).toMatchObject({ tagId: "courses" });
  });
});

describe("priorité", () => {
  beforeEach(async () => {
    await create({ pattern: "uber", tagId: "pro" });
    await create({ pattern: "uber eats", tagId: "loisirs" });
    await create({ pattern: "sncf", tagId: "courses" });
  });

  test("réordonne, renumérote et recalcule les transactions disputées", async () => {
    const meal = await addTransaction("perso", "UBER EATS");
    await reapplyRules(people.alice.id, [{ pattern: "uber", accountId: null }]);
    expect(await read(meal)).toMatchObject({ tagId: "pro" });
    // Des priorités à trous, comme après une suppression.
    await prisma.rule.updateMany({ data: { priority: { multiply: 10 } } });
    const [, second = ""] = await ruleIds();

    expect(await run("moveRule", { ruleId: second, direction: "up" })).toEqual({
      status: "success",
      message: "Priorité mise à jour — 1 transaction passée mise à jour.",
    });

    expect(await read(meal)).toMatchObject({ tagId: "loisirs" });
    const rules = await prisma.rule.findMany({ orderBy: { priority: "asc" } });
    expect(rules.map((rule) => rule.priority)).toEqual([1, 2, 3]);
    expect(rules[0]?.id).toBe(second);
  });

  test("descend une règle sans réécrire les priorités inchangées", async () => {
    const [first = "", second = "", third = ""] = await ruleIds();

    await run("moveRule", { ruleId: first, direction: "down" });

    expect(await ruleIds()).toEqual([second, first, third]);
  });

  test.each([
    [0, "up"],
    [2, "down"],
  ])("refuse de pousser la règle %i hors de la liste", async (index, direction) => {
    const ids = await ruleIds();

    expect(await run("moveRule", { ruleId: ids[index] ?? "", direction })).toEqual({
      status: "error",
      message: "Cette règle ne peut pas aller plus loin dans ce sens.",
    });
    expect(await ruleIds()).toEqual(ids);
  });

  test("envoie une règle plusieurs rangs plus bas et recalcule ce qu'elle disputait", async () => {
    const meal = await addTransaction("perso", "UBER EATS");
    await reapplyRules(people.alice.id, [{ pattern: "uber", accountId: null }]);
    expect(await read(meal)).toMatchObject({ tagId: "pro" });
    const [first = "", second = "", third = ""] = await ruleIds();

    expect(await run("moveRuleTo", { ruleId: first, position: "3" })).toEqual({
      status: "success",
      message: "Priorité mise à jour — 1 transaction passée mise à jour.",
    });

    expect(await ruleIds()).toEqual([second, third, first]);
    expect(await read(meal)).toMatchObject({ tagId: "loisirs" });
    const rules = await prisma.rule.findMany({ orderBy: { priority: "asc" } });
    expect(rules.map((rule) => rule.priority)).toEqual([1, 2, 3]);
    expect(revalidatePath).toHaveBeenLastCalledWith("/regles-tags");
  });

  test("remonte la dernière règle en tête", async () => {
    const [first = "", second = "", third = ""] = await ruleIds();

    await run("moveRuleTo", { ruleId: third, position: "1" });

    expect(await ruleIds()).toEqual([third, first, second]);
  });

  test("n'écrit rien quand la règle est déjà au rang demandé", async () => {
    await prisma.rule.updateMany({ data: { priority: { multiply: 10 } } });
    const before = await prisma.rule.findMany({ orderBy: { priority: "asc" } });

    expect(await run("moveRuleTo", { ruleId: before[1]?.id ?? "", position: "2" })).toEqual({
      status: "success",
      message: "La règle est déjà à ce rang.",
    });

    expect(await prisma.rule.findMany({ orderBy: { priority: "asc" } })).toEqual(before);
  });

  test("refuse un rang qui n'existe plus", async () => {
    const ids = await ruleIds();

    expect(await run("moveRuleTo", { ruleId: ids[0] ?? "", position: "4" })).toEqual({
      status: "error",
      message: "Ce rang n'existe plus : la liste a changé.",
    });

    expect(await ruleIds()).toEqual(ids);
  });

  test.each(["", "0", "-1", "1.5", "deux"])("refuse le rang « %s »", async (position) => {
    const ids = await ruleIds();

    expect(await run("moveRuleTo", { ruleId: ids[1] ?? "", position })).toEqual({
      status: "error",
      message: "Rang inconnu.",
    });

    expect(await ruleIds()).toEqual(ids);
  });
});

describe("compte joint", () => {
  test.each([
    ["alice" as const, "mallory" as const],
    ["mallory" as const, "alice" as const],
  ])("n'applique que les règles du référent (%s)", async (referent, other) => {
    await addAccount("commun");
    await share("commun", referent);
    const operation = await addTransaction("commun", "CARREFOUR");
    const tags = { alice: "courses", mallory: "secret" };

    requestState.cookie = people[other].cookie;
    expect(await create({ tagId: tags[other] })).toMatchObject({
      message: "Règle enregistrée — aucune transaction passée à mettre à jour.",
    });
    expect(await read(operation)).toEqual(NOTHING);

    requestState.cookie = people[referent].cookie;
    await create({ tagId: tags[referent] });
    expect(await read(operation)).toMatchObject({ tagId: tags[referent] });
  });

  test("refuse à l'autre personne une règle qui vise le compte, à la création comme après", async () => {
    await addAccount("commun");
    await share("commun", "alice");
    requestState.cookie = people.mallory.cookie;
    const refusal = {
      status: "error",
      message:
        "Compte indisponible : sur un compte joint, seules les règles du référent s'appliquent.",
    };

    expect(await create({ tagId: "secret", accountId: "commun" })).toEqual(refusal);
    await create({ tagId: "secret" });
    const [ruleId = ""] = await ruleIds("mallory");
    expect(
      await run("updateRule", { ...fields({ tagId: "secret", accountId: "commun" }), ruleId }),
    ).toEqual(refusal);

    expect(await listRuleAccounts(people.mallory.id)).toMatchObject([{ id: "chez-mallory" }]);
    expect(await listRuleAccounts(people.alice.id)).toContainEqual({
      id: "commun",
      name: "Compte commun",
      isActive: true,
      isShared: true,
    });
  });

  test("rend inactive une ancienne règle du propriétaire, sans effet même supprimée", async () => {
    await addAccount("commun");
    await create({ tagId: "courses", accountId: "commun" });
    await share("commun", "mallory");
    const operation = await addTransaction("commun", "CARREFOUR", { tagId: "secret" });
    const [ruleId = ""] = await ruleIds();

    expect(await listRules(people.alice.id)).toMatchObject([
      { status: "inactive", accountName: "Compte commun" },
    ]);
    expect(await run("deleteRule", { ruleId })).toMatchObject({
      message: "Règle supprimée — aucune transaction passée à mettre à jour.",
    });

    expect(await read(operation)).toMatchObject({ tagId: "secret" });
  });

  test("n'écrase pas un compte dont le référent change pendant le calcul", async () => {
    await addAccount("commun");
    const operation = await addTransaction("commun", "CARREFOUR");
    const original = prisma.transaction.findMany.bind(prisma.transaction);
    const spy = vi.spyOn(prisma.transaction, "findMany").mockImplementationOnce((async (
      args: Parameters<typeof original>[0],
    ) => {
      const rows = await original(args);
      await share("commun", "mallory");
      return rows;
    }) as never);

    expect(await create({ tagId: "courses" })).toMatchObject({
      message: "Règle enregistrée — aucune transaction passée à mettre à jour.",
    });

    expect(await read(operation)).toEqual(NOTHING);
    spy.mockRestore();
  });

  test("n'écrase pas une correction faite pendant le calcul", async () => {
    const operation = await addTransaction("perso", "CARREFOUR");
    const original = prisma.transaction.findMany.bind(prisma.transaction);
    const spy = vi.spyOn(prisma.transaction, "findMany").mockImplementationOnce((async (
      args: Parameters<typeof original>[0],
    ) => {
      const rows = await original(args);
      await prisma.transaction.update({ where: { id: operation }, data: { isManualEdit: true } });
      return rows;
    }) as never);

    await create({ tagId: "courses", replacementLabel: "Courses" });

    expect(await read(operation)).toEqual(NOTHING);
    spy.mockRestore();
  });
});

describe("cloisonnement", () => {
  test.each([
    [{ tagId: "secret" }, "Tag introuvable."],
    [
      { tagId: "courses", accountId: "chez-mallory" },
      "Compte indisponible : sur un compte joint, seules les règles du référent s'appliquent.",
    ],
  ])("refuse ce qui appartient à une autre personne : %o", async (change, message) => {
    expect(await create(change)).toEqual({ status: "error", message });

    expect(await prisma.rule.count()).toBe(0);
  });

  test("ne recalcule jamais les comptes d'une autre personne", async () => {
    const elsewhere = await addTransaction("chez-mallory", "CARREFOUR");

    await create({ tagId: "courses" });

    expect(await read(elsewhere)).toEqual(NOTHING);
  });

  test("n'atteint jamais la règle d'une autre personne", async () => {
    requestState.cookie = people.mallory.cookie;
    await create({ tagId: "secret" });
    const [ruleId = ""] = await ruleIds("mallory");
    const before = await prisma.rule.findMany();
    requestState.cookie = people.alice.cookie;

    for (const attempt of [
      run("updateRule", { ...fields({ tagId: "courses" }), ruleId }),
      run("deleteRule", { ruleId }),
      run("moveRule", { ruleId, direction: "up" }),
      run("moveRuleTo", { ruleId, position: "1" }),
    ]) {
      expect(await attempt).toEqual({ status: "error", message: "Règle introuvable." });
    }
    expect(await prisma.rule.findMany()).toEqual(before);
    expect(await listRules(people.alice.id)).toEqual([]);
  });

  test.each(["createRule", "updateRule", "deleteRule", "moveRule", "moveRuleTo"] as const)(
    "%s exige une session",
    async (name) => {
      requestState.cookie = "";

      await expect(run(name, { ...fields({ tagId: "courses" }), ruleId: "r" })).rejects.toEqual(
        new RedirectSignal("/login"),
      );
    },
  );

  test.each([
    ["createRule", { tagId: "" }],
    ["updateRule", { ruleId: "", tagId: "courses" }],
    ["updateRule", { ruleId: "r1", tagId: "" }],
    ["deleteRule", { ruleId: "../x" }],
    ["moveRule", { ruleId: "r1", direction: "loin" }],
    ["moveRuleTo", { ruleId: "../x", position: "1" }],
  ] as const)("%s refuse des champs invalides : %o", async (name, change) => {
    expect(await run(name, fields(change))).toMatchObject({ status: "error" });
  });
});

describe("données illisibles ou incomplètes", () => {
  test("ignore une transaction illisible et réécrit un libellé corrompu", async () => {
    const broken = await addTransaction("perso", "x", { rawLabel: "corrompu" });
    const stale = await addTransaction("perso", "CARREFOUR", { customLabel: "corrompu" });

    expect(await create({ tagId: "courses" })).toMatchObject({
      message: "Règle enregistrée — 1 transaction passée mise à jour.",
    });

    expect(await prisma.transaction.findUniqueOrThrow({ where: { id: broken } })).toMatchObject({
      tagId: null,
    });
    expect(await read(stale)).toEqual({ tagId: "courses", label: null });
  });

  test("signale une règle illisible, sans effet, qu'on peut supprimer", async () => {
    await prisma.rule.create({
      data: { id: "cassee", userId: people.alice.id, pattern: "corrompu", tagId: "pro" },
    });
    const operation = await addTransaction("perso", "CARREFOUR");
    await create({ tagId: "courses" });

    expect(await read(operation)).toMatchObject({ tagId: "courses" });
    expect(await listRules(people.alice.id)).toContainEqual(
      expect.objectContaining({ id: "cassee", pattern: null, status: "unreadable" }),
    );
    expect(await run("deleteRule", { ruleId: "cassee" })).toMatchObject({
      message: "Règle supprimée — aucune transaction passée à mettre à jour.",
    });
  });

  test("ignore le libellé illisible d'une règle", async () => {
    await prisma.rule.create({
      data: {
        userId: people.alice.id,
        pattern: encrypt("carrefour"),
        replacementLabel: "corrompu",
        tagId: "courses",
      },
    });
    const operation = await addTransaction("perso", "CARREFOUR");

    await reapplyRules(people.alice.id, [{ pattern: "carrefour", accountId: null }]);

    expect(await read(operation)).toEqual({ tagId: "courses", label: null });
    expect(await listRules(people.alice.id)).toMatchObject([{ replacementLabel: null }]);
  });

  test("signale une règle sans effet après la suppression de son tag", async () => {
    await create({ tagId: "courses" });

    await prisma.tag.delete({ where: { id: "courses" } });

    expect(await listRules(people.alice.id)).toMatchObject([
      { status: "empty", tag: null, accountName: null },
    ]);
  });

  test("ne déchiffre pas le nom d'un compte dont on n'est plus membre", async () => {
    await prisma.rule.create({
      data: {
        userId: people.alice.id,
        accountId: "chez-mallory",
        pattern: encrypt("carrefour"),
        tagId: "courses",
      },
    });

    expect(await listRules(people.alice.id)).toMatchObject([
      { status: "inactive", accountName: null },
    ]);
  });

  test("nomme le compte d'une règle active", async () => {
    await create({ tagId: "courses", accountId: "perso" });

    expect(await listRules(people.alice.id)).toMatchObject([
      { status: "active", accountName: "Compte perso", tag: { id: "courses" } },
    ]);
  });
});
