import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, test, vi } from "vitest";
import { initialActionState } from "@/actions/action-state";
import type { ImportDecision, ImportPreview } from "@/lib/import/preview";
import type { ImportLine } from "@/lib/import/types";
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

// Toutes les opérations de ces tests sont inventées : le dépôt est public.

const database = await createTestDatabase();
const { Prisma } = await import("@/generated/prisma/client");
const { auth } = await import("@/lib/auth/server");
const { decrypt, encrypt } = await import("@/lib/crypto");
const { prisma } = await import("@/lib/prisma");
const { confirmImport, previewImport } = await import("@/actions/import");
const ruleActions = await import("@/actions/rules");
const transactionActions = await import("@/actions/transactions");
const { listImportAccounts } = await import("@/lib/import/queries");
const { computeBalance } = await import("@/lib/transactions/balance");

type Who = "alice" | "mallory";
let people: Record<Who, Person>;

const signInAs = (who: Who) => {
  requestState.cookie = people[who].cookie;
};

/** Compte créé le 1er janvier 2026 avec 1 000 €. */
async function addAccount(id: string, change: Record<string, unknown> = {}, owner: Who = "alice") {
  await prisma.account.create({
    data: {
      id,
      name: encrypt(`Compte ${id}`),
      type: "CHECKING",
      scope: "PERSONAL",
      initialBalance: 100_000,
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

const day = (value: string) => new Date(`${value}T00:00:00Z`);

/** Saisie manuelle, telle que l'enregistre le formulaire. */
const addManual = (
  id: string,
  { label = "Café", date = "2026-03-10", ...change }: Record<string, unknown> = {},
) =>
  prisma.transaction.create({
    data: {
      id,
      accountId: "perso",
      amount: -250,
      type: "EXPENSE",
      status: "MANUAL",
      rawLabel: encrypt(label as string),
      date: day(date as string),
      ...change,
    },
  });

/** Règle d'alice, ou de la personne désignée ; son libellé est chiffré comme par le service. */
const addRule = (
  pattern: string,
  { replacementLabel, ...change }: Record<string, unknown>,
  who: Who = "alice",
) =>
  prisma.rule.create({
    data: {
      userId: people[who].id,
      pattern: encrypt(pattern),
      ...(replacementLabel ? { replacementLabel: encrypt(replacementLabel as string) } : {}),
      ...change,
    },
  });

/** Ligne de relevé inventée. */
const line = (change: Partial<ImportLine> = {}): ImportLine => ({
  date: "2026-03-10",
  purchaseDate: null,
  amount: -250,
  label: "ACHAT CB CAFE DU PORT",
  bankId: null,
  stamp: null,
  ...change,
});

const request = (lines: ImportLine[], accountId = "perso") => ({
  accountId,
  source: "LBP_CSV",
  lines,
});

/** Récapitulatif attendu comme possible. */
async function preview(lines: ImportLine[], accountId = "perso"): Promise<ImportPreview> {
  const result = await previewImport(request(lines, accountId));
  if (result.status !== "ready") throw new Error(result.message);
  return result.preview;
}

/** Valide d'après un récapitulatif. */
const confirm = (
  lines: ImportLine[],
  shown: ImportPreview,
  decisions: ImportDecision[] = [],
  accountId = "perso",
) => confirmImport({ ...request(lines, accountId), digest: shown.digest, decisions });

/** Importe d'un trait, avec les choix donnés. */
const importLines = async (lines: ImportLine[], decisions: ImportDecision[] = []) =>
  confirm(lines, await preview(lines), decisions);

const done = (added: number, merged = 0, duplicates = 0) => ({
  status: "done",
  report: { added, merged, duplicates },
});

const rows = (accountId = "perso") =>
  prisma.transaction.findMany({ where: { accountId }, orderBy: [{ date: "asc" }, { id: "asc" }] });

const find = (id: string) => prisma.transaction.findUniqueOrThrow({ where: { id } });

/** Fait survenir un événement entre le calcul d'un import et son écriture. */
function beforeWrite(event: () => Promise<unknown>) {
  const original = prisma.$transaction.bind(prisma) as (...args: unknown[]) => Promise<never>;
  vi.spyOn(prisma, "$transaction").mockImplementationOnce((async (...args: unknown[]) => {
    await event();
    return original(...args);
  }) as typeof prisma.$transaction);
}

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
    ["sorties", "alice"],
    ["secret", "mallory"],
  ] as const) {
    await prisma.tag.create({
      data: { id, name: id, color: "#123456", nature: "PLEASURE", userId: people[who].id },
    });
  }
  await addAccount("perso");
});

