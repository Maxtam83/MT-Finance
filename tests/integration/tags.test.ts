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
const { encrypt } = await import("@/lib/crypto");
const { prisma } = await import("@/lib/prisma");
const actions = await import("@/actions/tags");
const { listTags } = await import("@/lib/tags/queries");

let people: Record<"alice" | "mallory", Person>;

const FIELDS = { name: "Restaurant", color: "#FF8800", nature: "PLEASURE" };

/** Appelle une action de tag avec les champs donnés. */
const run = (name: keyof typeof actions, fields: Record<string, string>) =>
  actions[name](initialActionState, formData(fields));

/** Enregistre un tag pour la personne désignée. */
const seedTag = (id: string, name: string, who: "alice" | "mallory" = "alice") =>
  prisma.tag.create({
    data: { id, name, color: "#000000", nature: "ESSENTIAL", userId: people[who].id },
  });

/** Tag enregistré. */
const stored = (id: string) => prisma.tag.findUnique({ where: { id } });

beforeAll(async () => {
  people = await createPeople(auth, prisma);
});

beforeEach(async () => {
  requestState.cookie = people.alice.cookie;
  revalidatePath.mockClear();
  await prisma.rule.deleteMany();
  await prisma.tag.deleteMany();
  await prisma.account.deleteMany();
});

afterAll(async () => {
  vi.unstubAllGlobals();
  await prisma.$disconnect();
  await database.remove();
});

describe("création et modification", () => {
  test("crée un tag privé, à la couleur normalisée", async () => {
    expect(await run("createTag", FIELDS)).toEqual({ status: "success", message: "Tag créé." });

    expect(await listTags(people.alice.id)).toMatchObject([
      { name: "Restaurant", color: "#ff8800", nature: "PLEASURE" },
    ]);
    expect(await listTags(people.mallory.id)).toEqual([]);
    expect(revalidatePath).toHaveBeenCalledWith("/regles-tags");
  });

  test.each([
    [{ name: "" }, "Donnez un nom au tag."],
    [{ color: "red" }, "La couleur doit être un code comme #1085ec."],
    [{ color: "#fff" }, "La couleur doit être un code comme #1085ec."],
    [{ color: "#000000;background:url(x)" }, "La couleur doit être un code comme #1085ec."],
    [{ nature: "AUTRE" }, "Choisissez la nature du tag."],
  ])("refuse %o", async (change, message) => {
    expect(await run("createTag", { ...FIELDS, ...change })).toEqual({ status: "error", message });

    expect(await prisma.tag.count()).toBe(0);
  });

  test("refuse un nom déjà pris, sauf par une autre personne", async () => {
    await seedTag("t1", "Épargne");
    await seedTag("t2", "Loisirs", "mallory");

    expect(await run("createTag", { ...FIELDS, name: "épargne" })).toMatchObject({
      status: "error",
    });
    expect(await run("createTag", { ...FIELDS, name: "Loisirs" })).toMatchObject({
      status: "success",
    });
  });

  test("modifie un tag en gardant son nom, mais pas en prenant celui d'un autre", async () => {
    await seedTag("t1", "Courses");
    await seedTag("t2", "Loyer");

    expect(await run("updateTag", { ...FIELDS, tagId: "t1", name: "COURSES" })).toEqual({
      status: "success",
      message: "Tag mis à jour.",
    });
    expect(await run("updateTag", { ...FIELDS, tagId: "t1", name: "loyer" })).toMatchObject({
      status: "error",
    });
    expect(await stored("t1")).toMatchObject({ name: "COURSES", nature: "PLEASURE" });
  });

  test.each([
    [{ tagId: "" }, "Identifiant requis."],
    [{ tagId: "t1", color: "bleu" }, "La couleur doit être un code comme #1085ec."],
  ])("refuse la modification %o", async (change, message) => {
    expect(await run("updateTag", { ...FIELDS, ...change })).toEqual({ status: "error", message });
  });

  test("trie les tags selon l'ordre français", async () => {
    await seedTag("t1", "Zoo");
    await seedTag("t2", "Épargne");
    await seedTag("t3", "Abonnements");

    expect((await listTags(people.alice.id)).map((tag) => tag.name)).toEqual([
      "Abonnements",
      "Épargne",
      "Zoo",
    ]);
  });
});

describe("suppression", () => {
  test("retire l'étiquette sans supprimer ni les transactions ni les règles", async () => {
    await seedTag("t1", "Courses");
    await prisma.account.create({
      data: { id: "a1", name: encrypt("c"), type: "CHECKING", scope: "PERSONAL" },
    });
    await prisma.transaction.create({
      data: {
        id: "tx1",
        accountId: "a1",
        amount: -100,
        date: new Date(),
        type: "EXPENSE",
        status: "CONFIRMED",
        rawLabel: encrypt("CARREFOUR"),
        customLabel: encrypt("Courses"),
        tagId: "t1",
      },
    });
    await prisma.rule.create({
      data: { id: "r1", userId: people.alice.id, pattern: encrypt("carrefour"), tagId: "t1" },
    });
    expect(await listTags(people.alice.id)).toMatchObject([{ transactionCount: 1, ruleCount: 1 }]);

    expect(await run("deleteTag", { tagId: "t1" })).toEqual({
      status: "success",
      message: "Tag supprimé. Les transactions sont conservées.",
    });

    expect(await stored("t1")).toBeNull();
    const transaction = await prisma.transaction.findUniqueOrThrow({ where: { id: "tx1" } });
    expect(transaction.tagId).toBeNull();
    expect(transaction.customLabel).not.toBeNull();
    expect(await prisma.rule.findUniqueOrThrow({ where: { id: "r1" } })).toMatchObject({
      tagId: null,
    });
  });

  test("refuse un identifiant mal formé", async () => {
    expect(await run("deleteTag", { tagId: "../t1" })).toMatchObject({ status: "error" });
  });
});

describe("cloisonnement", () => {
  test("n'atteint jamais le tag d'une autre personne", async () => {
    await seedTag("autrui", "Secret", "mallory");
    const before = await stored("autrui");

    for (const attempt of [
      run("updateTag", { ...FIELDS, tagId: "autrui" }),
      run("deleteTag", { tagId: "autrui" }),
    ]) {
      expect(await attempt).toEqual({ status: "error", message: "Tag introuvable." });
    }
    expect(await stored("autrui")).toEqual(before);
  });

  test.each(["createTag", "updateTag", "deleteTag"] as const)(
    "%s exige une session",
    async (name) => {
      requestState.cookie = "";

      await expect(run(name, { ...FIELDS, tagId: "t1" })).rejects.toEqual(
        new RedirectSignal("/login"),
      );
    },
  );
});
