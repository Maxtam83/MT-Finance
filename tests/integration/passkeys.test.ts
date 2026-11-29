import { afterAll, beforeAll, beforeEach, describe, expect, test, vi } from "vitest";
import { initialActionState } from "@/actions/action-state";
import { createTestDatabase } from "../helpers/database";
import { callAuth, mockGitHub, signInWithGitHub } from "../helpers/github";
import {
  formData,
  nextHeadersMock,
  nextNavigationMock,
  RedirectSignal,
  requestState,
} from "../helpers/next";

const revalidatePath = vi.hoisted(() => vi.fn());
vi.mock("next/headers", () => nextHeadersMock);
vi.mock("next/navigation", () => nextNavigationMock);
vi.mock("next/cache", () => ({ revalidatePath }));

const database = await createTestDatabase();
const { auth } = await import("@/lib/auth/server");
const { listPasskeys } = await import("@/lib/auth/passkeys");
const { prisma } = await import("@/lib/prisma");
const { removePasskey } = await import("@/actions/passkeys");

const people = {} as Record<"alice" | "mallory", { id: string; cookie: string }>;

/** Enregistre une passkey fictive pour la personne désignée. */
const createPasskey = (id: string, userId: string, createdAt: Date) =>
  prisma.passkey.create({
    data: {
      id,
      userId,
      createdAt,
      publicKey: `cle-${id}`,
      credentialID: `credential-${id}`,
      counter: 0,
      deviceType: "singleDevice",
      backedUp: false,
    },
  });

/** Identifiants des passkeys restantes. */
const remaining = async () =>
  (await prisma.passkey.findMany({ orderBy: { id: "asc" } })).map((passkey) => passkey.id);

/** Demande une suppression par la Server Action, avec la session en cours. */
const remove = (passkeyId: string) =>
  removePasskey(initialActionState, formData({ passkeyId }));

beforeAll(async () => {
  mockGitHub();
  await prisma.allowedEmail.createMany({
    data: [
      { email: "alice@mt-finance.test", addedBy: "test" },
      { email: "mallory@mt-finance.test", addedBy: "test" },
    ],
  });
  for (const name of ["alice", "mallory"] as const) {
    const { cookie } = await signInWithGitHub(auth, name);
    const user = await prisma.user.findUniqueOrThrow({
      where: { email: `${name}@mt-finance.test` },
    });
    people[name] = { id: user.id, cookie };
  }
});

beforeEach(async () => {
  requestState.cookie = people.alice.cookie;
  revalidatePath.mockClear();
  await prisma.passkey.deleteMany();
  await createPasskey("recente", people.alice.id, new Date("2026-11-28T10:00:00Z"));
  await createPasskey("ancienne", people.alice.id, new Date("2026-11-01T10:00:00Z"));
  await createPasskey("autrui", people.mallory.id, new Date("2026-11-02T10:00:00Z"));
});

afterAll(async () => {
  vi.unstubAllGlobals();
  await prisma.$disconnect();
  await database.remove();
});

describe("liste des passkeys", () => {
  test("ne contient que celles de la personne, sans aucune donnée de la clé", async () => {
    expect(await listPasskeys(people.alice.id)).toEqual([
      { id: "ancienne", name: null, createdAt: new Date("2026-11-01T10:00:00Z"), backedUp: false },
      { id: "recente", name: null, createdAt: new Date("2026-11-28T10:00:00Z"), backedUp: false },
    ]);
  });
});

describe("suppression d'une passkey", () => {
  test("retire la sienne et garde la session ouverte", async () => {
    const sessions = await prisma.session.count();

    expect(await remove("ancienne")).toEqual({ status: "success", message: "Passkey supprimée." });

    expect(await remaining()).toEqual(["autrui", "recente"]);
    expect(await prisma.session.count()).toBe(sessions);
    expect(revalidatePath).toHaveBeenCalledWith("/parametres");
  });

  test.each(["autrui", "inconnue"])(
    "ne touche à rien pour « %s », avec la même réponse",
    async (id) => {
      expect(await remove(id)).toEqual({
        status: "error",
        message: "Cette passkey n'existe plus.",
      });

      expect(await remaining()).toHaveLength(3);
    },
  );

  test.each(["", "../autrui"])("refuse l'identifiant « %s »", async (id) => {
    expect((await remove(id)).status).toBe("error");

    expect(await remaining()).toHaveLength(3);
    expect(revalidatePath).not.toHaveBeenCalled();
  });

  test("refuse un formulaire sans identifiant", async () => {
    expect(await removePasskey(initialActionState, new FormData())).toEqual({
      status: "error",
      message: "Identifiant requis.",
    });
  });

  test("exige une session", async () => {
    requestState.cookie = "";

    await expect(remove("ancienne")).rejects.toEqual(new RedirectSignal("/login"));

    expect(await remaining()).toHaveLength(3);
  });
});

describe("routes de passkeys fournies par Better-Auth", () => {
  test("ne permettent pas de supprimer ni de renommer la passkey d'autrui", async () => {
    const { cookie } = people.alice;

    const deletion = await callAuth(auth, "/passkey/delete-passkey", {
      cookie,
      body: { id: "autrui" },
    });
    const renaming = await callAuth(auth, "/passkey/update-passkey", {
      cookie,
      body: { id: "autrui", name: "volée" },
    });

    expect(deletion.ok).toBe(false);
    expect(renaming.ok).toBe(false);
    expect(await prisma.passkey.findUnique({ where: { id: "autrui" } })).toMatchObject({
      name: null,
    });
  });

  test("ne listent que les passkeys de la session", async () => {
    const response = await callAuth(auth, "/passkey/list-user-passkeys", {
      cookie: people.mallory.cookie,
    });

    const listed = (await response.json()) as { id: string }[];
    expect(listed.map((passkey) => passkey.id)).toEqual(["autrui"]);
  });
});