afterEach(() => {
  vi.restoreAllMocks();
});

afterAll(async () => {
  vi.unstubAllGlobals();
  await prisma.$disconnect();
  await database.remove();
});

describe("accès", () => {
  test("exige une session pour analyser comme pour valider", async () => {
    requestState.cookie = "";

    await expect(previewImport(request([line()]))).rejects.toBeInstanceOf(RedirectSignal);
    await expect(confirmImport({})).rejects.toBeInstanceOf(RedirectSignal);
  });

  test("ne propose que les comptes actifs, courants, professionnels ou d'épargne", async () => {
    await addAccount("pro", { type: "PRO" });
    await addAccount("livret", { type: "SAVINGS" });
    for (const type of ["PEA", "PEE", "CRYPTO"]) await addAccount(type.toLowerCase(), { type });
    await addAccount("archive", { isActive: false });
    await addAccount("autrui", {}, "mallory");
    await share("livret");

    const accounts = await listImportAccounts(people.alice.id);

    expect(accounts.map(({ id }) => id).sort()).toEqual(["livret", "perso", "pro"]);
    expect(accounts.find(({ id }) => id === "livret")).toEqual({
      id: "livret",
      name: "Compte livret",
      type: "SAVINGS",
      currency: "EUR",
      isShared: true,
    });
  });

  test.each([
    ["le compte d'une autre personne", "autrui", {}],
    ["un compte archivé", "ferme", { isActive: false }],
    ["un PEA, tenu à la main", "bourse", { type: "PEA" }],
  ])("refuse %s, sans rien écrire", async (_case, id, change) => {
    await addAccount(id, change, id === "autrui" ? "mallory" : "alice");
    const refused = { status: "error", message: "Compte indisponible." };

    expect(await previewImport(request([line()], id))).toEqual(refused);
    expect(
      await confirmImport({ ...request([line()], id), digest: "0".repeat(64), decisions: [] }),
    ).toEqual(refused);
    expect(await rows(id)).toEqual([]);
  });

  test("répond de la même façon pour un compte inexistant", async () => {
    expect(await previewImport(request([line()], "inconnu"))).toEqual({
      status: "error",
      message: "Compte indisponible.",
    });
  });

  test("refuse un envoi mal formé", async () => {
    expect(await previewImport(request([line({ amount: 0 })]))).toEqual({
      status: "error",
      message: "Relevé refusé : l'opération 1 contient une valeur invalide.",
    });
    expect(await confirmImport(null)).toMatchObject({ status: "error" });
    expect(revalidatePath).not.toHaveBeenCalled();
  });
});

describe("récapitulatif", () => {
  test("montre ce que les règles donneront, sans rien enregistrer", async () => {
    await addRule("cafe", { tagId: "sorties", replacementLabel: "Café du matin" });
    await addRule("FR76 0000", { isTransfer: true });

    const shown = await preview([
      line(),
      line({ label: "VIREMENT VERS FR76 0000", amount: -25_000, date: "2025-12-31" }),
    ]);

    expect(shown).toMatchObject({
      accountName: "Compte perso",
      duplicates: 0,
      beforeStart: 1,
      areRulesHidden: false,
      merges: [],
      conflicts: [],
    });
    expect(shown.additions).toEqual([
      expect.objectContaining({
        index: 0,
        customLabel: "Café du matin",
        tag: { name: "sorties", color: "#123456" },
        isTransfer: false,
      }),
      expect.objectContaining({ index: 1, customLabel: null, tag: null, isTransfer: true }),
    ]);
    expect(JSON.stringify(shown)).not.toContain("importHash");
    expect(await rows()).toEqual([]);
  });

  test("ne montre pas à l'autre membre l'effet des règles du référent", async () => {
    await share("perso", "alice");
    await addRule("cafe", { tagId: "sorties", replacementLabel: "Privé", isTransfer: true });
    signInAs("mallory");

    const shown = await preview([line()]);

    expect(shown.areRulesHidden).toBe(true);
    expect(shown.additions[0]).toMatchObject({ tag: null, customLabel: null, isTransfer: false });
    expect(JSON.stringify(shown)).not.toMatch(/Privé|sorties/);
    // À la validation, les règles du référent s'appliquent comme toujours.
    expect(await confirm([line()], shown)).toEqual(done(1));
    expect((await rows())[0]).toMatchObject({ tagId: "sorties", type: "INTERNAL_TRANSFER" });
  });
});

