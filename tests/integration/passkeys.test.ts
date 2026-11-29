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
const { removePasskey, renamePasskey } = await import("@/actions/passkeys");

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
    const unknown = { name: null, provider: null, backedUp: false };

    expect(await listPasskeys(people.alice.id)).toEqual([
      { ...unknown, id: "ancienne", createdAt: new Date("2026-11-01T10:00:00Z") },
      { ...unknown, id: "recente", createdAt: new Date("2026-11-28T10:00:00Z") },
    ]);
  });

  test("reconnaît le gestionnaire sans transmettre son code", async () => {
    await prisma.passkey.update({
      where: { id: "ancienne" },
      data: { aaguid: "08987058-cadc-4b81-b6e1-30de50dcbe96" },
    });

    const [first] = await listPasskeys(people.alice.id);

    expect(first?.provider).toBe("Windows Hello");
    expect(first).not.toHaveProperty("aaguid");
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

describe("renommage d'une passkey", () => {
  /** Demande un renommage par la Server Action, avec la session en cours. */
  const rename = (passkeyId: string, name: string) =>
    renamePasskey(initialActionState, formData({ passkeyId, name }));

  /** Nom enregistré pour cette passkey. */
  const nameOf = async (id: string) =>
    (await prisma.passkey.findUniqueOrThrow({ where: { id } })).name;

  test("renomme la sienne, espaces retirés", async () => {
    expect(await rename("ancienne", "  iPhone perso ")).toEqual({
      status: "success",
      message: "Passkey renommée.",
    });

    expect(await nameOf("ancienne")).toBe("iPhone perso");
    expect(await nameOf("recente")).toBeNull();
    expect(revalidatePath).toHaveBeenCalledWith("/parametres");
  });

  test.each(["autrui", "inconnue"])("ne touche à rien pour « %s »", async (id) => {
    expect(await rename(id, "volée")).toEqual({
      status: "error",
      message: "Cette passkey n'existe plus.",
    });

    expect(await nameOf("autrui")).toBeNull();
  });

  test.each(["", "a".repeat(61)])("refuse le nom « %s »", async (name) => {
    expect((await rename("ancienne", name)).status).toBe("error");

    expect(await nameOf("ancienne")).toBeNull();
    expect(revalidatePath).not.toHaveBeenCalled();
  });

  test("refuse un formulaire sans nom", async () => {
    expect(
      await renamePasskey(initialActionState, formData({ passkeyId: "ancienne" })),
    ).toEqual({ status: "error", message: "Donnez un nom à la passkey." });
  });

  test("exige une session", async () => {
    requestState.cookie = "";

    await expect(rename("ancienne", "x")).rejects.toEqual(new RedirectSignal("/login"));

    expect(await nameOf("ancienne")).toBeNull();
  });
});

describe("noms envoyés directement à Better-Auth", () => {
  const tooLong = "a".repeat(61);

  test("sont refusés au renommage et à l'ajout s'ils ne respectent pas la règle", async () => {
    const { cookie } = people.alice;

    const update = await callAuth(auth, "/passkey/update-passkey", {
      cookie,
      body: { id: "ancienne", name: tooLong },
    });
    const options = await callAuth(auth, `/passkey/generate-register-options?name=${tooLong}`, {
      cookie,
    });
    const verification = await callAuth(auth, "/passkey/verify-registration", {
      cookie,
      body: { response: {}, name: tooLong },
    });

    for (const response of [update, options, verification]) {
      expect(response.status).toBe(400);
      expect(await response.text()).toContain("Nom de passkey invalide.");
    }
  });

  test("passent quand ils la respectent", async () => {
    const response = await callAuth(auth, "/passkey/generate-register-options?name=iPhone", {
      cookie: people.alice.cookie,
    });

    expect(response.status).toBe(200);
    expect(((await response.json()) as { user: { name: string } }).user.name).toBe("iPhone");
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
