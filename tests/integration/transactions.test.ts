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
const { decrypt, encrypt, tryDecrypt } = await import("@/lib/crypto");
const { prisma } = await import("@/lib/prisma");
const actions = await import("@/actions/transactions");
const queries = await import("@/lib/transactions/queries");
const service = await import("@/lib/transactions/service");
const { reapplyRules } = await import("@/lib/rules/engine");
const { listTags } = await import("@/lib/tags/queries");
const { todayIsoDay } = await import("@/lib/format");
const { listAccountSummaries } = await import("@/lib/joint-accounts/queries");

type Who = "alice" | "mallory";
let people: Record<Who, Person>;

type FormActionName = Exclude<keyof typeof actions, "searchHistory">;

/** Appelle une action de formulaire avec les champs donnés. */
const run = (name: FormActionName, data: Record<string, string>) =>
  actions[name](initialActionState, formData(data));

/** Saisit une opération, complétée avec des valeurs valides. */
const create = (change: Record<string, string> = {}) =>
  run("createTransaction", {
    accountId: "perso",
    type: "EXPENSE",
    amount: "12,50",
    date: "2026-03-10",
    label: "Boulangerie",
    tagId: "",
    destinationId: "",
    ...change,
  });

const transfer = (change: Record<string, string> = {}) =>
  create({ type: "INTERNAL_TRANSFER", destinationId: "livret", label: "Épargne", ...change });

/** Connecte la personne désignée. */
const signInAs = (who: Who) => {
  requestState.cookie = people[who].cookie;
};

/** Toutes les opérations, dans un ordre stable. */
const all = () => prisma.transaction.findMany({ orderBy: [{ accountId: "asc" }, { id: "asc" }] });

/** L'unique opération d'un compte. */
const only = async (accountId = "perso") =>
  prisma.transaction.findFirstOrThrow({ where: { accountId } });

/** Champs d'une modification qui ne change rien, d'après l'opération enregistrée. */
async function unchanged(id: string) {
  const row = await prisma.transaction.findUniqueOrThrow({ where: { id } });
  return {
    transactionId: id,
    amount: String(Math.abs(row.amount) / 100),
    date: row.date.toISOString().slice(0, 10),
    type: row.type,
    customLabel: row.customLabel === null ? "" : (tryDecrypt(row.customLabel) ?? ""),
    tagId: row.tagId ?? "",
    version: row.updatedAt.toISOString(),
  };
}

/** Modifie une opération en ne changeant que les champs donnés. */
const edit = async (id: string, change: Record<string, string>) =>
  run("updateTransaction", { ...(await unchanged(id)), ...change });