describe("nouvelles opérations", () => {
  test("sont confirmées, chiffrées et catégorisées par les règles", async () => {
    await addRule("cafe", { tagId: "sorties", replacementLabel: "Café du matin" });
    await addRule("livret", { isTransfer: true });

    const result = await importLines([
      line(),
      line({ label: "VIREMENT LIVRET", amount: -5000, date: "2026-03-11" }),
      line({ label: "SALAIRE", amount: 150_000, date: "2026-03-12", purchaseDate: null }),
    ]);

    expect(result).toEqual(done(3));
    const [coffee, savings, salary] = await rows();
    expect(coffee).toMatchObject({
      status: "CONFIRMED",
      type: "EXPENSE",
      amount: -250,
      date: day("2026-03-10"),
      tagId: "sorties",
      isManualEdit: false,
      isTypeLocked: false,
      transferId: null,
    });
    expect(coffee!.importHash).toMatch(/^[0-9a-f]{64}$/);
    expect(coffee!.rawLabel).not.toContain("CAFE");
    expect(decrypt(coffee!.rawLabel)).toBe("ACHAT CB CAFE DU PORT");
    expect(decrypt(coffee!.customLabel!)).toBe("Café du matin");
    expect(savings).toMatchObject({ type: "INTERNAL_TRANSFER", customLabel: null, tagId: null });
    expect(salary).toMatchObject({ type: "INCOME" });
    expect(revalidatePath).toHaveBeenCalledWith("/", "layout");
  });

  test("passent par paquets pour un long relevé", async () => {
    const lines = Array.from({ length: 1200 }, (_, index) =>
      line({ label: `OPERATION ${index}`, amount: -100 - index }),
    );

    expect(await importLines(lines)).toEqual(done(1200));
    expect(await prisma.transaction.count()).toBe(1200);
    expect(await importLines(lines)).toEqual(done(0, 0, 1200));
  });

  test("remet le libellé en forme avant de l'enregistrer et de l'identifier", async () => {
    await importLines([line({ label: "ACHAT   CB" })]);

    expect(decrypt((await rows())[0]!.rawLabel)).toBe("ACHAT CB");
    expect((await preview([line({ label: "ACHAT CB" })])).duplicates).toBe(1);
  });
});

describe("doublons de relevé", () => {
  test("sont ignorés à l'import suivant, opérations masquées comprises", async () => {
    const lines = [line(), line({ label: "AUTRE" })];
    await importLines(lines);
    const [first] = await rows();
    await prisma.transaction.update({ where: { id: first!.id }, data: { hiddenAt: new Date() } });

    const shown = await preview([...lines, line({ label: "TROISIEME" })]);

    expect(shown.duplicates).toBe(2);
    expect(shown.additions.map((addition) => addition.index)).toEqual([2]);
    expect(await confirm([...lines, line({ label: "TROISIEME" })], shown)).toEqual(done(1, 0, 2));
    expect(await rows()).toHaveLength(3);
    expect((await find(first!.id)).hiddenAt).not.toBeNull();
  });

  test("n'effacent pas deux opérations identiques, et reconnaissent la suivante", async () => {
    expect(await importLines([line(), line()])).toEqual(done(2));
    expect(await importLines([line(), line(), line()])).toEqual(done(1, 0, 2));
    expect(await rows()).toHaveLength(3);
  });

  test("restent propres à chaque compte", async () => {
    await addAccount("second");
    await importLines([line()]);

    expect((await preview([line()], "second")).duplicates).toBe(0);
  });
});

