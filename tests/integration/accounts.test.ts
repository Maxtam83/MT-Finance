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
const actions = await import("@/actions/accounts");
const service = await import("@/lib/accounts/service");
const joint = await import("@/lib/joint-accounts/service");
const queries = await import("@/lib/joint-accounts/queries");

let people: Record<"alice" | "mallory", Person>;

const FIELDS = {
  name: "Boursobank Courant",
  type: "CHECKING",
  scope: "PERSONAL",
  initialBalance: "1 250,40",
  initialBalanceDate: "2026-01-01",
};

/** Appelle une action de compte avec les champs donnés. */
const run = (
  action: (previous: typeof initialActionState, data: FormData) => Promise<unknown>,
  fields: Record<string, string>,
) => action(initialActionState, formData(fields));

/** Crée un compte au nom de la personne désignée et renvoie son identifiant. */
const seedAccount = async (who: "alice" | "mallory" = "alice", id = "compte-a") => {
  await prisma.account.create({
    data: {
      id,
      name: encrypt("Compte commun"),
      type: "CHECKING",
      scope: "PERSONAL",
      members: { create: { userId: people[who].id, role: "OWNER" } },
    },
  });
  return id;
};

/** Ajoute mallory comme membre du compte. */
const addGuest = (accountId: string) =>
  prisma.accountMember.create({
    data: { accountId, userId: people.mallory.id, role: "MEMBER" },
  });

/** Compte enregistré. */
const stored = (id: string) => prisma.account.findUnique({ where: { id } });

beforeAll(async () => {
  people = await createPeople(auth, prisma);
});

beforeEach(async () => {
  requestState.cookie = people.alice.cookie;
  revalidatePath.mockClear();
  await prisma.account.deleteMany();
});

afterAll(async () => {
  vi.unstubAllGlobals();
  await prisma.$disconnect();
  await database.remove();
});

describe("création", () => {
  test("enregistre un compte au nom chiffré, dont la personne est propriétaire", async () => {
    expect(await run(actions.createAccount, FIELDS)).toEqual({
      status: "success",
      message: "Compte créé.",
    });

    const account = await prisma.account.findFirstOrThrow({ include: { members: true } });
    expect(account.name).not.toContain("Boursobank");
    expect(decrypt(account.name)).toBe("Boursobank Courant");
    expect(account).toMatchObject({
      type: "CHECKING",
      scope: "PERSONAL",
      currency: "EUR",
      initialBalance: 125040,
      initialBalanceDate: new Date("2026-01-01T00:00:00Z"),
      isActive: true,
    });
    expect(account.members).toMatchObject([{ userId: people.alice.id, role: "OWNER" }]);
    expect(revalidatePath).toHaveBeenCalledWith("/comptes");
  });

  test("refuse des champs invalides sans rien créer", async () => {
    expect(await run(actions.createAccount, { ...FIELDS, initialBalance: "?" })).toMatchObject({
      status: "error",
    });

    expect(await prisma.account.count()).toBe(0);
  });

  test("apparaît dans la liste de son seul propriétaire", async () => {
    await run(actions.createAccount, { ...FIELDS, scope: "PRO", initialBalance: "-12,00" });

    expect(await queries.listAccountSummaries(people.alice.id)).toMatchObject([
      {
        name: "Boursobank Courant",
        scope: "PRO",
        isActive: true,
        isOwner: true,
        initialBalance: -1200,
      },
    ]);
    expect(await queries.listAccountSummaries(people.mallory.id)).toEqual([]);
  });
});

describe("modification", () => {
  test("met à jour les réglages du compte", async () => {
    const accountId = await seedAccount();

    expect(
      await run(actions.updateAccount, { ...FIELDS, accountId, type: "SAVINGS", name: "Livret" }),
    ).toEqual({ status: "success", message: "Compte mis à jour." });

    const account = await stored(accountId);
    expect(account).toMatchObject({ type: "SAVINGS", initialBalance: 125040 });
    expect(decrypt(account?.name ?? "")).toBe("Livret");
  });

  test.each([
    [{ accountId: "../x" }, "Identifiant invalide."],
    [{ accountId: "compte-a", name: "" }, "Donnez un nom au compte."],
  ])("refuse %o", async (change, message) => {
    await seedAccount();

    expect(await run(actions.updateAccount, { ...FIELDS, ...change })).toEqual({
      status: "error",
      message,
    });
  });
});

