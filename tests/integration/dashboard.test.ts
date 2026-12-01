import { afterAll, beforeAll, beforeEach, describe, expect, test, vi } from "vitest";
import { createTestDatabase } from "../helpers/database";
import {
  nextHeadersMock,
  nextNavigationMock,
  RedirectSignal,
  requestState,
} from "../helpers/next";
import { createPeople } from "../helpers/people";
import type { Person } from "../helpers/people";

vi.mock("next/headers", () => nextHeadersMock);
vi.mock("next/navigation", () => nextNavigationMock);

const database = await createTestDatabase();
const { auth } = await import("@/lib/auth/server");
const { encrypt } = await import("@/lib/crypto");
const { prisma } = await import("@/lib/prisma");
const { listTagOperations } = await import("@/actions/dashboard");
const { getDashboardData, listDashboardOperations } = await import("@/lib/dashboard/queries");
const { currentBalance } = await import("@/lib/dashboard/metrics");
const { listAccountSummaries } = await import("@/lib/joint-accounts/queries");
import type { OperationQuery } from "@/lib/dashboard/types";

type Who = "alice" | "mallory";
let people: Record<Who, Person>;

/** Connecte la personne désignée. */
const signInAs = (who: Who) => {
  requestState.cookie = people[who].cookie;
};

/** Compte créé le 1er janvier 2026 avec 100 €. */
async function addAccount(id: string, owner: Who = "alice", change: Record<string, unknown> = {}) {
  await prisma.account.create({
    data: {
      id,
      name: encrypt(`Compte ${id}`),
      type: "CHECKING",
      scope: "PERSONAL",
      initialBalance: 10_000,
      initialBalanceDate: new Date("2026-01-01T00:00:00Z"),
      members: { create: { userId: people[owner].id, role: "OWNER" } },
      ...change,
    },
  });
}

/** Transforme un compte d'alice en compte joint avec mallory. */
async function share(accountId: string, referent: Who = "alice") {
  await prisma.accountMember.create({
    data: { accountId, userId: people.mallory.id, role: "MEMBER" },
  });
  await prisma.account.update({
    where: { id: accountId },
    data: { tagOwnerId: people[referent].id },
  });
}

const addTag = (id: string, who: Who = "alice", nature = "ESSENTIAL") =>
  prisma.tag.create({
    data: { id, userId: people[who].id, name: `Tag ${id}`, color: "#112233", nature },
  });

let counter = 0;

/** Opération d'un compte, par défaut une dépense confirmée de 10 € le 10 mars. */
const addOperation = (accountId: string, change: Record<string, unknown> = {}) => {
  counter += 1;
  return prisma.transaction.create({
    data: {
      id: `t${String(counter).padStart(3, "0")}`,
      accountId,
      amount: -1000,
      date: new Date("2026-03-10T00:00:00Z"),
      type: "EXPENSE",
      status: "CONFIRMED",
      rawLabel: encrypt(`Libellé ${counter}`),
      ...change,
    },
  });
};

/** Détail demandé, complété avec des valeurs valides. */
const query = (change: Partial<OperationQuery> = {}): OperationQuery => ({
  from: "2026-03-01",
  to: "2026-03-31",
  accountIds: ["perso"],
  tagId: null,
  direction: "expense",
  limit: 50,
  ...change,
});

/** Mouvements dans un ordre stable. */
const movementsOf = async (who: Who = "alice") =>
  (await getDashboardData(people[who].id)).movements
    .map(({ accountId, day, kind, tagId, amount }) => [accountId, day, kind, tagId, amount])
    .sort((first, second) => String(first).localeCompare(String(second)));

beforeAll(async () => {
  people = await createPeople(auth, prisma);
});

afterAll(async () => {
  await prisma.$disconnect();
  await database.remove();
});

beforeEach(async () => {
  await prisma.account.deleteMany();
  await prisma.tag.deleteMany();
  counter = 0;
  signInAs("alice");
  await addAccount("perso");
});