describe("fusion avec une saisie", () => {
  test("prend le libellé et la date de la banque en gardant ce qui était affiché", async () => {
    await addRule("cafe", { tagId: "courses", replacementLabel: "Libellé de règle" });
    await addManual("m1", { label: "Café avec Inès", tagId: "sorties", isManualEdit: true });
    const before = await computeBalance((await prisma.account.findFirstOrThrow())!);

    const lines = [line({ date: "2026-03-11" })];
    const shown = await preview(lines);

    expect(shown.additions).toEqual([]);
    expect(shown.merges).toEqual([
      {
        line: expect.objectContaining({ index: 0, label: "ACHAT CB CAFE DU PORT" }),
        manual: {
          id: "m1",
          date: "2026-03-10",
          label: "Café avec Inès",
          tag: { name: "sorties", color: "#123456" },
        },
      },
    ]);
    expect(await confirm(lines, shown)).toEqual(done(0, 1));

    const merged = await find("m1");
    expect(merged).toMatchObject({
      status: "RECONCILED",
      date: day("2026-03-11"),
      tagId: "sorties",
      isManualEdit: true,
      type: "EXPENSE",
    });
    expect(decrypt(merged.rawLabel)).toBe("ACHAT CB CAFE DU PORT");
    expect(decrypt(merged.customLabel!)).toBe("Café avec Inès");
    expect(merged.importHash).not.toBeNull();
    expect(await rows()).toHaveLength(1);
    expect(await computeBalance((await prisma.account.findFirstOrThrow())!)).toBe(before);
    // Le relevé suivant reconnaît la saisie rapprochée.
    expect((await preview(lines)).duplicates).toBe(1);
  });

  test("garde un libellé de substitution et complète un tag absent avec les règles", async () => {
    await addRule("cafe", { tagId: "courses" });
    await addManual("m1", { customLabel: encrypt("Mon titre") });

    await importLines([line()]);

    const merged = await find("m1");
    expect(decrypt(merged.customLabel!)).toBe("Mon titre");
    expect(merged.tagId).toBe("courses");
  });

  test("conserve le type choisi à la saisie, même face à une règle de virement", async () => {
    await addRule("cafe", { isTransfer: true });
    await addManual("m1");

    await importLines([line()]);

    expect((await find("m1")).type).toBe("EXPENSE");
  });

  test("compare la saisie au jour de l'achat quand le relevé le donne", async () => {
    await addManual("achat", { date: "2026-03-13", amount: -599 });
    const late = line({ date: "2026-03-17", amount: -599 });

    expect((await preview([late])).merges).toEqual([]);
    expect((await preview([{ ...late, purchaseDate: "2026-03-13" }])).merges).toHaveLength(1);
  });

  test("peut être refusée depuis le récapitulatif : les deux opérations restent", async () => {
    await addManual("m1");

    expect(await importLines([line()], [{ index: 0, action: "create" }])).toEqual(done(1));
    expect(await find("m1")).toMatchObject({ status: "MANUAL", importHash: null });
    expect(await rows()).toHaveLength(2);
  });

  test("ne vise ni les saisies masquées, ni celles d'un autre compte, ni les rapprochées", async () => {
    await addAccount("second");
    await addManual("autre", { accountId: "second" });
    await addManual("masquee", { hiddenAt: new Date() });
    await addManual("rapprochee", { status: "RECONCILED", importHash: "ancienne" });
    await addManual("confirmee", { status: "CONFIRMED", importHash: "releve" });

    const shown = await preview([line()]);

    expect([shown.merges, shown.conflicts]).toEqual([[], []]);
    expect(shown.additions).toHaveLength(1);
  });

  test("tolère une saisie dont le libellé est illisible", async () => {
    await addManual("m1", { rawLabel: "illisible" });

    const shown = await preview([line()]);

    expect(shown.merges[0]?.manual.label).toBe("Libellé illisible");
    expect(await confirm([line()], shown)).toEqual(done(0, 1));
    expect((await find("m1")).customLabel).toBe("illisible");
  });
});

describe("conflits", () => {
  const twins = [line(), line()];

  /** Deux achats identiques au relevé, dont un seul avait été saisi. */
  const prepare = async () => {
    await addManual("m1");
    return preview(twins);
  };

  test("restent en attente tant qu'ils ne sont pas tranchés", async () => {
    const shown = await prepare();

    expect(shown.conflicts.map((conflict) => conflict.candidates.map((c) => c.id))).toEqual([
      ["m1"],
      ["m1"],
    ]);
    expect(await confirm(twins, shown)).toEqual({
      status: "error",
      message:
        "Choix invalides : chaque conflit doit être tranché, et une saisie ne sert qu'une fois.",
    });
    expect(await rows()).toHaveLength(1);
  });

  test("refusent la même saisie pour deux lignes", async () => {
    const shown = await prepare();
    const merge = (index: number): ImportDecision => ({ index, action: "merge", manualId: "m1" });

    expect(await confirm(twins, shown, [merge(0), merge(1)])).toMatchObject({ status: "error" });
    expect((await find("m1")).status).toBe("MANUAL");
  });

  test("enregistrent d'un bloc la fusion choisie et l'opération distincte", async () => {
    const shown = await prepare();

    const result = await confirm(twins, shown, [
      { index: 0, action: "create" },
      { index: 1, action: "merge", manualId: "m1" },
    ]);

    expect(result).toEqual(done(1, 1));
    expect((await rows()).map((row) => row.status).sort()).toEqual(["CONFIRMED", "RECONCILED"]);
    expect((await preview(twins)).duplicates).toBe(2);
  });
});