describe("réservé au propriétaire", () => {
  /** Toutes les écritures possibles sur un compte. */
  const attempts = (accountId: string) => [
    () => run(actions.updateAccount, { ...FIELDS, accountId, name: "Pris" }),
    () => run(actions.archiveAccount, { accountId }),
    () => run(actions.restoreAccount, { accountId }),
    () => run(actions.deleteAccount, { accountId, confirmation: "Compte commun" }),
  ];

  test.each([
    ["une personne extérieure", false],
    ["un simple membre", true],
  ])("refuse %s, avec le même message", async (_label, isMember) => {
    const accountId = await seedAccount();
    if (isMember) await addGuest(accountId);
    await prisma.account.update({ where: { id: accountId }, data: { isActive: false } });
    const before = await stored(accountId);
    requestState.cookie = people.mallory.cookie;

    for (const attempt of attempts(accountId)) {
      expect(await attempt()).toEqual({ status: "error", message: "Compte introuvable." });
    }

    expect(await stored(accountId)).toEqual(before);
  });

  test("exige une session pour chaque action", async () => {
    const accountId = await seedAccount();
    requestState.cookie = "";

    for (const attempt of [...attempts(accountId), () => run(actions.createAccount, FIELDS)]) {
      await expect(attempt()).rejects.toEqual(new RedirectSignal("/login"));
    }

    expect(await prisma.account.count()).toBe(1);
  });

  test.each([
    ["archiveAccount" as const],
    ["restoreAccount" as const],
    ["deleteAccount" as const],
  ])("%s refuse un formulaire sans identifiant", async (name) => {
    expect(await run(actions[name], {})).toMatchObject({ status: "error" });
  });
});

describe("archivage", () => {
  test("masque le compte sans rien effacer, puis le réactive", async () => {
    const accountId = await seedAccount();
    await prisma.transaction.create({
      data: {
        accountId,
        amount: -500,
        date: new Date(),
        type: "EXPENSE",
        status: "CONFIRMED",
        rawLabel: encrypt("CARREFOUR"),
      },
    });

    expect(await run(actions.archiveAccount, { accountId })).toMatchObject({ status: "success" });
    expect((await stored(accountId))?.isActive).toBe(false);
    expect(await prisma.transaction.count()).toBe(1);

    expect(await run(actions.restoreAccount, { accountId })).toEqual({
      status: "success",
      message: "Compte réactivé.",
    });
    expect((await stored(accountId))?.isActive).toBe(true);
  });

  test("annule la demande de partage en attente, qui ne peut plus être acceptée", async () => {
    const accountId = await seedAccount();
    await joint.createJointRequest(people.alice, {
      accountId,
      inviteeEmail: people.mallory.email,
      tagOwner: "REQUESTER",
    });
    const request = await prisma.jointAccountRequest.findFirstOrThrow();

    await service.archiveOwnedAccount(people.alice.id, accountId);

    expect(await joint.acceptJointRequest(people.mallory, request.id)).toMatchObject({
      status: "error",
    });
    expect(await prisma.accountMember.count({ where: { accountId } })).toBe(1);
  });

  test("empêche d'envoyer une demande tant que le compte est archivé", async () => {
    const accountId = await seedAccount();
    await service.archiveOwnedAccount(people.alice.id, accountId);

    expect(
      await joint.createJointRequest(people.alice, {
        accountId,
        inviteeEmail: people.mallory.email,
        tagOwner: "REQUESTER",
      }),
    ).toEqual({ status: "error", message: "Réactivez ce compte avant de le partager." });
  });
});