describe("données du tableau de bord", () => {
  test("ne gardent que les comptes liquides actifs dont on est membre", async () => {
    await addAccount("pro", "alice", { type: "PRO", scope: "PRO" });
    await addAccount("livret", "alice", { type: "SAVINGS" });
    await addAccount("pea", "alice", { type: "PEA" });
    await addAccount("pee", "alice", { type: "PEE" });
    await addAccount("crypto", "alice", { type: "CRYPTO" });
    await addAccount("archive", "alice", { isActive: false });
    await addAccount("autrui", "mallory");
    for (const id of ["pea", "archive", "autrui"]) await addOperation(id);

    const data = await getDashboardData(people.alice.id);

    expect(data.accounts.map((account) => account.id).sort()).toEqual(["livret", "perso", "pro"]);
    expect(data.accounts.find((account) => account.id === "pro")).toEqual({
      id: "pro",
      name: "Compte pro",
      type: "PRO",
      scope: "PRO",
      isShared: false,
      initialBalance: 10_000,
      startDay: "2026-01-01",
    });
    expect(data.movements).toEqual([]);
  });

  test("regroupent par compte, jour, sens et tag, sans aucun libellé", async () => {
    await addTag("courses");
    await addOperation("perso", { tagId: "courses" });
    await addOperation("perso", { tagId: "courses", amount: -500 });
    // Une heure différente reste le même jour.
    await addOperation("perso", { amount: -200, date: new Date("2026-03-10T13:45:00Z") });
    await addOperation("perso", { amount: -300 });
    await addOperation("perso", { amount: 2500, type: "INCOME", tagId: "courses" });
    // Les virements des deux sens se compensent, quel que soit leur tag.
    await addOperation("perso", { amount: -4000, type: "INTERNAL_TRANSFER", tagId: "courses" });
    await addOperation("perso", { amount: -100, type: "INTERNAL_TRANSFER" });
    await addOperation("perso", { amount: 700, type: "INTERNAL_TRANSFER" });
    await addOperation("perso", { status: "MANUAL", date: new Date("2026-03-11T00:00:00Z") });
    await addOperation("perso", { status: "RECONCILED", date: new Date("2026-03-12T00:00:00Z") });
    await addOperation("perso", { hiddenAt: new Date(), amount: -99_999 });

    expect(await movementsOf()).toEqual([
      ["perso", "2026-03-10", "EXPENSE", null, -500],
      ["perso", "2026-03-10", "EXPENSE", "courses", -1500],
      ["perso", "2026-03-10", "INCOME", "courses", 2500],
      ["perso", "2026-03-10", "TRANSFER", null, -3400],
      ["perso", "2026-03-11", "EXPENSE", null, -1000],
      ["perso", "2026-03-12", "EXPENSE", null, -1000],
    ]);
    expect(JSON.stringify(await getDashboardData(people.alice.id))).not.toContain("Libellé");
  });

  test("donnent le même solde actuel que la page « Comptes »", async () => {
    await addAccount("livret", "alice", {
      type: "SAVINGS",
      initialBalance: -250,
      initialBalanceDate: new Date("2026-03-05T00:00:00Z"),
    });
    await addOperation("perso", { amount: 5000, type: "INCOME" });
    await addOperation("perso", { amount: -2000, type: "INTERNAL_TRANSFER" });
    await addOperation("livret", { amount: 2000, type: "INTERNAL_TRANSFER" });
    // Avant le départ du livret, hors solde ; masquée, hors solde aussi.
    await addOperation("livret", { date: new Date("2026-03-04T00:00:00Z") });
    await addOperation("perso", { hiddenAt: new Date() });
    await addOperation("perso", { date: new Date("2030-01-01T00:00:00Z") });

    const data = await getDashboardData(people.alice.id);
    const summaries = await listAccountSummaries(people.alice.id);

    expect(currentBalance(data.accounts, data.movements, "2026-12-01").total).toBe(
      summaries.reduce((sum, account) => sum + account.balance, 0),
    );
  });

  test("listent ses tags, utilisés ou non, du plus proche de A au plus proche de Z", async () => {
    await addTag("b");
    await addTag("a");
    await addTag("autrui", "mallory");

    const data = await getDashboardData(people.alice.id);

    expect(data.tags).toEqual([
      { id: "a", name: "Tag a", color: "#112233", isPleasure: false, isShared: false },
      { id: "b", name: "Tag b", color: "#112233", isPleasure: false, isShared: false },
    ]);
  });

  test("ne montrent d'un référent que les tags déjà visibles sur le compte joint", async () => {
    await share("perso");
    await addTag("visible", "alice", "PLEASURE");
    await addTag("secret");
    await addTag("masque");
    await addTag("sien", "mallory");
    await addOperation("perso", { tagId: "visible" });
    await addOperation("perso", { tagId: "masque", hiddenAt: new Date() });
    await addAccount("prive");
    await addOperation("prive", { tagId: "secret" });

    const data = await getDashboardData(people.mallory.id);

    expect(data.accounts).toMatchObject([{ id: "perso", isShared: true }]);
    expect(data.tags.map((tag) => [tag.id, tag.isShared, tag.isPleasure])).toEqual([
      ["sien", false, false],
      ["visible", true, true],
    ]);
    // La nature d'un tag d'autrui n'est pas envoyée, au-delà de « Plaisir ».
    expect(JSON.stringify(data)).not.toContain("nature");
    expect(await movementsOf("mallory")).toEqual([
      ["perso", "2026-03-10", "EXPENSE", "visible", -1000],
    ]);
  });

  test("restent vides sans aucun compte", async () => {
    await expect(getDashboardData(people.mallory.id)).resolves.toEqual({
      accounts: [],
      tags: [],
      movements: [],
    });
  });
});