describe("situation modifiée", () => {
  /** Vérifie qu'un refus propose un nouveau récapitulatif et n'écrit rien. */
  async function expectStale(result: Awaited<ReturnType<typeof confirm>>) {
    expect(result).toMatchObject({
      status: "stale",
      message: expect.stringContaining("Rien n'a été enregistré"),
    });
    return result.status === "stale" ? result.preview : null;
  }

  test.each([
    ["une saisie ajoutée", () => addManual("nouvelle")],
    ["une règle créée", () => addRule("cafe", { tagId: "sorties" })],
    [
      "un référent changé",
      async () => {
        await share("perso", "mallory");
      },
    ],
  ])("après %s, redemande de vérifier", async (_case, event) => {
    const shown = await preview([line()]);
    await event();

    const fresh = await expectStale(await confirm([line()], shown));

    expect(fresh!.digest).not.toBe(shown.digest);
    expect((await rows()).every((row) => row.importHash === null)).toBe(true);
    expect(revalidatePath).not.toHaveBeenCalled();
  });

  test("après la suppression du tag d'une saisie à fusionner, redemande de vérifier", async () => {
    await addManual("m1", { tagId: "sorties" });
    const shown = await preview([line()]);
    await prisma.tag.delete({ where: { id: "sorties" } });

    await expectStale(await confirm([line()], shown));
  });

  test("annule tout si une saisie change pendant l'écriture", async () => {
    await addManual("m1");
    const lines = [line(), line({ label: "AUTRE", amount: -900 })];
    const shown = await preview(lines);
    beforeWrite(() => prisma.transaction.update({ where: { id: "m1" }, data: { amount: -300 } }));

    await expectStale(await confirm(lines, shown));

    // La nouvelle opération, insérée avant l'échec, a été annulée avec le reste.
    expect(await rows()).toHaveLength(1);
  });

  test("n'écrit pas en double si un autre import a devancé celui-ci", async () => {
    const shown = await preview([line()]);
    beforeWrite(async () => {
      await importLines([line()]);
    });

    const fresh = await expectStale(await confirm([line()], shown));

    expect(fresh!.duplicates).toBe(1);
    expect(await rows()).toHaveLength(1);
  });

  test("revérifie le référent au moment d'écrire", async () => {
    const shown = await preview([line()]);
    beforeWrite(() => share("perso", "mallory"));

    await expectStale(await confirm([line()], shown));

    expect(await rows()).toEqual([]);
  });

  test("revérifie l'accès au moment d'écrire", async () => {
    const shown = await preview([line()]);
    beforeWrite(() => prisma.account.update({ where: { id: "perso" }, data: { isActive: false } }));

    expect(await confirm([line()], shown)).toEqual({
      status: "error",
      message: "Compte indisponible.",
    });
    expect(await rows()).toEqual([]);
  });

  test("signale un compte devenu inaccessible quand il faut recalculer", async () => {
    const shown = await preview([line()]);
    vi.spyOn(prisma, "$transaction").mockImplementationOnce((async () => {
      await prisma.account.update({ where: { id: "perso" }, data: { isActive: false } });
      throw new Prisma.PrismaClientKnownRequestError("doublon", {
        code: "P2002",
        clientVersion: "test",
      });
    }) as unknown as typeof prisma.$transaction);

    expect(await confirm([line()], shown)).toEqual({
      status: "error",
      message: "Compte indisponible.",
    });
  });

  test("ne masque pas une panne de la base", async () => {
    const shown = await preview([line()]);
    vi.spyOn(prisma, "$transaction").mockRejectedValueOnce(new Error("base injoignable"));

    await expect(confirm([line()], shown)).rejects.toThrow("base injoignable");
  });
});