describe("compte partageable", () => {
  const find = (accountId: string, who: "alice" | "mallory" = "alice", now?: Date) =>
    queries.findShareableAccount(people[who].id, accountId, now);
  /** Envoie une demande de partage au nom d'alice. */
  const invite = (accountId: string) =>
    joint.createJointRequest(people.alice, {
      accountId,
      inviteeEmail: people.mallory.email,
      tagOwner: "REQUESTER",
    });

  test("ne donne que le nom du compte, à son seul propriétaire", async () => {
    const accountId = await seedAccount();

    expect(await find(accountId)).toEqual({ id: accountId, name: "Compte commun" });
    expect(await find(accountId, "mallory")).toBeNull();
    expect(await find("inconnu")).toBeNull();
  });

  test("écarte un compte archivé", async () => {
    const accountId = await seedAccount();
    await service.archiveOwnedAccount(people.alice.id, accountId);

    expect(await find(accountId)).toBeNull();
  });

  test("écarte un compte déjà joint, pour le propriétaire comme pour le membre", async () => {
    const accountId = await seedAccount();
    await addGuest(accountId);

    expect(await find(accountId)).toBeNull();
    expect(await find(accountId, "mallory")).toBeNull();
  });

  test("écarte un compte dont une demande attend, jusqu'à son expiration", async () => {
    const accountId = await seedAccount();
    await invite(accountId);
    const nextMonth = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000);

    expect(await find(accountId)).toBeNull();
    expect(await find(accountId, "alice", nextMonth)).not.toBeNull();
  });
});

describe("suppression définitive", () => {
  test("efface le compte et tout son historique, et rien d'autre", async () => {
    const accountId = await seedAccount();
    const other = await seedAccount("alice", "compte-b");
    for (const target of [accountId, other]) {
      await prisma.transaction.create({
        data: {
          accountId: target,
          amount: -1,
          date: new Date(),
          type: "EXPENSE",
          status: "CONFIRMED",
          rawLabel: encrypt("x"),
        },
      });
      await prisma.rule.create({
        data: { userId: people.alice.id, accountId: target, pattern: encrypt("motif") },
      });
    }
    await prisma.rule.create({ data: { userId: people.alice.id, pattern: encrypt("globale") } });

    expect(await run(actions.deleteAccount, { accountId, confirmation: " Compte commun " })).toEqual({
      status: "success",
      message: "Compte supprimé définitivement.",
    });

    expect(await stored(accountId)).toBeNull();
    expect(await prisma.transaction.findMany()).toMatchObject([{ accountId: other }]);
    expect((await prisma.rule.findMany()).map((rule) => rule.accountId).sort()).toEqual(
      [other, null].sort(),
    );
    await prisma.rule.deleteMany();
  });

  test.each(["", "compte commun", "Compte"])(
    "exige le nom exact : « %s » est refusé",
    async (confirmation) => {
      const accountId = await seedAccount();

      expect(await run(actions.deleteAccount, { accountId, confirmation })).toEqual({
        status: "error",
        message: "Le nom saisi ne correspond pas : rien n'a été supprimé.",
      });
      expect(await stored(accountId)).not.toBeNull();
    },
  );

  test("est refusée tant que le compte est partagé, puis possible après l'arrêt", async () => {
    const accountId = await seedAccount();
    await addGuest(accountId);
    const fields = { accountId, confirmation: "Compte commun" };

    expect(await run(actions.deleteAccount, fields)).toEqual({
      status: "error",
      message: "Ce compte est partagé : arrêtez d'abord le partage avant de le supprimer.",
    });
    expect(await stored(accountId)).not.toBeNull();

    await joint.stopSharingAccount(people.alice, accountId);

    expect(await run(actions.deleteAccount, fields)).toMatchObject({ status: "success" });
  });

  test("est bloquée par un partage validé entre la lecture et l'écriture", async () => {
    const accountId = await seedAccount();
    const read = prisma.account.findFirst.bind(prisma.account);
    const spy = vi.spyOn(prisma.account, "findFirst").mockImplementationOnce((async (
      args: Parameters<typeof read>[0],
    ) => {
      const found = await read(args);
      await addGuest(accountId);
      return found;
    }) as never);

    expect(
      await service.deleteOwnedAccount(people.alice.id, accountId, "Compte commun"),
    ).toMatchObject({ status: "error" });

    expect(await stored(accountId)).not.toBeNull();
    spy.mockRestore();
  });
});