describe("détail d'une part", () => {
  beforeEach(async () => {
    await addTag("courses");
  });

  test("liste les dépenses sans tag de la période, les deux bornes comprises", async () => {
    await addOperation("perso", { date: new Date("2026-02-28T00:00:00Z") });
    await addOperation("perso", { date: new Date("2026-03-01T00:00:00Z") });
    await addOperation("perso", {
      date: new Date("2026-03-31T18:00:00Z"),
      customLabel: encrypt("Marché"),
    });
    await addOperation("perso", { date: new Date("2026-04-01T00:00:00Z") });
    await addOperation("perso", { tagId: "courses" });
    await addOperation("perso", { amount: 900, type: "INCOME" });
    await addOperation("perso", { type: "INTERNAL_TRANSFER" });
    await addOperation("perso", { hiddenAt: new Date() });

    const page = await listTagOperations(query());

    expect(page).toEqual({
      hasMore: false,
      rows: [
        {
          id: "t003",
          label: "Marché",
          amount: -1000,
          day: "2026-03-31",
          accountId: "perso",
          accountName: "Compte perso",
        },
        expect.objectContaining({ id: "t002", label: "Libellé 2", day: "2026-03-01" }),
      ],
    });
  });

  test("suit le tag et le sens demandés", async () => {
    await addOperation("perso", { tagId: "courses" });
    await addOperation("perso", { tagId: "courses", amount: 900, type: "INCOME" });
    await addOperation("perso");

    const page = await listTagOperations(query({ tagId: "courses", direction: "income" }));

    expect(page?.rows.map((row) => row.amount)).toEqual([900]);
  });

  test("totalise exactement ce que comptent les indicateurs", async () => {
    await addAccount("autre");
    await addOperation("perso", { amount: -111 });
    await addOperation("autre", { amount: -222, status: "MANUAL" });
    await addOperation("autre", { amount: -444, type: "INTERNAL_TRANSFER" });

    const page = await listTagOperations(query({ accountIds: ["perso", "autre"] }));
    const data = await getDashboardData(people.alice.id);
    const spent = data.movements
      .filter((movement) => movement.kind === "EXPENSE")
      .reduce((sum, movement) => sum + movement.amount, 0);

    expect(page?.rows.reduce((sum, row) => sum + row.amount, 0)).toBe(spent);
    expect(spent).toBe(-333);
  });

  test("annonce qu'il reste des lignes", async () => {
    for (let index = 0; index < 51; index += 1) await addOperation("perso");

    const first = await listDashboardOperations(people.alice.id, query());
    const all = await listDashboardOperations(people.alice.id, query({ limit: 100 }));

    expect(first.rows).toHaveLength(50);
    expect(first.hasMore).toBe(true);
    expect(all.rows).toHaveLength(51);
    expect(all.hasMore).toBe(false);
  });

  test("signale un libellé illisible sans échouer", async () => {
    await addOperation("perso", { rawLabel: "abîmé", customLabel: "abîmé" });

    const page = await listTagOperations(query());

    expect(page?.rows[0]?.label).toBe("Libellé illisible");
  });

  test("ignore les comptes d'autrui, archivés ou non liquides", async () => {
    await addAccount("autrui", "mallory");
    await addAccount("archive", "alice", { isActive: false });
    await addAccount("pea", "alice", { type: "PEA" });
    for (const id of ["autrui", "archive", "pea"]) await addOperation(id);

    const page = await listTagOperations(query({ accountIds: ["autrui", "archive", "pea"] }));

    expect(page).toEqual({ rows: [], hasMore: false });
  });

  test("ne révèle rien du tag d'une autre personne hors des comptes partagés", async () => {
    await addAccount("autrui", "mallory");
    await addTag("sien", "mallory");
    await addOperation("autrui", { tagId: "sien" });

    const page = await listTagOperations(query({ tagId: "sien", accountIds: ["autrui", "perso"] }));

    expect(page?.rows).toEqual([]);
  });

  test("cesse après la fin d'un partage", async () => {
    await share("perso");
    await addOperation("perso");
    signInAs("mallory");
    expect((await listTagOperations(query()))?.rows).toHaveLength(1);

    await prisma.accountMember.deleteMany({ where: { userId: people.mallory.id } });

    expect((await listTagOperations(query()))?.rows).toEqual([]);
  });

  test.each([
    { accountIds: [] },
    { accountIds: ["../x"] },
    { from: "2026-04-01" },
    { from: "1969-01-01" },
    { to: "2026-02-30" },
    { direction: "all" },
    { limit: 10 },
    { limit: 100_000 },
    { tagId: "" },
  ])("refuse la demande invalide %o", async (change) => {
    await expect(listTagOperations({ ...query(), ...change } as OperationQuery)).resolves.toBeNull();
  });

  test("exige une session", async () => {
    requestState.cookie = "";

    await expect(listTagOperations(query())).rejects.toBeInstanceOf(RedirectSignal);
  });
});