describe("virements internes reconnus par les règles", () => {
  /** Appelle une action de règle. */
  const saveRule = (change: Record<string, string>) =>
    ruleActions.createRule(
      initialActionState,
      formData({
        pattern: "livret",
        accountId: "",
        tagId: "",
        replacementLabel: "",
        isTransfer: "on",
        ...change,
      }),
    );
  const types = async () => (await rows()).map((row) => row.type);

  const lines = [
    line({ label: "VIREMENT LIVRET", amount: -5000 }),
    line({ label: "VIREMENT RECU LIVRET", amount: 700, date: "2026-03-11" }),
    line({ label: "AUTRE", date: "2026-03-12" }),
  ];

  test("s'appliquent aux opérations passées, et se retirent avec la règle", async () => {
    await importLines(lines);
    await addManual("saisie", { label: "Livret", date: "2026-03-20" });

    expect(await saveRule({})).toEqual({
      status: "success",
      message: "Règle enregistrée — 2 transactions passées mises à jour.",
    });
    // La saisie garde le type choisi par la personne.
    expect(await types()).toEqual(["INTERNAL_TRANSFER", "INTERNAL_TRANSFER", "EXPENSE", "EXPENSE"]);

    const rule = await prisma.rule.findFirstOrThrow();
    expect(rule.isTransfer).toBe(true);
    await ruleActions.deleteRule(initialActionState, formData({ ruleId: rule.id }));

    expect(await types()).toEqual(["EXPENSE", "INCOME", "EXPENSE", "EXPENSE"]);
  });

  test("changent le type avec un libellé de substitution", async () => {
    await importLines(lines);

    await saveRule({ replacementLabel: "Épargne" });

    const [first] = await rows();
    expect(first).toMatchObject({ type: "INTERNAL_TRANSFER" });
    expect(decrypt(first!.customLabel!)).toBe("Épargne");
  });

  test("ne reviennent pas sur un type corrigé à la main", async () => {
    await saveRule({});
    await importLines(lines);
    const [first] = await rows();

    const edit = await transactionActions.updateTransaction(
      initialActionState,
      formData({
        transactionId: first!.id,
        amount: "50",
        date: "2026-03-10",
        type: "EXPENSE",
        customLabel: "",
        tagId: "",
        version: first!.updatedAt.toISOString(),
      }),
    );
    expect(edit.status).toBe("success");
    expect(await find(first!.id)).toMatchObject({ type: "EXPENSE", isTypeLocked: true });

    // Une autre règle déclenche un recalcul de la même opération.
    await saveRule({ pattern: "virement", isTransfer: "on", replacementLabel: "V" });

    expect((await find(first!.id)).type).toBe("EXPENSE");
    expect(decrypt((await find(first!.id)).customLabel!)).toBe("V");
  });

  test("sont rétablis à la restauration d'une opération masquée", async () => {
    await importLines(lines);
    const [first] = await rows();
    await prisma.transaction.update({ where: { id: first!.id }, data: { hiddenAt: new Date() } });
    await addRule("livret", { isTransfer: true });

    await transactionActions.restoreTransaction(
      initialActionState,
      formData({ transactionId: first!.id }),
    );

    expect(await find(first!.id)).toMatchObject({ type: "INTERNAL_TRANSFER", hiddenAt: null });
  });
});

describe("virement saisi puis confirmé par les deux relevés", () => {
  test("garde la date de chaque banque tant qu'on ne la change pas", async () => {
    await addAccount("livret", { type: "SAVINGS" });
    const side = { type: "INTERNAL_TRANSFER", transferId: "t-1", isManualEdit: false };
    await addManual("debit", { ...side, amount: -5000, label: "Épargne" });
    await addManual("credit", { ...side, accountId: "livret", amount: 5000, label: "Épargne" });

    const debit = [line({ date: "2026-03-10", amount: -5000 })];
    const credit = [line({ date: "2026-03-11", amount: 5000, label: "VIREMENT RECU" })];
    await importLines(debit);
    await confirm(credit, await preview(credit, "livret"), [], "livret");

    expect((await find("debit")).date).toEqual(day("2026-03-10"));
    expect(await find("credit")).toMatchObject({ date: day("2026-03-11"), status: "RECONCILED" });

    /** Modifie le côté débité. */
    const edit = async (change: Record<string, string>) => {
      const current = await find("debit");
      return transactionActions.updateTransaction(
        initialActionState,
        formData({
          transactionId: "debit",
          amount: "50",
          date: "2026-03-10",
          type: "INTERNAL_TRANSFER",
          customLabel: "Épargne",
          tagId: "",
          version: current.updatedAt.toISOString(),
          ...change,
        }),
      );
    };

    await edit({ amount: "60" });
    expect(await find("credit")).toMatchObject({ amount: 6000, date: day("2026-03-11") });

    await edit({ amount: "60", date: "2026-03-09" });
    expect(await find("credit")).toMatchObject({ amount: 6000, date: day("2026-03-09") });
  });
});
