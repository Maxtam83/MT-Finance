import { afterAll, beforeAll, beforeEach, describe, expect, test, vi } from "vitest";
import { createTestDatabase } from "../helpers/database";
import { mockGitHub, signInWithGitHub } from "../helpers/github";
import { nextHeadersMock, nextNavigationMock, RedirectSignal, requestState } from "../helpers/next";

const revalidatePath = vi.hoisted(() => vi.fn());
vi.mock("next/headers", () => nextHeadersMock);
vi.mock("next/navigation", () => nextNavigationMock);
vi.mock("next/cache", () => ({ revalidatePath }));

const database = await createTestDatabase();
const { auth } = await import("@/lib/auth/server");
const { countOtherSessions } = await import("@/lib/auth/sessions");
const { prisma } = await import("@/lib/prisma");
const { disconnectOtherSessions } = await import("@/actions/sessions");

/** Ouvre une session et renvoie son cookie, comme un nouvel appareil. */
const connect = async (name: "alice" | "mallory") => (await signInWithGitHub(auth, name)).cookie;

/** Indique si un cookie donne toujours accès à l'application. */
const isConnected = async (cookie: string) =>
  (await auth.api.getSession({ headers: new Headers({ cookie }) })) !== null;

/** Identifiant de la personne désignée. */
const userId = async (name: string) =>
  (await prisma.user.findUniqueOrThrow({ where: { email: `${name}@mt-finance.test` } })).id;

beforeAll(async () => {
  mockGitHub();
  await prisma.allowedEmail.createMany({
    data: [
      { email: "alice@mt-finance.test", addedBy: "test" },
      { email: "mallory@mt-finance.test", addedBy: "test" },
    ],
  });
});

beforeEach(async () => {
  requestState.cookie = "";
  revalidatePath.mockClear();
  await prisma.session.deleteMany();
});

afterAll(async () => {
  vi.unstubAllGlobals();
  await prisma.$disconnect();
  await database.remove();
});

describe("compte des autres sessions", () => {
  test("ignore la session en cours, les expirées et celles des autres personnes", async () => {
    await connect("alice");
    await connect("alice");
    await connect("alice");
    await connect("mallory");
    const alice = await userId("alice");
    const expired = await prisma.session.findFirstOrThrow({ where: { userId: alice } });
    await prisma.session.update({ where: { id: expired.id }, data: { expiresAt: new Date(0) } });

    expect(await countOtherSessions(alice)).toBe(1);
  });

  test("ne descend jamais sous zéro", async () => {
    expect(await countOtherSessions("personne")).toBe(0);
  });
});

describe("déconnexion des autres appareils", () => {
  test("garde la session en cours et celles des autres personnes", async () => {
    const lost = await connect("alice");
    const current = await connect("alice");
    const other = await connect("mallory");
    requestState.cookie = current;

    expect(await disconnectOtherSessions()).toEqual({
      status: "success",
      message: "Les autres appareils sont déconnectés.",
    });

    expect(await isConnected(lost)).toBe(false);
    expect(await isConnected(current)).toBe(true);
    expect(await isConnected(other)).toBe(true);
    expect(await countOtherSessions(await userId("alice"))).toBe(0);
    expect(revalidatePath).toHaveBeenCalledWith("/parametres");
  });

  test("exige une session", async () => {
    const open = await connect("alice");

    await expect(disconnectOtherSessions()).rejects.toEqual(new RedirectSignal("/login"));

    expect(await isConnected(open)).toBe(true);
  });

  test("est refusée à une session déjà fermée", async () => {
    const closed = await connect("alice");
    await prisma.session.deleteMany();
    const open = await connect("alice");
    requestState.cookie = closed;

    await expect(disconnectOtherSessions()).rejects.toEqual(new RedirectSignal("/login"));

    expect(await isConnected(open)).toBe(true);
  });
});