/** Compte créé le 1er janvier 2026 avec 100 € ; mallory peut y être invitée. */
async function addAccount(id: string, owner: Who = "alice") {
  await prisma.account.create({
    data: {
      id,
      name: encrypt(`Compte ${id}`),
      type: "CHECKING",
      scope: "PERSONAL",
      initialBalance: 10_000,
      initialBalanceDate: new Date("2026-01-01T00:00:00Z"),
      members: { create: { userId: people[owner].id, role: "OWNER" } },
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

/** Opération importée, telle qu'un futur relevé la créera. */
const addImported = (id: string, extra: Record<string, unknown> = {}) =>
  prisma.transaction.create({
    data: {
      id,
      accountId: "perso",
      amount: -3000,
      date: new Date("2026-02-15T13:45:00Z"),
      type: "EXPENSE",
      status: "CONFIRMED",
      rawLabel: encrypt("CB CARREFOUR CITY"),
      importHash: `hash-${id}`,
      ...extra,
    },
  });

const addRule = (pattern: string, change: Record<string, unknown>, who: Who = "alice") =>
  prisma.rule.create({
    data: { userId: people[who].id, pattern: encrypt(pattern), ...change },
  });

/** Filtres par défaut de l'historique. */
const filters = (change: Record<string, unknown> = {}) => ({
  accountId: "perso",
  from: "",
  to: "",
  tagId: "",
  status: "all",
  search: "",
  limit: 50,
  ...change,
});

/** Libellés bruts renvoyés par l'historique. */
const found = async (change: Record<string, unknown> = {}) =>
  (await actions.searchHistory(filters(change)))?.rows.map((row) => row.rawLabel);

const balance = async (accountId = "perso") =>
  (await queries.getAccountOverview(people.alice.id, accountId))?.balance;

beforeAll(async () => {
  people = await createPeople(auth, prisma);
});

beforeEach(async () => {
  signInAs("alice");
  revalidatePath.mockClear();
  await prisma.rule.deleteMany();
  await prisma.account.deleteMany();
  await prisma.tag.deleteMany();
  for (const [id, who] of [
    ["courses", "alice"],
    ["loisirs", "alice"],
    ["prive", "alice"],
    ["secret", "mallory"],
  ] as const) {
    await prisma.tag.create({
      data: { id, name: id, color: "#000000", nature: "ESSENTIAL", userId: people[who].id },
    });
  }
  await addAccount("perso");
  await addAccount("livret");
  await addAccount("commun");
  await addAccount("chez-mallory", "mallory");
});

afterAll(async () => {
  vi.unstubAllGlobals();
  await prisma.$disconnect();
  await database.remove();
});

describe("saisie manuelle", () => {
  test("enregistre une dépense négative, chiffrée et en attente de relevé", async () => {
    expect(await create()).toEqual({ status: "success", message: "Opération enregistrée." });

    const row = await only();
    expect(row).toMatchObject({
      amount: -1250,
      type: "EXPENSE",
      status: "MANUAL",
      tagId: null,
      customLabel: null,
      isManualEdit: false,
      importHash: null,
      transferId: null,
      date: new Date("2026-03-10T00:00:00Z"),
    });
    expect(row.rawLabel).not.toContain("Boulangerie");
    expect(decrypt(row.rawLabel)).toBe("Boulangerie");
    expect(revalidatePath).toHaveBeenCalledWith("/", "layout");
  });

  test("enregistre un revenu positif", async () => {
    await create({ type: "INCOME", amount: "1 500" });

    expect(await only()).toMatchObject({ amount: 150_000, type: "INCOME" });
  });

  test("applique les règles quand aucun tag n'est choisi", async () => {
    await addRule("boulang", { tagId: "courses", replacementLabel: encrypt("Pain") });

    await create();

    const row = await only();
    expect(row).toMatchObject({ tagId: "courses", isManualEdit: false });
    expect(decrypt(row.customLabel!)).toBe("Pain");
    expect(decrypt(row.rawLabel)).toBe("Boulangerie");
  });

  test("verrouille l'opération quand le tag est choisi à la main", async () => {
    await addRule("boulang", { tagId: "courses", replacementLabel: encrypt("Pain") });

    await create({ tagId: "loisirs" });

    expect(await only()).toMatchObject({
      tagId: "loisirs",
      customLabel: null,
      isManualEdit: true,
    });
  });

  test("accepte la date du jour", async () => {
    expect(await create({ date: todayIsoDay() })).toMatchObject({ status: "success" });
  });

  test.each([
    [{ amount: "" }, "Indiquez un montant positif, par exemple 12,50."],
    [{ amount: "0" }, "Indiquez un montant positif, par exemple 12,50."],
    [{ amount: "-5" }, "Indiquez un montant positif, par exemple 12,50."],
    [{ amount: "abc" }, "Indiquez un montant positif, par exemple 12,50."],
    [{ date: "2999-01-01" }, "La date ne peut pas être dans le futur."],
    [{ date: "1969-12-31" }, "La date est trop ancienne."],
    [{ date: "31/12/2025" }, "Indiquez une date valide."],
    [{ label: "  " }, "Indiquez un libellé."],
    [{ type: "AUTRE" }, "Choisissez un type de mouvement."],
    [{ accountId: "../x" }, "Identifiant invalide."],
    [
      { type: "INTERNAL_TRANSFER", destinationId: "perso" },
      "Choisissez un compte de destination différent.",
    ],
  ])("refuse la saisie %o", async (change, message) => {
    expect(await create(change)).toEqual({ status: "error", message });
    expect(await all()).toEqual([]);
  });

  test("refuse le compte et le tag d'une autre personne, et un compte archivé", async () => {
    expect(await create({ accountId: "chez-mallory" })).toMatchObject({
      message: "Compte indisponible.",
    });
    expect(await create({ tagId: "secret" })).toMatchObject({
      message: "Tag indisponible sur ce compte.",
    });
    await prisma.account.update({ where: { id: "perso" }, data: { isActive: false } });
    expect(await create()).toMatchObject({ message: "Compte indisponible." });

    expect(await all()).toEqual([]);
  });

  test("n'écrit rien si le compte est archivé pendant la saisie", async () => {
    const original = prisma.$transaction.bind(prisma);
    const spy = vi.spyOn(prisma, "$transaction").mockImplementationOnce((async (
      work: Parameters<typeof original>[0],
    ) => {
      await prisma.account.update({ where: { id: "livret" }, data: { isActive: false } });
      return original(work as never);
    }) as never);

    expect(await transfer()).toEqual({ status: "error", message: "Compte indisponible." });

    expect(await all()).toEqual([]);
    spy.mockRestore();
  });

  test("laisse remonter une panne de la base", async () => {
    const spy = vi.spyOn(prisma, "$transaction").mockRejectedValueOnce(new Error("panne"));

    await expect(create()).rejects.toThrow("panne");

    spy.mockRestore();
  });
});

describe("virement interne", () => {
  test("crée deux mouvements miroirs reliés qui s'annulent", async () => {
    expect(await transfer({ amount: "40" })).toEqual({
      status: "success",
      message: "Virement enregistré sur les deux comptes.",
    });

    const [out, into] = [await only("perso"), await only("livret")];
    expect(out).toMatchObject({ amount: -4000, type: "INTERNAL_TRANSFER", status: "MANUAL" });
    expect(into).toMatchObject({ amount: 4000, type: "INTERNAL_TRANSFER", status: "MANUAL" });
    expect(out.transferId).toBeTruthy();
    expect(into.transferId).toBe(out.transferId);
    expect(out.rawLabel).not.toBe(into.rawLabel);
    expect([await balance("perso"), await balance("livret")]).toEqual([6000, 14_000]);
  });

  test("ne crée qu'un débit sans compte de destination", async () => {
    await transfer({ destinationId: "" });

    expect(await all()).toEqual([
      expect.objectContaining({ accountId: "perso", amount: -1250, transferId: null }),
    ]);
  });

  test("ignore la destination hors d'un virement", async () => {
    await create({ destinationId: "livret" });

    expect(await all()).toHaveLength(1);
  });

  test.each(["chez-mallory", "inconnu"])("refuse la destination %s", async (destinationId) => {
    expect(await transfer({ destinationId })).toMatchObject({
      message: "Compte de destination indisponible.",
    });
    expect(await all()).toEqual([]);
  });

  test("pose le tag choisi des deux côtés quand il y a cours", async () => {
    await transfer({ tagId: "loisirs" });

    expect((await all()).map((row) => [row.tagId, row.isManualEdit])).toEqual([
      ["loisirs", true],
      ["loisirs", true],
    ]);
  });

  test("n'impose pas ce tag à un compte joint dont une autre personne est référente", async () => {
    await share("commun", "mallory");
    await addRule("épargne", { tagId: "secret" }, "mallory");

    await transfer({ destinationId: "commun", tagId: "loisirs" });

    expect(await only("perso")).toMatchObject({ tagId: "loisirs", isManualEdit: true });
    expect(await only("commun")).toMatchObject({ tagId: "secret", isManualEdit: false });
  });

  test("reporte le montant et la date sur l'autre mouvement", async () => {
    await transfer();

    expect(await edit((await only("livret")).id, { amount: "99", date: "2026-04-01" })).toEqual({
      status: "success",
      message: "Virement mis à jour sur les deux comptes.",
    });

    expect(await only("perso")).toMatchObject({
      amount: -9900,
      date: new Date("2026-04-01T00:00:00Z"),
    });
    expect(await only("livret")).toMatchObject({ amount: 9900 });
  });

  test("garde libellé et tag propres à chaque côté", async () => {
    await transfer();

    expect(await edit((await only("perso")).id, { customLabel: "Vers livret" })).toMatchObject({
      message: "Opération mise à jour.",
    });

    expect((await only("livret")).customLabel).toBeNull();
  });

  test("demande confirmation avant de retirer le mouvement lié", async () => {
    await transfer();
    const { id } = await only("perso");

    expect(await edit(id, { type: "EXPENSE" })).toEqual({
      status: "error",
      message: "Cochez la case pour confirmer le retrait du mouvement lié.",
    });
    expect(await all()).toHaveLength(2);

    expect(await edit(id, { type: "EXPENSE", confirmUnlink: "on" })).toEqual({
      status: "success",
      message: "Opération mise à jour ; le mouvement lié a été retiré.",
    });
    expect(await all()).toEqual([
      expect.objectContaining({ id, type: "EXPENSE", amount: -1250, transferId: null }),
    ]);
  });

  test("masque au lieu d'effacer un mouvement lié qui vient d'un relevé", async () => {
    await transfer();
    await prisma.transaction.updateMany({
      where: { accountId: "livret" },
      data: { importHash: "releve" },
    });

    await edit((await only("perso")).id, { type: "INCOME", confirmUnlink: "on" });

    expect(await only("perso")).toMatchObject({ amount: 1250, type: "INCOME" });
    expect(await only("livret")).toMatchObject({ transferId: null });
    expect((await only("livret")).hiddenAt).toBeInstanceOf(Date);
  });

  test("supprime les deux mouvements", async () => {
    await transfer();

    expect(
      await run("removeTransaction", { transactionId: (await only()).id, mode: "delete" }),
    ).toEqual({ status: "success", message: "Les deux mouvements du virement sont supprimés." });

    expect(await all()).toEqual([]);
  });

  test("redevient une opération simple quand l'autre compte a disparu", async () => {
    await transfer();
    await prisma.account.delete({ where: { id: "livret" } });

    expect(await edit((await only()).id, { amount: "5" })).toMatchObject({
      message: "Opération mise à jour.",
    });
  });
});

describe("virement vers un compte auquel l'autre membre n'a pas accès", () => {
  const LOCKED = {
    status: "error",
    message:
      "Ce virement est lié à un compte archivé ou auquel vous n'avez pas accès : son montant, sa date, son type et sa suppression sont bloqués.",
  };

  beforeEach(async () => {
    await share("commun");
    await transfer({ destinationId: "commun" });
    signInAs("mallory");
  });

  test.each<Record<string, string>>([
    { amount: "999" },
    { date: "2026-01-02" },
    { type: "INCOME", confirmUnlink: "on" },
  ])("bloque la modification %o, sans toucher le compte privé", async (change) => {
    const before = await all();

    expect(await edit((await only("commun")).id, change)).toEqual(LOCKED);

    expect(await all()).toEqual(before);
  });

  test.each(["delete", "hide"])("bloque aussi « %s »", async (mode) => {
    const before = await all();

    expect(
      await run("removeTransaction", { transactionId: (await only("commun")).id, mode }),
    ).toEqual(LOCKED);

    expect(await all()).toEqual(before);
  });

  test("laisse corriger le libellé de son côté", async () => {
    expect(await edit((await only("commun")).id, { customLabel: "Provision" })).toMatchObject({
      status: "success",
    });
    expect((await only("perso")).customLabel).toBeNull();
  });

  test("ne nomme pas le compte privé, qu'elle ne peut pas atteindre", async () => {
    const page = await actions.searchHistory(filters({ accountId: "commun" }));

    expect(page?.rows[0]?.transfer).toEqual({ accountName: null, canChange: false });
    expect(await actions.searchHistory(filters())).toBeNull();
    expect(await edit((await only("perso")).id, { amount: "1" })).toMatchObject({
      message: "Opération introuvable.",
    });
  });

  test("bloque aussi le propriétaire quand l'autre compte est archivé", async () => {
    signInAs("alice");
    await prisma.account.update({ where: { id: "perso" }, data: { isActive: false } });

    expect(await edit((await only("commun")).id, { amount: "1" })).toEqual(LOCKED);
    const page = await actions.searchHistory(filters({ accountId: "commun" }));
    expect(page?.rows[0]?.transfer).toEqual({ accountName: "Compte perso", canChange: false });
  });
});

describe("compte joint", () => {
  beforeEach(async () => {
    await share("commun");
    await create({ accountId: "commun", tagId: "courses", label: "Marché" });
    signInAs("mallory");
  });

  test("laisse l'autre membre saisir, modifier et supprimer", async () => {
    const first = (await only("commun")).id;
    expect(await create({ accountId: "commun", label: "Pharmacie" })).toMatchObject({
      status: "success",
    });
    expect(await edit(first, { amount: "20" })).toMatchObject({ status: "success" });
    expect(await run("removeTransaction", { transactionId: first, mode: "delete" })).toEqual({
      status: "success",
      message: "Opération supprimée.",
    });
  });

  test("ne lui propose que les tags du référent déjà visibles sur le compte", async () => {
    const entry = await queries.listEntryAccounts(people.mallory.id);

    expect(entry.find((account) => account.id === "commun")?.tags).toEqual([
      { id: "courses", name: "courses", color: "#000000" },
    ]);
    const overview = await queries.getAccountOverview(people.mallory.id, "commun");
    expect(overview?.tagChoices.map((tag) => tag.id)).toEqual(["courses"]);
    expect(entry.map((account) => account.id).sort()).toEqual(["chez-mallory", "commun"]);
  });

  test("lui laisse poser un tag déjà visible", async () => {
    expect(await create({ accountId: "commun", tagId: "courses" })).toMatchObject({
      status: "success",
    });
  });

  test.each(["prive", "secret"])("lui refuse le tag %s, à la saisie et après", async (tagId) => {
    const refusal = { status: "error", message: "Tag indisponible sur ce compte." };

    expect(await create({ accountId: "commun", tagId })).toEqual(refusal);
    expect(await edit((await only("commun")).id, { tagId })).toEqual(refusal);
  });

  test("laisse le référent choisir parmi tous ses tags", async () => {
    const overview = await queries.getAccountOverview(people.alice.id, "commun");

    expect(overview?.tagChoices.map((tag) => tag.id)).toEqual(["courses", "loisirs", "prive"]);
  });

  test("catégorise ses saisies avec les règles du référent seulement", async () => {
    await addRule("pharmacie", { tagId: "loisirs" });
    await addRule("pharmacie", { tagId: "secret" }, "mallory");

    await create({ accountId: "commun", label: "Pharmacie" });

    const rows = await prisma.transaction.findMany({ where: { tagId: "loisirs" } });
    expect(rows).toHaveLength(1);
    expect(await prisma.transaction.count({ where: { tagId: "secret" } })).toBe(0);
  });

  test("ne lui laisse plus rien après la fin du partage", async () => {
    const { id } = await only("commun");
    const fields = await unchanged(id);
    await prisma.accountMember.deleteMany({ where: { userId: people.mallory.id, accountId: "commun" } });

    expect(await run("updateTransaction", fields)).toMatchObject({
      message: "Opération introuvable.",
    });
    expect(await run("removeTransaction", { transactionId: id, mode: "delete" })).toMatchObject({
      message: "Opération introuvable.",
    });
    expect(await actions.searchHistory(filters({ accountId: "commun" }))).toBeNull();
    expect(await queries.getAccountOverview(people.mallory.id, "commun")).toBeNull();
  });
});

describe("modification", () => {
  test("ne verrouille pas l'opération quand ni le tag ni le libellé ne changent", async () => {
    await addRule("boulang", { tagId: "courses", replacementLabel: encrypt("Pain") });
    await create();

    await edit((await only()).id, { amount: "13", date: "2026-03-11" });

    expect(await only()).toMatchObject({ amount: -1300, isManualEdit: false });
  });

  test.each<Record<string, string>>([
    { tagId: "loisirs" },
    { customLabel: "Viennoiseries" },
    { customLabel: "" },
  ])(
    "verrouille l'opération après %o : les règles ne la touchent plus",
    async (change) => {
      await addRule("boulang", { tagId: "courses", replacementLabel: encrypt("Pain") });
      await create();
      await edit((await only()).id, change);
      const after = await only();
      expect(after.isManualEdit).toBe(true);

      await reapplyRules(people.alice.id, [{ pattern: "boulang", accountId: null }]);

      expect(await only()).toEqual(after);
    },
  );

  test("permet de retirer le tag", async () => {
    await create({ tagId: "courses" });

    await edit((await only()).id, { tagId: "" });

    expect(await only()).toMatchObject({ tagId: null, isManualEdit: true });
  });

  test("ne modifie jamais le libellé bancaire, même si on l'envoie", async () => {
    await addImported("releve");
    const before = await only();

    await edit("releve", { rawLabel: "falsifié", customLabel: "Courses", importHash: "autre" });

    const after = await only();
    expect(after.rawLabel).toBe(before.rawLabel);
    expect(after.importHash).toBe("hash-releve");
    expect(after.status).toBe("CONFIRMED");
    // Le jour n'ayant pas changé, l'heure du relevé est conservée.
    expect(after.date).toEqual(before.date);
  });

  test.each([
    ["INCOME", "EXPENSE", -3000, 3000],
    ["EXPENSE", "INTERNAL_TRANSFER", -3000, -3000],
    ["INTERNAL_TRANSFER", "INTERNAL_TRANSFER", 3000, 3000],
  ])("passe en %s en gardant un signe cohérent", async (type, from, amount, expected) => {
    await addImported("releve", { type: from, amount });

    await edit("releve", { type });

    expect(await only()).toMatchObject({ type, amount: expected });
  });

  test("remplace un libellé de substitution illisible seulement si on en saisit un", async () => {
    await addImported("releve", { customLabel: "corrompu" });
    await edit("releve", { customLabel: "" });
    expect(await only()).toMatchObject({ customLabel: "corrompu", isManualEdit: false });

    await edit("releve", { customLabel: "Courses" });

    expect(decrypt((await only()).customLabel!)).toBe("Courses");
  });

  test("refuse une version dépassée", async () => {
    await create();
    const { id } = await only();
    const stale = await unchanged(id);
    await edit(id, { amount: "50" });

    expect(await run("updateTransaction", { ...stale, amount: "1" })).toEqual({
      status: "error",
      message: "Cette opération a changé depuis son affichage : rouvrez-la avant de la modifier.",
    });
    expect(await only()).toMatchObject({ amount: -5000 });
  });

  test("n'écrase pas un changement survenu pendant l'écriture", async () => {
    await create();
    const { id } = await only();
    const original = prisma.$transaction.bind(prisma);
    const spy = vi.spyOn(prisma, "$transaction").mockImplementationOnce((async (
      work: Parameters<typeof original>[0],
    ) => {
      await prisma.transaction.update({
        where: { id },
        data: { amount: -1, updatedAt: new Date("2030-01-01") },
      });
      return original(work as never);
    }) as never);

    expect(await edit(id, { amount: "7" })).toMatchObject({ status: "error" });

    expect(await only()).toMatchObject({ amount: -1 });
    spy.mockRestore();
  });

  test.each([
    [{ transactionId: "" }, "Identifiant requis."],
    [{ amount: "-1" }, "Indiquez un montant positif, par exemple 12,50."],
    [{ version: "x".repeat(41) }, "Opération à recharger."],
  ])("refuse les champs %o", async (change, message) => {
    await create();

    expect(await edit((await only()).id, change)).toMatchObject({ message });
  });
});

describe("suppression et masquage", () => {
  test("efface une saisie manuelle, qu'on ne peut pas masquer", async () => {
    await create();
    const { id } = await only();

    expect(await run("removeTransaction", { transactionId: id, mode: "hide" })).toEqual({
      status: "error",
      message: "Seule une opération importée peut être masquée.",
    });
    expect(await run("removeTransaction", { transactionId: id, mode: "delete" })).toEqual({
      status: "success",
      message: "Opération supprimée.",
    });
    expect(await all()).toEqual([]);
  });

  test("masque une opération importée : hors solde et hors historique, trace gardée", async () => {
    await addImported("releve", { tagId: "courses" });
    expect(await balance()).toBe(7000);

    expect(await run("removeTransaction", { transactionId: "releve", mode: "hide" })).toEqual({
      status: "success",
      message: "Opération masquée.",
    });

    expect(await balance()).toBe(10_000);
    expect(await found()).toEqual([]);
    expect(await found({ status: "hidden" })).toEqual(["CB CARREFOUR CITY"]);
    expect(await only()).toMatchObject({ importHash: "hash-releve" });
    expect((await listTags(people.alice.id)).find((tag) => tag.id === "courses")).toMatchObject({
      transactionCount: 0,
    });
    // L'empreinte réservée empêche un nouvel import de la recréer.
    await expect(addImported("copie", { importHash: "hash-releve" })).rejects.toThrow();
  });

  test("ne modifie ni ne recalcule une opération masquée", async () => {
    await addImported("releve", { hiddenAt: new Date() });
    await addRule("carrefour", { tagId: "courses" });

    expect(await reapplyRules(people.alice.id, [{ pattern: "carrefour", accountId: null }])).toBe(0);
    expect(await edit("releve", { amount: "1" })).toMatchObject({
      message: "Opération introuvable.",
    });
    expect(
      await run("removeTransaction", { transactionId: "releve", mode: "delete" }),
    ).toMatchObject({ message: "Opération introuvable." });
  });

  test("laisse supprimer définitivement une opération importée", async () => {
    await addImported("releve");

    await run("removeTransaction", { transactionId: "releve", mode: "delete" });

    expect(await all()).toEqual([]);
  });

  test("restaure et applique les règles actuelles", async () => {
    await addImported("releve", { hiddenAt: new Date() });
    await addRule("carrefour", { tagId: "courses" });

    expect(await run("restoreTransaction", { transactionId: "releve" })).toEqual({
      status: "success",
      message: "Opération restaurée.",
    });

    expect(await only()).toMatchObject({ hiddenAt: null, tagId: "courses" });
    expect(await balance()).toBe(7000);
  });

  test.each([
    { isManualEdit: true, tagId: "loisirs" },
    { rawLabel: "corrompu", tagId: "loisirs" },
  ])("restaure sans recalculer %o", async (extra) => {
    await addImported("releve", { hiddenAt: new Date(), ...extra });
    await addRule("carrefour", { tagId: "courses" });

    await run("restoreTransaction", { transactionId: "releve" });

    expect(await only()).toMatchObject({ hiddenAt: null, tagId: "loisirs" });
  });

  test("masque et restaure les deux côtés d'un virement importé", async () => {
    await transfer();
    await prisma.transaction.updateMany({
      where: { accountId: "perso" },
      data: { importHash: "releve" },
    });
    const { id } = await only();

    expect(await run("removeTransaction", { transactionId: id, mode: "hide" })).toMatchObject({
      message: "Les deux mouvements du virement sont masqués.",
    });
    expect([await balance("perso"), await balance("livret")]).toEqual([10_000, 10_000]);

    await run("restoreTransaction", { transactionId: id });

    expect([await balance("perso"), await balance("livret")]).toEqual([8750, 11_250]);
  });

  test("ne restaure pas un virement dont l'autre compte est archivé", async () => {
    await transfer();
    await prisma.transaction.updateMany({ data: { hiddenAt: new Date() } });
    await prisma.account.update({ where: { id: "livret" }, data: { isActive: false } });

    expect(
      await run("restoreTransaction", { transactionId: (await only()).id }),
    ).toMatchObject({ status: "error" });
    expect((await only()).hiddenAt).not.toBeNull();
  });

  test("garde en lecture seule un compte archivé", async () => {
    await create();
    const { id } = await only();
    await prisma.account.update({ where: { id: "perso" }, data: { isActive: false } });

    expect(await edit(id, { amount: "1" })).toMatchObject({ message: "Opération introuvable." });
    expect(await run("removeTransaction", { transactionId: id, mode: "delete" })).toMatchObject({
      status: "error",
    });
    expect(await found()).toEqual(["Boulangerie"]);
  });

  test.each([
    ["removeTransaction", { transactionId: "t", mode: "oublier" }],
    ["restoreTransaction", { transactionId: "../x" }],
    ["restoreTransaction", { transactionId: "inconnue" }],
  ] as const)("%s refuse %o", async (name, data) => {
    expect(await run(name, data)).toMatchObject({ status: "error" });
  });
});

describe("solde et en-tête", () => {
  test("additionne les statuts comptés depuis la date de départ", async () => {
    await addImported("avant", { date: new Date("2025-12-31T23:00:00Z"), amount: -1 });
    await addImported("jour-j", { date: new Date("2026-01-01T00:00:00Z"), amount: -100 });
    await addImported("rapproche", { status: "RECONCILED", amount: 500 });
    await addImported("masquee", { hiddenAt: new Date(), amount: -9999 });
    await create({ amount: "2" });

    expect(await queries.getAccountOverview(people.alice.id, "perso")).toMatchObject({
      name: "Compte perso",
      balance: 10_000 - 100 + 500 - 200,
      pendingCount: 1,
      isActive: true,
    });
    const page = await actions.searchHistory(filters());
    expect(page?.rows.map((row) => row.isCounted)).toEqual([true, true, true, false]);
  });

  test("figure aussi dans la liste des comptes, pour ses seuls membres", async () => {
    await create({ amount: "2" });

    const mine = await listAccountSummaries(people.alice.id);

    expect(mine.find((account) => account.id === "perso")?.balance).toBe(9800);
    expect(mine.find((account) => account.id === "livret")?.balance).toBe(10_000);
    expect((await listAccountSummaries(people.mallory.id)).map((account) => account.id)).toEqual([
      "chez-mallory",
    ]);
  });

  test("vaut le solde initial sans opération", async () => {
    expect(await balance()).toBe(10_000);
  });
});

describe("historique", () => {
  beforeEach(async () => {
    await addImported("carrefour", { customLabel: encrypt("Courses du mois"), tagId: "courses" });
    await create({ label: "Péage A10", date: "2026-03-01" });
    await transfer({ label: "Mise de côté", date: "2026-03-20" });
    await addImported("illisible", {
      rawLabel: "corrompu",
      date: new Date("2026-01-05T00:00:00Z"),
    });
  });

  test("va du plus récent au plus ancien et décrit chaque ligne", async () => {
    const page = await actions.searchHistory(filters());

    expect(page?.hasMore).toBe(false);
    expect(page?.rows.map((row) => row.rawLabel)).toEqual([
      "Mise de côté",
      "Péage A10",
      "CB CARREFOUR CITY",
      "Libellé illisible",
    ]);
    expect(page?.rows[2]).toMatchObject({
      customLabel: "Courses du mois",
      tag: { id: "courses" },
      isImported: true,
      transfer: null,
    });
    expect(page?.rows[0]?.transfer).toEqual({ accountName: "Compte livret", canChange: true });
  });

  test.each([
    [{ search: "carrefour" }, ["CB CARREFOUR CITY"]],
    [{ search: "COURSES du" }, ["CB CARREFOUR CITY"]],
    [{ search: "peage" }, ["Péage A10"]],
    [{ search: "introuvable" }, []],
    [{ from: "2026-03-01", to: "2026-03-01" }, ["Péage A10"]],
    [{ to: "2026-02-15" }, ["CB CARREFOUR CITY", "Libellé illisible"]],
    [{ from: "2026-03-02" }, ["Mise de côté"]],
    [{ tagId: "courses" }, ["CB CARREFOUR CITY"]],
    [{ status: "manual" }, ["Mise de côté", "Péage A10"]],
    [{ status: "transfers" }, ["Mise de côté"]],
    [{ status: "manual", search: "a10" }, ["Péage A10"]],
  ])("filtre avec %o", async (change, expected) => {
    expect(await found(change)).toEqual(expected);
  });

  test("propose au filtre les seuls tags présents", async () => {
    const overview = await queries.getAccountOverview(people.alice.id, "perso");

    expect(overview?.usedTags.map((tag) => tag.id)).toEqual(["courses"]);
  });

  test.each([{ status: "tout" }, { limit: 1 }, { limit: 6000 }, { from: "hier" }])(
    "ignore des filtres invalides : %o",
    async (change) => {
      expect(await actions.searchHistory(filters(change))).toBeNull();
    },
  );

  test("limite les lignes et cherche au-delà d'un lot de lecture", async () => {
    const total = queries.SEARCH_BATCH_SIZE + 5;
    await prisma.transaction.createMany({
      data: Array.from({ length: total }, (_, index) => ({
        accountId: "livret",
        amount: -1,
        date: new Date("2026-02-01T00:00:00Z"),
        type: "EXPENSE",
        status: "CONFIRMED",
        rawLabel: encrypt(index % 100 === 0 ? `cible ${index}` : `autre ${index}`),
      })),
    });

    const first = await actions.searchHistory(filters({ accountId: "livret" }));
    expect(first?.rows).toHaveLength(50);
    expect(first?.hasMore).toBe(true);
    expect(await found({ accountId: "livret", search: "cible" })).toHaveLength(6);
    const many = await actions.searchHistory(filters({ accountId: "livret", search: "autre" }));
    expect(many?.rows).toHaveLength(50);
    expect(many?.hasMore).toBe(true);
  });
});

describe("actions en lot", () => {
  /**
   * Envoie une action en lot ; chaque identifiant devient un champ répété. Les espaces
   * insécables des messages sont ramenées à des espaces, pour des attentes lisibles.
   */
  const bulk = async (ids: string[], fields: Record<string, string>) => {
    const data = formData({ accountId: "perso", ...fields });
    for (const id of ids) data.append("transactionIds", id);
    const result = await actions.bulkTransactions(initialActionState, data);
    return "message" in result ? { ...result, message: result.message.replace(/\s/g, " ") } : result;
  };
  const rowOf = (id: string) => prisma.transaction.findUniqueOrThrow({ where: { id } });
  const exists = async (id: string) => (await prisma.transaction.count({ where: { id } })) === 1;

  /** Trois saisies manuelles : `a`, `b` et `c`. */
  async function addManual() {
    for (const id of ["a", "b", "c"]) {
      await prisma.transaction.create({
        data: {
          id,
          accountId: "perso",
          amount: -1000,
          date: new Date("2026-03-10T00:00:00Z"),
          type: "EXPENSE",
          status: "MANUAL",
          rawLabel: encrypt(`Saisie ${id}`),
        },
      });
    }
  }

  test("pose un tag sur plusieurs opérations, qui ne sont plus recalculées par les règles", async () => {
    await addManual();

    expect(await bulk(["a", "b"], { operation: "tag", tagId: "courses" })).toEqual({
      status: "success",
      message: "2 opérations modifiées.",
    });

    expect(await rowOf("a")).toMatchObject({ tagId: "courses", isManualEdit: true });
    expect(await rowOf("b")).toMatchObject({ tagId: "courses", isManualEdit: true });
    expect(await rowOf("c")).toMatchObject({ tagId: null, isManualEdit: false });
    expect(revalidatePath).toHaveBeenCalledWith("/", "layout");
  });

  test("retire le tag quand aucun n'est donné", async () => {
    await addManual();
    await bulk(["a", "b"], { operation: "tag", tagId: "courses" });

    expect(await bulk(["a"], { operation: "tag", tagId: "" })).toEqual({
      status: "success",
      message: "1 opération modifiée.",
    });

    expect((await rowOf("a")).tagId).toBeNull();
    expect((await rowOf("b")).tagId).toBe("courses");
  });

  test("refuse le tag d'une autre personne, sans rien modifier", async () => {
    await addManual();

    expect(await bulk(["a"], { operation: "tag", tagId: "secret" })).toEqual({
      status: "error",
      message: "Tag indisponible sur ce compte.",
    });

    expect(await rowOf("a")).toMatchObject({ tagId: null, isManualEdit: false });
  });

  test("pose, puis retire, un libellé chiffré séparément sur chaque opération", async () => {
    await addManual();

    expect(await bulk(["a", "b"], { operation: "label", customLabel: "  Sorties  " })).toEqual({
      status: "success",
      message: "2 opérations modifiées.",
    });

    const [first, second] = [await rowOf("a"), await rowOf("b")];
    expect(tryDecrypt(first.customLabel!)).toBe("Sorties");
    expect(tryDecrypt(second.customLabel!)).toBe("Sorties");
    expect(first.customLabel).not.toBe(second.customLabel);
    expect(first.isManualEdit).toBe(true);
    // Le libellé d'origine n'est jamais touché.
    expect(tryDecrypt(first.rawLabel)).toBe("Saisie a");

    await bulk(["a", "b"], { operation: "label", customLabel: "" });
    expect((await rowOf("a")).customLabel).toBeNull();
    expect((await rowOf("b")).customLabel).toBeNull();
  });

  test("compte les opérations ignorées : autre compte, masquée, introuvable", async () => {
    await addManual();
    await addImported("masquee", { hiddenAt: new Date() });
    await prisma.transaction.create({
      data: {
        id: "ailleurs",
        accountId: "livret",
        amount: -500,
        date: new Date("2026-03-10T00:00:00Z"),
        type: "EXPENSE",
        status: "MANUAL",
        rawLabel: encrypt("Autre compte"),
      },
    });

    expect(
      await bulk(["a", "masquee", "ailleurs", "inconnue"], { operation: "tag", tagId: "courses" }),
    ).toEqual({ status: "success", message: "1 opération modifiée. 3 autres ignorées." });

    expect((await rowOf("masquee")).tagId).toBeNull();
    expect((await rowOf("ailleurs")).tagId).toBeNull();
    expect(await bulk(["inconnue"], { operation: "label", customLabel: "X" })).toEqual({
      status: "error",
      message: "Opération introuvable.",
    });
  });

  test("n'envoie qu'une fois une opération sélectionnée deux fois", async () => {
    await addManual();

    expect(await bulk(["a", "a"], { operation: "tag", tagId: "courses" })).toMatchObject({
      message: "1 opération modifiée.",
    });
  });

  test("refuse un compte archivé ou d'une autre personne", async () => {
    await addManual();
    await prisma.account.update({ where: { id: "perso" }, data: { isActive: false } });
    expect(await bulk(["a"], { operation: "tag", tagId: "courses" })).toEqual({
      status: "error",
      message: "Compte indisponible.",
    });
    expect(await bulk(["a"], { operation: "delete", mode: "delete" })).toEqual({
      status: "error",
      message: "Opération introuvable.",
    });

    await prisma.account.update({ where: { id: "perso" }, data: { isActive: true } });
    signInAs("mallory");
    expect(await bulk(["a"], { operation: "label", customLabel: "X" })).toEqual({
      status: "error",
      message: "Compte indisponible.",
    });
    expect(await bulk(["a"], { operation: "delete", mode: "delete" })).toMatchObject({
      message: "Opération introuvable.",
    });
    expect(await exists("a")).toBe(true);
    expect(await rowOf("a")).toMatchObject({ tagId: null, customLabel: null });
  });

  test("supprime plusieurs saisies, et leur virement lié avec elles", async () => {
    await addManual();
    await transfer();
    const sent = await prisma.transaction.findFirstOrThrow({ where: { accountId: "perso", type: "INTERNAL_TRANSFER" } });

    expect(await bulk(["a", "b", sent.id], { operation: "delete", mode: "delete" })).toEqual({
      status: "success",
      message: "3 opérations supprimées.",
    });

    expect(await prisma.transaction.count({ where: { accountId: "livret" } })).toBe(0);
    expect(await exists("c")).toBe(true);
    expect(await exists("a")).toBe(false);
  });

  test("masque les opérations importées et supprime les saisies du même lot", async () => {
    await addManual();
    await addImported("releve");

    expect(await bulk(["a", "releve"], { operation: "delete", mode: "hide" })).toEqual({
      status: "success",
      message: "2 opérations retirées.",
    });

    expect(await exists("a")).toBe(false);
    expect((await rowOf("releve")).hiddenAt).not.toBeNull();
  });

  test("supprime pour de bon une opération importée si on le demande", async () => {
    await addImported("releve");

    await bulk(["releve"], { operation: "delete", mode: "delete" });

    expect(await exists("releve")).toBe(false);
  });

  test("ignore un virement dont l'autre compte est archivé, sans arrêter les autres", async () => {
    await addManual();
    await transfer();
    const sent = await prisma.transaction.findFirstOrThrow({ where: { accountId: "perso", type: "INTERNAL_TRANSFER" } });
    await prisma.account.update({ where: { id: "livret" }, data: { isActive: false } });

    expect(await bulk(["a", sent.id], { operation: "delete", mode: "delete" })).toEqual({
      status: "success",
      message: "1 opération supprimée. 1 autre ignorée.",
    });
    expect(await exists(sent.id)).toBe(true);

    expect(await bulk([sent.id], { operation: "delete", mode: "delete" })).toMatchObject({
      status: "error",
      message: expect.stringContaining("compte archivé"),
    });
  });

  test("valide la demande avant d'agir", async () => {
    await addManual();
    const many = Array.from({ length: 5001 }, (_, index) => `id${index}`);

    expect(await bulk([], { operation: "tag", tagId: "courses" })).toEqual({
      status: "error",
      message: "Sélectionnez au moins une opération.",
    });
    expect(await bulk(many, { operation: "tag", tagId: "courses" })).toMatchObject({
      message: "Trop d'opérations sélectionnées.",
    });
    expect(await bulk(["a"], { operation: "inconnue" })).toMatchObject({
      message: "Action en lot inconnue.",
    });
    expect(await bulk(["a"], { operation: "delete", mode: "" })).toMatchObject({
      message: "Choisissez entre masquer et supprimer.",
    });
    expect(await bulk(["a"], { operation: "label", customLabel: "x".repeat(201) })).toMatchObject({
      message: "La saisie est limitée à 200 caractères.",
    });
    expect(await bulk(["a b"], { operation: "tag", tagId: "courses" })).toMatchObject({
      message: "Identifiant invalide.",
    });
    expect(await rowOf("a")).toMatchObject({ tagId: null });
  });
});

describe("accès", () => {
  test.each([
    "createTransaction",
    "updateTransaction",
    "removeTransaction",
    "restoreTransaction",
    "bulkTransactions",
  ] as const)(
    "%s exige une session",
    async (name) => {
      requestState.cookie = "";

      await expect(run(name, {})).rejects.toEqual(new RedirectSignal("/login"));
    },
  );

  test("la recherche exige une session", async () => {
    requestState.cookie = "";

    await expect(actions.searchHistory(filters())).rejects.toEqual(new RedirectSignal("/login"));
  });

  test("n'atteint jamais les opérations d'une autre personne", async () => {
    await create();
    const { id } = await only();
    const fields = await unchanged(id);
    signInAs("mallory");

    for (const attempt of [
      run("updateTransaction", { ...fields, amount: "1" }),
      run("removeTransaction", { transactionId: id, mode: "delete" }),
      run("restoreTransaction", { transactionId: id }),
    ]) {
      expect(await attempt).toEqual({ status: "error", message: "Opération introuvable." });
    }
    expect(await actions.searchHistory(filters())).toBeNull();
    expect(await only()).toMatchObject({ amount: -1250 });
  });

  test("date la suppression masquée de l'instant donné", async () => {
    await addImported("releve");
    const now = new Date("2026-05-05T10:00:00Z");

    await service.removeOwnTransaction(people.alice.id, "releve", "hide", now);

    expect((await only()).hiddenAt).toEqual(now);
  });
});
