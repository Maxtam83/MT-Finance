// @vitest-environment jsdom
import { act, fireEvent, render, renderHook, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { renderToString } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { Dashboard } from "@/components/organisms/dashboard";
import { SHOW_FLOWS_KEY } from "@/components/organisms/cash-flow-card";
import { useStoredFlag, useStoredText } from "@/hooks/use-stored-flag";
import { DASHBOARD_FILTERS_KEY } from "@/lib/dashboard/stored-filters";
import { addDays } from "@/lib/dashboard/period";
import type {
  DashboardAccount,
  DashboardData,
  DashboardMovement,
  DashboardOperation,
  OperationQuery,
} from "@/lib/dashboard/types";

const mocks = vi.hoisted(() => ({ listTagOperations: vi.fn() }));
vi.mock("@/actions/dashboard", () => mocks);

const TODAY = "2026-12-01";

const account = (id: string, change: Partial<DashboardAccount> = {}): DashboardAccount => ({
  id,
  name: `Compte ${id}`,
  type: "CHECKING",
  scope: "PERSONAL",
  isShared: false,
  initialBalance: 100_000,
  startDay: "2026-01-01",
  ...change,
});

const move = (
  accountId: string,
  day: string,
  amount: number,
  tagId: string | null = null,
  kind: DashboardMovement["kind"] = amount < 0 ? "EXPENSE" : "INCOME",
): DashboardMovement => ({ accountId, day, amount, tagId, kind });

const data: DashboardData = {
  accounts: [
    account("courant"),
    account("pro", { scope: "PRO", initialBalance: 50_000 }),
    account("joint", { isShared: true, initialBalance: 20_000, startDay: "2026-11-20" }),
  ],
  tags: [
    { id: "loyer", name: "Loyer", color: "#3b82f6", isPleasure: false, isShared: false },
    { id: "resto", name: "Restaurant", color: "#f97316", isPleasure: true, isShared: true },
    { id: "salaire", name: "Salaire", color: "#14b8c4", isPleasure: false, isShared: false },
  ],
  movements: [
    // Période précédente : 500 € de dépenses.
    move("courant", "2026-10-15", -50_000, "loyer"),
    // 30 derniers jours : 400 € de dépenses, dont 100 € de plaisir.
    move("courant", "2026-11-05", -25_000, "loyer"),
    move("courant", "2026-11-25", -10_000, "resto"),
    move("pro", "2026-11-10", -5_000),
    move("courant", "2026-11-28", 200_000, "salaire"),
    // Mois en cours.
    move("courant", "2026-12-01", -1_500, "loyer"),
    move("courant", "2026-11-29", -30_000, null, "TRANSFER"),
  ],
};

const emptyData: DashboardData = { accounts: [], tags: [], movements: [] };

/** Espaces insécables des formats français remplacées par des espaces simples. */
const plain = (text: string | null | undefined) => (text ?? "").replace(/\s+/g, " ").trim();

/** Texte d'un chiffre clé : la version ordinateur, ou celle du mobile. */
const kpi = (label: string) => plain(screen.getByRole("group", { name: label }).textContent);

const renderDashboard = (value: DashboardData = data) =>
  render(<Dashboard data={value} today={TODAY} />);

/** Nom d'un bouton à libellés court et long, que jsdom concatène. */
const choice = (group: string, name: RegExp) =>
  within(screen.getByRole("group", { name: group })).getByRole("button", { name });

const card = (name: string) => screen.getByRole("region", { name });

/** Case qui ajoute la courbe de chaque compte. */
const split = () => screen.getByRole("checkbox", { name: "Afficher la courbe de chaque compte" });

beforeEach(() => {
  window.localStorage.clear();
  mocks.listTagOperations.mockReset();
  mocks.listTagOperations.mockResolvedValue({ rows: [], hasMore: false });
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe("chiffres clés", () => {
  test("portent sur les 30 derniers jours et tous les comptes", () => {
    renderDashboard();

    expect(screen.getByText("Du 2 novembre 2026 au 1 décembre 2026")).toBeInTheDocument();
    expect(choice("Période", /30 derniers jours/)).toHaveAttribute("aria-pressed", "true");
    // 1 700 € initiaux, − 500 − 250 − 100 − 50 + 2 000 − 15 − 300 €.
    expect(kpi("Solde actuel cumulé")).toContain("2 485,00 €");
    expect(kpi("Solde actuel cumulé")).toContain("3 comptes, à ce jour");
    expect(kpi("Total dépensé")).toContain("415,00 €");
    expect(kpi("Total dépensé")).toContain("-17 % vs 30 j précédents");
    expect(kpi("Total reçu")).toContain("2 000,00 €");
    expect(kpi("Part de plaisir")).toContain("24,1 %");
    expect(kpi("Part de plaisir")).toContain("100,00 € sur 415,00 €");
  });

  test("condensés sur mobile, donnent le reste du mois en cours quelle que soit la période", async () => {
    const user = userEvent.setup();
    renderDashboard();

    expect(kpi("Reste · décembre")).toContain("-15,00 €");
    await user.click(choice("Période", /90/));

    expect(kpi("Reste · décembre")).toContain("-15,00 €");
    expect(kpi("Solde global")).toContain("2 485,00 €");
    expect(kpi("Part de plaisir dans les dépenses")).toContain("sur 915,00 €");
  });

  test.each([
    [/7 derniers jours/, "Du 25 novembre 2026 au 1 décembre 2026"],
    [/90/, "Du 3 septembre 2026 au 1 décembre 2026"],
    [/1 an/, "Du 2 décembre 2025 au 1 décembre 2026"],
  ])("suivent la période %s", async (name, range) => {
    renderDashboard();

    await userEvent.setup().click(choice("Période", name));

    expect(screen.getByText(range)).toBeInTheDocument();
    expect(choice("Période", name)).toHaveAttribute("aria-pressed", "true");
  });

  test("sur 7 jours, se comparent aux 7 précédents", async () => {
    renderDashboard({
      ...data,
      movements: [move("courant", "2026-11-20", -5_000), move("courant", "2026-11-26", -10_000)],
    });

    await userEvent.setup().click(choice("Période", /7 derniers jours/));

    expect(kpi("Total dépensé")).toContain("100,00 €+100 % vs 7 j précédents");
    expect(card("Entrées et sorties")).toHaveTextContent("Par jour");
  });

  test("sans rien à comparer ni à rapporter, le disent", () => {
    renderDashboard({ ...data, movements: [] });

    expect(kpi("Total dépensé")).toContain("Rien à comparer : aucune dépense avant.");
    expect(kpi("Part de plaisir")).toContain("—");
  });

  test.each([
    [-1000, "-98 %"],
    [-50_000, "0 %"],
    [-60_000, "+20 %"],
  ])("signalent l'évolution après %i centimes", (amount, change) => {
    renderDashboard({
      ...data,
      movements: [move("courant", "2026-10-15", -50_000), move("courant", "2026-11-15", amount)],
    });

    expect(kpi("Total dépensé")).toContain(`${change} vs 30 j précédents`);
  });

  test("précisent les opérations datées après aujourd'hui", () => {
    renderDashboard({ ...data, movements: [move("courant", "2026-12-05", -700)] });

    expect(kpi("Solde actuel cumulé")).toContain("Dont -7,00 € datés après aujourd'hui");
    expect(kpi("Solde global")).toContain("Dont -7,00 €");
  });
});

describe("périmètre, comptes et tags", () => {
  /** Ouvre le menu à cocher d'un filtre, désigné par son bouton. */
  async function openMenu(user: ReturnType<typeof userEvent.setup>, name: RegExp) {
    await user.click(screen.getByRole("button", { name }));
    await screen.findByRole("menu");
  }

  test("sans compte au périmètre professionnel, la bascule n'est pas proposée", () => {
    renderDashboard({
      ...data,
      // Un compte de type professionnel au périmètre personnel ne suffit pas.
      accounts: [account("courant"), account("auto", { type: "PRO" })],
    });

    expect(
      screen.queryByRole("group", { name: "Périmètre des comptes" }),
    ).not.toBeInTheDocument();
    expect(screen.getByRole("group", { name: "Période" })).toBeInTheDocument();
    expect(kpi("Solde actuel cumulé")).toContain("2 comptes");
  });

  test("la bascule coche les comptes de son périmètre", async () => {
    const user = userEvent.setup();
    renderDashboard();

    await user.click(choice("Périmètre des comptes", /Pro/));

    expect(choice("Périmètre des comptes", /Pro/)).toHaveAttribute("aria-pressed", "true");
    expect(kpi("Solde actuel cumulé")).toContain("450,00 €");
    expect(kpi("Solde actuel cumulé")).toContain("1 compte, à ce jour");
    expect(kpi("Total dépensé")).toContain("50,00 €");

    await user.click(choice("Périmètre des comptes", /Perso/));
    expect(kpi("Solde actuel cumulé")).toContain("2 compte");

    await user.click(choice("Périmètre des comptes", /^Tout$/));
    expect(kpi("Solde actuel cumulé")).toContain("3 comptes");
  });

  test("sur ordinateur, les menus cochent un compte à la fois sans se fermer", async () => {
    const user = userEvent.setup();
    renderDashboard();

    await openMenu(user, /^Comptes\s*3\/3$/);
    expect(screen.getByRole("menuitemcheckbox", { name: /Compte joint/ })).toBeChecked();
    await user.click(screen.getByRole("menuitemcheckbox", { name: "Compte pro" }));

    expect(screen.getByRole("menuitemcheckbox", { name: "Compte pro" })).not.toBeChecked();
    expect(kpi("Total dépensé")).toContain("365,00 €");
    // Le choix à la main correspond ici au périmètre personnel.
    await user.keyboard("{Escape}");
    expect(choice("Périmètre des comptes", /Perso/)).toHaveAttribute("aria-pressed", "true");
  });

  test("un choix qui ne correspond à aucun périmètre n'en allume aucun", async () => {
    const user = userEvent.setup();
    renderDashboard();

    await openMenu(user, /^Comptes\s*3\/3$/);
    await user.click(screen.getByRole("menuitemcheckbox", { name: /Compte courant/ }));
    await user.keyboard("{Escape}");

    const switches = within(
      screen.getByRole("group", { name: "Périmètre des comptes" }),
    ).getAllByRole("button");
    for (const button of switches) expect(button).toHaveAttribute("aria-pressed", "false");
  });

  test("sans aucun compte coché, proposent de tout recocher", async () => {
    const user = userEvent.setup();
    renderDashboard();

    await openMenu(user, /^Comptes\s*3\/3$/);
    await user.click(screen.getByRole("menuitem", { name: "Tout décocher" }));
    await user.keyboard("{Escape}");

    expect(screen.getByText("Aucun compte coché pour ce choix.")).toBeInTheDocument();
    expect(screen.queryByRole("group", { name: "Total dépensé" })).not.toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Cocher tous les comptes" }));
    expect(kpi("Solde actuel cumulé")).toContain("3 comptes");
  });

  test("« Tout cocher » rétablit les comptes", async () => {
    const user = userEvent.setup();
    renderDashboard();
    await user.click(choice("Périmètre des comptes", /Pro/));

    await openMenu(user, /^Comptes\s*1\/3$/);
    await user.click(screen.getByRole("menuitem", { name: "Tout cocher" }));
    await user.keyboard("{Escape}");

    expect(kpi("Solde actuel cumulé")).toContain("3 comptes");
  });

  test("un tag décoché filtre les flux et le dit, sans toucher aux soldes", async () => {
    const user = userEvent.setup();
    renderDashboard();
    const slider = () => screen.getByRole("slider", { name: "Solde total jour par jour" });
    const closing = slider().getAttribute("aria-valuetext");
    expect(screen.queryByText(/Filtre de tags actif/)).not.toBeInTheDocument();

    await openMenu(user, /^Tags\s*4\/4$/);
    expect(screen.getByRole("menuitemcheckbox", { name: /Restaurant/ })).toHaveTextContent(
      "Tag d'un compte joint",
    );
    await user.click(screen.getByRole("menuitemcheckbox", { name: "Loyer" }));
    await user.keyboard("{Escape}");

    expect(screen.getByText(/Filtre de tags actif/)).toBeInTheDocument();
    expect(kpi("Total dépensé")).toContain("150,00 €");
    expect(within(card("Dépenses par tag")).queryByText("Loyer")).not.toBeInTheDocument();
    expect(kpi("Solde actuel cumulé")).toContain("2 485,00 €");
    expect(slider()).toHaveAttribute("aria-valuetext", closing);

    await user.click(screen.getByRole("button", { name: "Tous les tags" }));
    expect(screen.queryByText(/Filtre de tags actif/)).not.toBeInTheDocument();
    expect(kpi("Total dépensé")).toContain("415,00 €");
  });

  test("« Non catégorisé » se décoche comme un tag", async () => {
    const user = userEvent.setup();
    renderDashboard();

    await openMenu(user, /^Tags\s*4\/4$/);
    await user.click(screen.getByRole("menuitemcheckbox", { name: "Non catégorisé" }));
    await user.keyboard("{Escape}");

    expect(kpi("Total dépensé")).toContain("365,00 €");
  });

  test("sur mobile, un écran réunit les cases et suit chaque choix", async () => {
    const user = userEvent.setup();
    renderDashboard();

    await user.click(screen.getByRole("button", { name: "Comptes 3/3 · Tags 4/4" }));
    const screenDialog = await screen.findByRole("dialog", { name: "Comptes et tags" });
    const [accounts, tags] = within(screenDialog).getAllByRole("group");
    await user.click(within(accounts!).getByRole("checkbox", { name: "Compte pro" }));
    await user.click(within(tags!).getByRole("button", { name: "Tout décocher" }));

    expect(accounts).toHaveTextContent("2/3");
    expect(tags).toHaveTextContent("0/4");
    await user.click(within(tags!).getByRole("button", { name: "Tout cocher" }));
    await user.click(within(tags!).getByRole("checkbox", { name: "Loyer" }));
    await user.click(
      within(screenDialog).getByRole("button", { name: "Voir le tableau de bord" }),
    );

    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    expect(kpi("Total dépensé")).toContain("100,00 €");
  });
});

describe("période personnalisée", () => {
  /** Ouvre la fenêtre des dates. */
  async function openDates() {
    const user = userEvent.setup();
    renderDashboard();
    await user.click(choice("Période", /Personnalisé/));
    return { user, dialog: await screen.findByRole("dialog", { name: "Choisir la période" }) };
  }

  /** Remplit un champ de date. */
  const fill = (label: string, value: string) =>
    fireEvent.change(screen.getByLabelText(label), { target: { value } });

  test("part des dates affichées et applique les nouvelles", async () => {
    const { user, dialog } = await openDates();
    expect(screen.getByLabelText("Date de début")).toHaveValue("2026-11-02");
    expect(screen.getByLabelText("Date de fin")).toHaveValue(TODAY);

    fill("Date de début", "2026-10-01");
    fill("Date de fin", "2026-10-31");
    await user.click(within(dialog).getByRole("button", { name: "Appliquer" }));

    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    expect(screen.getByText("Du 1 octobre 2026 au 31 octobre 2026")).toBeInTheDocument();
    expect(choice("Période", /Personnalisé/)).toHaveAttribute("aria-pressed", "true");
    expect(kpi("Total dépensé")).toContain("500,00 €");
    // Aucune dépense du 31 août au 30 septembre.
    expect(kpi("Total dépensé")).toContain("Rien à comparer");

    // La fenêtre rouverte reprend les dates choisies.
    await user.click(choice("Période", /Personnalisé/));
    expect(await screen.findByLabelText("Date de début")).toHaveValue("2026-10-01");
  });

  test("explique un refus et reste ouverte", async () => {
    const { user, dialog } = await openDates();

    fill("Date de début", "2026-11-30");
    fill("Date de fin", "2026-11-01");
    await user.click(within(dialog).getByRole("button", { name: "Appliquer" }));

    expect(dialog).toHaveTextContent("La date de début doit précéder la date de fin.");
    expect(screen.getByText("Du 2 novembre 2026 au 1 décembre 2026")).toBeInTheDocument();
  });
});

describe("courbe du solde", () => {
  const slider = () => screen.getByRole("slider", { name: "Solde total jour par jour" });
  /** Contenu de l'infobulle du graphique contenant le curseur donné. */
  const tooltip = (element: HTMLElement) =>
    element.querySelector("[data-slot=chart-tooltip]")?.textContent;

  /** jsdom ne calcule aucune mise en page : la zone mesure 290 px de large. */
  const sizePlot = () =>
    vi.spyOn(Element.prototype, "getBoundingClientRect").mockReturnValue({
      left: 10,
      width: 290,
    } as DOMRect);

  test("annonce le solde à la clôture de chaque jour, au clavier", () => {
    renderDashboard();

    expect(slider()).toHaveAttribute("aria-valuemax", "29");
    expect(plain(slider().getAttribute("aria-valuetext"))).toBe("1 décembre 2026 : 2 485,00 €");

    fireEvent.focus(slider());
    fireEvent.keyDown(slider(), { key: "Home" });
    expect(plain(slider().getAttribute("aria-valuetext"))).toBe("2 novembre 2026 : 1 000,00 €");
    fireEvent.keyDown(slider(), { key: "ArrowRight" });
    fireEvent.keyDown(slider(), { key: "PageUp" });
    expect(slider()).toHaveAttribute("aria-valuenow", "8");
    fireEvent.keyDown(slider(), { key: "ArrowLeft" });
    fireEvent.keyDown(slider(), { key: "PageDown" });
    expect(slider()).toHaveAttribute("aria-valuenow", "0");
    fireEvent.keyDown(slider(), { key: "End" });
    fireEvent.keyDown(slider(), { key: "ArrowUp" });
    fireEvent.keyDown(slider(), { key: "ArrowDown" });
    expect(slider()).toHaveAttribute("aria-valuenow", "28");
    fireEvent.keyDown(slider(), { key: "a" });
    expect(slider()).toHaveAttribute("aria-valuenow", "28");

    fireEvent.blur(slider());
    expect(tooltip(slider())).toBeUndefined();
  });

  test("au clavier sans repère, part du dernier jour", () => {
    renderDashboard();

    fireEvent.keyDown(slider(), { key: "ArrowLeft" });

    expect(slider()).toHaveAttribute("aria-valuenow", "28");
  });

  test("montre au survol la date et le solde cumulé, puis les efface", () => {
    sizePlot();
    renderDashboard();

    fireEvent.pointerMove(slider(), { clientX: 10, pointerType: "mouse" });
    expect(plain(tooltip(slider()))).toBe("1 000,00 €2 novembre 2026");
    expect(slider().querySelector("[data-slot=chart-crosshair]")).toHaveStyle({ left: "0%" });

    fireEvent.pointerMove(slider(), { clientX: 155, pointerType: "mouse" });
    expect(slider()).toHaveAttribute("aria-valuenow", "15");
    fireEvent.pointerMove(slider(), { clientX: 900, pointerType: "mouse" });
    expect(slider()).toHaveAttribute("aria-valuenow", "29");

    fireEvent.pointerOut(slider(), { pointerType: "mouse" });
    expect(tooltip(slider())).toBeUndefined();
  });

  test("au doigt, garde la valeur une fois le doigt levé", () => {
    sizePlot();
    renderDashboard();

    fireEvent.pointerDown(slider(), { clientX: 10, pointerType: "touch" });
    fireEvent.pointerOut(slider(), { pointerType: "touch" });
    // Le focus qui suit le toucher ne déplace pas le repère.
    fireEvent.focus(slider());

    expect(slider()).toHaveAttribute("aria-valuenow", "0");
    expect(tooltip(slider())).toBeDefined();
  });

  test("ignore le pointeur tant que la zone n'a pas de largeur", () => {
    renderDashboard();

    fireEvent.pointerMove(slider(), { clientX: 10, pointerType: "mouse" });

    expect(tooltip(slider())).toBeUndefined();
  });

  test("oublie un repère qui sort de la nouvelle période", async () => {
    const user = userEvent.setup();
    renderDashboard();
    await user.click(choice("Période", /90/));
    fireEvent.keyDown(slider(), { key: "End" });

    await user.click(choice("Période", /30/));

    expect(tooltip(slider())).toBeUndefined();
  });

  test("ne marque ni n'explique l'entrée de comptes, même le même jour", () => {
    // Plusieurs comptes au même départ provoquaient des clés React en double.
    renderDashboard({
      accounts: ["a", "b", "c"].map((id) => account(id, { startDay: "2026-11-20" })),
      tags: [],
      movements: [],
    });

    const balance = card("Évolution du solde total");
    expect(balance.textContent).not.toMatch(/compté à partir|absent de la courbe|Compte a/);
    expect(balance.querySelector("[data-slot=chart-marker]")).not.toBeInTheDocument();
    expect(slider().querySelector("[data-slot=chart-crosshair]")).not.toBeInTheDocument();
  });

  test("avant tout solde connu, le dit à la lecture", () => {
    renderDashboard({
      accounts: [account("neuf", { startDay: "2026-12-01" })],
      tags: [],
      movements: [],
    });

    fireEvent.keyDown(slider(), { key: "Home" });

    expect(slider()).toHaveAttribute("aria-valuetext", "2 novembre 2026 : Solde inconnu");
    expect(tooltip(slider())).toContain("Solde inconnu");
  });

  test("sans aucun solde sur la période, remplace la courbe par un message", () => {
    renderDashboard({
      accounts: [account("futur", { startDay: addDays(TODAY, 1) })],
      tags: [],
      movements: [],
    });

    expect(card("Évolution du solde total")).toHaveTextContent(
      "Aucun solde connu sur cette période.",
    );
    expect(screen.queryByRole("slider", { name: /Solde total/ })).not.toBeInTheDocument();
  });

  /** Grand chiffre d'un panneau et la ligne qui le précise. */
  const headline = () =>
    plain(card("Évolution du solde total").querySelector("[data-slot=chart-headline]")?.textContent);
  const change = () =>
    card("Évolution du solde total").querySelector("[data-slot=balance-change]")!;
  /** Dépenses seules : le solde ne fait que baisser. */
  const spending: DashboardData = {
    accounts: [account("courant")],
    tags: [],
    movements: [move("courant", "2026-11-10", -60_000)],
  };

  test("affiche en grand le solde de fin, et sa variation sans les soldes ajoutés", () => {
    renderDashboard();

    // Les 200 € du compte joint, entré en cours de période, ne sont pas un gain.
    expect(headline()).toBe("2 485,00 €Solde au 1 décembre 2026 · +1 285,00 € sur 30 j");
    expect(change()).toHaveClass("text-success");
  });

  test.each([
    ["en baisse", spending, "-600,00 €", "text-destructive"],
    ["stable", { ...spending, movements: [] }, "0,00 €", null],
  ])("signale un solde %s", (_case, value, amount, color) => {
    renderDashboard(value);

    expect(plain(change().textContent)).toBe(amount);
    if (color) expect(change()).toHaveClass(color);
    else expect(change()).not.toHaveClass("text-success", "text-destructive");
  });

  test("suit la période choisie sous le grand chiffre", async () => {
    renderDashboard();

    await userEvent.setup().click(choice("Période", /1 an/));

    expect(headline()).toContain("sur 1 an");
  });

  test("ne porte ni pastille de montant, ni axe, ni date", () => {
    renderDashboard(spending);

    expect(slider().querySelector("[data-slot=chart-pill]")).not.toBeInTheDocument();
    expect(slider()).toHaveTextContent("");
  });

  test("trace en pointillés le niveau de départ", () => {
    renderDashboard(spending);

    expect(slider().querySelector("[data-slot=chart-reference]")).toHaveClass("border-dotted");
  });

  test("lisse la courbe et l'accompagne d'un dégradé", () => {
    renderDashboard();

    const line = slider().querySelector("[data-slot=chart-line]")!;
    const area = slider().querySelector("[data-slot=chart-area]")!;
    expect(line.getAttribute("d")).toMatch(/^M[\d. ]+C/);
    expect(line.getAttribute("d")).not.toContain("L");
    const gradient = area.getAttribute("fill")!.slice("url(#".length, -1);
    expect(slider().querySelector(`[id="${gradient}"]`)?.querySelectorAll("stop")).toHaveLength(2);
  });

  test("marque le sommet au repos, et ne trace un trait que pendant la lecture", () => {
    renderDashboard(spending);
    const crosshair = () => slider().querySelector("[data-slot=chart-crosshair]");
    const dot = () => slider().querySelector("[data-slot=chart-dot]")!.getAttribute("style");

    // Dernier jour au plus haut : le 9 novembre, huitième des trente jours.
    expect(dot()).toContain(`${(7 / 29) * 100}%`);
    expect(crosshair()).not.toBeInTheDocument();

    fireEvent.keyDown(slider(), { key: "Home" });

    expect(crosshair()).toHaveStyle({ left: "0%" });
    // Au bord, le point reste entier dans le panneau.
    expect(dot()).toContain("clamp(6px, 0%, calc(100% - 6px))");

    fireEvent.blur(slider());
    expect(crosshair()).not.toBeInTheDocument();
  });
});

describe("entrées et sorties", () => {
  const flows = () => card("Entrées et sorties");
  const bars = () => within(flows()).queryByRole("slider");

  test("se lisent par jour, sans les virements internes", () => {
    renderDashboard();

    expect(flows()).toHaveTextContent("Par jour, hors virements internes");
    const rows = within(within(flows()).getByRole("table")).getAllByRole("row");
    expect(rows).toHaveLength(31);
    // Le virement du 29 novembre n'y figure pas.
    expect(plain(rows[28]!.textContent)).toBe("29 novembre 20260,00 €0,00 €");

    fireEvent.keyDown(bars()!, { key: "Home" });
    fireEvent.keyDown(bars()!, { key: "ArrowRight" });
    fireEvent.keyDown(bars()!, { key: "ArrowRight" });
    fireEvent.keyDown(bars()!, { key: "ArrowRight" });
    expect(plain(bars()!.getAttribute("aria-valuetext"))).toBe(
      "5 novembre 2026 : entrées 0,00 €, sorties 250,00 €",
    );
    expect(plain(bars()!.querySelector("[data-slot=chart-tooltip]")?.textContent)).toBe(
      "5 novembre 20260,00 €Entrées250,00 €Sorties",
    );
  });

  test("visent au pointeur l'intervalle survolé", () => {
    vi.spyOn(Element.prototype, "getBoundingClientRect").mockReturnValue({
      left: 0,
      width: 300,
    } as DOMRect);
    renderDashboard();

    fireEvent.pointerMove(bars()!, { clientX: 35, pointerType: "mouse" });

    expect(bars()).toHaveAttribute("aria-valuenow", "3");
    const active = bars()!.querySelectorAll("[data-slot=chart-bucket]")[3];
    expect(active).toHaveClass("bg-muted/70");
  });

  test("ne portent ni pastille de montant, ni axe, ni date", () => {
    renderDashboard();

    expect(bars()!.querySelector("[data-slot=chart-pill]")).not.toBeInTheDocument();
    expect(bars()).toHaveTextContent("");
  });

  test("ont un sommet vif sur un dégradé", () => {
    renderDashboard();

    const [income, expense] = bars()!.querySelectorAll("[data-slot=chart-bucket]")[3]!.children;
    expect(expense).toHaveClass("border-t-[3px]", "border-chart-expense", "bg-linear-to-b");
    // Un montant nul ne dessine rien, pas même un sommet.
    expect(income).not.toHaveClass("border-t-[3px]");
  });

  test.each([
    [/90/, "Par semaine", "Du 3 sept. au 6 sept."],
    [/1 an/, "Par mois", "déc. 2025"],
  ])("sur %s, se groupent %s", async (name, granularity, first) => {
    renderDashboard();

    await userEvent.setup().click(choice("Période", name));

    expect(flows()).toHaveTextContent(granularity);
    const rows = within(within(flows()).getByRole("table")).getAllByRole("row");
    expect(rows[1]).toHaveTextContent(first);
  });

  test("sans entrée ni sortie, le disent", () => {
    renderDashboard({ ...data, movements: [] });

    expect(flows()).toHaveTextContent("Aucune entrée ni sortie sur la période.");
  });

  test("se masquent, et le navigateur s'en souvient", async () => {
    const user = userEvent.setup();
    const first = renderDashboard();

    await user.click(screen.getByRole("button", { name: "Masquer le détail des flux" }));

    expect(bars()).not.toBeInTheDocument();
    expect(window.localStorage.getItem(SHOW_FLOWS_KEY)).toBe("false");

    first.unmount();
    renderDashboard();
    const show = screen.getByRole("button", { name: "Afficher le détail des flux" });
    expect(show).toHaveAttribute("aria-expanded", "false");
    await user.click(show);
    expect(bars()).toBeInTheDocument();
    expect(window.localStorage.getItem(SHOW_FLOWS_KEY)).toBe("true");
  });
});

describe("réglage mémorisé", () => {
  test("un texte mémorisé est vu par le serveur comme absent", () => {
    /** Affiche le texte lu. */
    function Probe() {
      const [value] = useStoredText("texte-serveur");
      return <p>{String(value)}</p>;
    }

    expect(renderToString(<Probe />)).toBe("<p>null</p>");
  });

  test("le serveur affiche la valeur par défaut", () => {
    /** Affiche la valeur lue. */
    function Probe() {
      const [value] = useStoredFlag("reglage-serveur", true);
      return <p>{String(value)}</p>;
    }

    expect(renderToString(<Probe />)).toBe("<p>true</p>");
  });

  test("suit un changement venu d'un autre onglet", () => {
    const { result } = renderHook(() => useStoredFlag("reglage-onglet", true));

    act(() => {
      window.localStorage.setItem("reglage-onglet", "false");
      window.dispatchEvent(new StorageEvent("storage"));
    });

    expect(result.current[0]).toBe(false);
  });

  test("reste utilisable quand le navigateur refuse le stockage", () => {
    const refuse = () => {
      throw new Error("stockage interdit");
    };
    const read = vi.spyOn(Storage.prototype, "getItem").mockImplementation(refuse);
    const write = vi.spyOn(Storage.prototype, "setItem").mockImplementation(refuse);
    const { result } = renderHook(() => useStoredFlag("reglage-interdit", true));
    expect(result.current[0]).toBe(true);

    act(() => result.current[1](false));
    expect(result.current[0]).toBe(false);

    // Une fois le stockage rétabli, la valeur y est de nouveau enregistrée.
    read.mockRestore();
    write.mockRestore();
    act(() => result.current[1](true));
    expect(result.current[0]).toBe(true);
    expect(window.localStorage.getItem("reglage-interdit")).toBe("true");
  });
});

describe("courbe de chaque compte", () => {
  const slider = () => screen.getByRole("slider", { name: "Solde total jour par jour" });
  const lines = () => document.querySelectorAll("[data-slot=chart-account-line]");

  test("propose la case dès deux comptes cochés, décochée au départ", () => {
    renderDashboard();

    expect(split()).not.toBeChecked();
    expect(lines()).toHaveLength(0);
    expect(screen.queryByRole("list", { name: "Légende des courbes" })).not.toBeInTheDocument();
  });

  test("trace une courbe par compte coché, avec sa légende et ses soldes au survol", async () => {
    const user = userEvent.setup();
    renderDashboard();

    await user.click(split());

    expect(split()).toBeChecked();
    expect(lines()).toHaveLength(3);
    const legend = () => screen.getByRole("list", { name: "Légende des courbes" });
    // Au repos, la légende donne le solde de clôture de chacun, le compte joint ayant démarré à 200 €.
    expect(plain(legend().textContent)).toBe(
      "Total2 485,00 €Compte courant1 835,00 €Compte pro450,00 €Compte joint200,00 €",
    );

    fireEvent.focus(slider());
    fireEvent.keyDown(slider(), { key: "Home" });
    // Le détail suit le jour lu sans passer par l'infobulle, qui recouvrirait la courbe.
    expect(plain(legend().textContent)).not.toContain("2 485,00 €");
    expect(plain(slider().querySelector("[data-slot=chart-tooltip]")?.textContent)).not.toContain(
      "Compte courant",
    );

    await user.click(split());
    expect(lines()).toHaveLength(0);
  });

  test("sans compte avant son départ, indique un solde inconnu à la légende", () => {
    window.localStorage.setItem(DASHBOARD_FILTERS_KEY, JSON.stringify({ splitByAccount: true }));
    renderDashboard();

    fireEvent.focus(slider());
    fireEvent.keyDown(slider(), { key: "Home" });

    expect(plain(screen.getByRole("list", { name: "Légende des courbes" }).textContent)).toContain(
      "Compte jointSolde inconnu",
    );
  });

  test("ne la propose pas pour un seul compte coché", async () => {
    const user = userEvent.setup();
    renderDashboard();
    await user.click(choice("Périmètre des comptes", /Pro/));

    expect(screen.queryByRole("checkbox", { name: /courbe de chaque compte/ })).not.toBeInTheDocument();
    expect(lines()).toHaveLength(0);
  });

  test("garde la couleur d'un compte quand un autre est décoché", async () => {
    window.localStorage.setItem(DASHBOARD_FILTERS_KEY, JSON.stringify({ splitByAccount: true }));
    const user = userEvent.setup();
    renderDashboard();
    const color = (key: string) =>
      (document.querySelector(`[data-slot=chart-account-line][data-key=${key}]`) as SVGElement).style
        .stroke;
    const joint = color("joint");

    await user.click(choice("Périmètre des comptes", /Perso/));

    expect(lines()).toHaveLength(2);
    expect(color("joint")).toBe(joint);
  });
});

describe("réglages mémorisés du tableau de bord", () => {
  test("retrouvent période, périmètre, comptes, tags et découpage à la visite suivante", async () => {
    const user = userEvent.setup();
    const first = renderDashboard();
    await user.click(choice("Période", /7 derniers jours/));
    await user.click(choice("Périmètre des comptes", /Perso/));
    await user.click(split());
    await user.click(screen.getByRole("button", { name: /^Tags\s*4\/4$/ }));
    await user.click(await screen.findByRole("menuitemcheckbox", { name: "Loyer" }));
    await user.keyboard("{Escape}");
    first.unmount();

    renderDashboard();

    expect(choice("Période", /7 derniers jours/)).toHaveAttribute("aria-pressed", "true");
    expect(choice("Périmètre des comptes", /Perso/)).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByRole("button", { name: /^Comptes\s*2\/3$/ })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /^Tags\s*3\/4$/ })).toBeInTheDocument();
    expect(split()).toBeChecked();
  });

  test("retrouvent aussi des dates personnalisées", async () => {
    const user = userEvent.setup();
    const first = renderDashboard();
    await user.click(choice("Période", /Personnalisé/));
    await screen.findByRole("dialog", { name: "Choisir la période" });
    fireEvent.change(screen.getByLabelText("Date de début"), { target: { value: "2026-10-01" } });
    fireEvent.change(screen.getByLabelText("Date de fin"), { target: { value: "2026-10-31" } });
    await user.click(screen.getByRole("button", { name: "Appliquer" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    first.unmount();

    renderDashboard();

    expect(screen.getByText("Du 1 octobre 2026 au 31 octobre 2026")).toBeInTheDocument();
    expect(choice("Période", /Personnalisé/)).toHaveAttribute("aria-pressed", "true");
  });

  test("n'enregistrent rien dans l'adresse et laissent un compte créé depuis coché", async () => {
    window.localStorage.setItem(
      DASHBOARD_FILTERS_KEY,
      JSON.stringify({ excludedAccounts: ["pro"], excludedTags: ["supprime"] }),
    );
    renderDashboard();

    // Seul le compte décoché le reste : les trois autres, dont tout nouveau, sont cochés.
    expect(screen.getByRole("button", { name: /^Comptes\s*2\/3$/ })).toBeInTheDocument();
    expect(window.location.search).toBe("");
  });

  test("repartent des valeurs par défaut si l'enregistrement est abîmé", () => {
    window.localStorage.setItem(DASHBOARD_FILTERS_KEY, "{pas du json");
    renderDashboard();

    expect(choice("Période", /30 derniers jours/)).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByRole("button", { name: /^Comptes\s*3\/3$/ })).toBeInTheDocument();
  });

  test("enchaînent deux changements rapprochés sans perdre le premier", async () => {
    const user = userEvent.setup();
    renderDashboard();

    await user.click(choice("Période", /90 derniers jours/));
    await user.click(split());

    expect(JSON.parse(window.localStorage.getItem(DASHBOARD_FILTERS_KEY)!)).toMatchObject({
      preset: "90d",
      splitByAccount: true,
    });
  });
});

describe("camemberts", () => {
  const expenses = () => card("Dépenses par tag");
  const slice = (parent: HTMLElement, key: string) =>
    parent.querySelector(`[data-slot=donut-slice][data-key=${key}]`)!;
  const legend = (parent: HTMLElement, name: RegExp) => within(parent).getByRole("button", { name });
  const center = (parent: HTMLElement) =>
    plain(parent.querySelector("[data-slot=donut-center]")?.textContent);
  const headline = (parent: HTMLElement) =>
    plain(parent.querySelector("[data-slot=chart-headline]")?.textContent);

  const operation = (id: string, change: Partial<DashboardOperation> = {}): DashboardOperation => ({
    id,
    label: `Achat ${id}`,
    amount: -2500,
    day: "2026-11-05",
    accountId: "courant",
    accountName: "Compte courant",
    ...change,
  });

  test("donnent la part et le montant de chaque tag, « Non catégorisé » en gris", () => {
    renderDashboard();

    const items = within(expenses())
      .getAllByRole("listitem")
      .map((item) => plain(item.textContent));
    expect(items).toEqual([
      "Loyer 63,9 % 265,00 €, voir les opérations",
      "Restaurant 24,1 % 100,00 €, voir les opérations",
      "Non catégorisé 12,0 % 50,00 €, voir les opérations",
    ]);
    expect(headline(expenses())).toBe("415,00 €Dépenses sur 30 j");
    expect(headline(card("Reçus par tag"))).toBe("2 000,00 €Reçus sur 30 j");
    // Au repos, rien au centre de l'anneau.
    expect(center(expenses())).toBe("");
  });

  test("dessinent chaque part d'un contour vif sur un dégradé de sa couleur", () => {
    renderDashboard();

    const loyer = slice(expenses(), "loyer");
    expect(loyer.querySelector("[data-slot=donut-rim]")).toHaveStyle({ stroke: "#3b82f6" });
    const stops = [...loyer.querySelectorAll("stop")];
    expect(stops.map((stop) => stop.getAttribute("stop-opacity"))).toEqual(["0.04", "0.6"]);
    expect(stops[1]!.getAttribute("style")).toContain("stop-color");
    const gradient = loyer.querySelector("radialGradient")!.id;
    expect(loyer.querySelector("[data-slot=donut-sector]")).toHaveAttribute(
      "fill",
      `url(#${gradient})`,
    );
    // « Non catégorisé » est gris.
    expect(
      slice(expenses(), "uncategorized").querySelector("[data-slot=donut-rim]"),
    ).toHaveStyle({ stroke: "var(--chart-uncategorized)" });
  });

  test("posent des pastilles de pourcentage, sauf sur les petites parts", () => {
    renderDashboard({
      ...data,
      movements: [
        move("courant", "2026-11-05", -95_000, "loyer"),
        move("courant", "2026-11-06", -5_000, "resto"),
      ],
    });

    const around = expenses().querySelector("[data-slot=donut-center]")!.previousElementSibling!;
    expect(plain(around.textContent)).toBe("95,0 %");
    // La petite part garde son pourcentage dans la légende.
    expect(plain(expenses().textContent)).toContain("5,0 %");
  });

  test("mettent en avant la part survolée", () => {
    renderDashboard();
    const rim = (key: string) => slice(expenses(), key).querySelector("[data-slot=donut-rim]");

    fireEvent.pointerOver(slice(expenses(), "resto"));
    expect(center(expenses())).toBe("Restaurant100,00 €");
    expect(slice(expenses(), "loyer")).toHaveAttribute("opacity", "0.4");
    expect(slice(expenses(), "resto")).toHaveAttribute("opacity", "1");
    expect(rim("resto")).toHaveAttribute("stroke-width", "5");
    expect(rim("loyer")).toHaveAttribute("stroke-width", "3.5");

    fireEvent.pointerOut(slice(expenses(), "resto"));
    expect(center(expenses())).toBe("");
  });

  test("ouvrent au toucher d'une part ses opérations, sur la période et les comptes cochés", async () => {
    mocks.listTagOperations.mockResolvedValue({ rows: [operation("a")], hasMore: false });
    renderDashboard();

    fireEvent.click(slice(expenses(), "loyer"));

    const dialog = await screen.findByRole("dialog", { name: "Dépenses · Loyer" });
    expect(plain(dialog.textContent)).toContain(
      "265,00 € du 2 novembre 2026 au 1 décembre 2026, sur les comptes cochés.",
    );
    expect(await within(dialog).findByText("Achat a")).toBeInTheDocument();
    expect(plain(dialog.textContent)).toContain("-25,00 €");
    expect(within(dialog).getByRole("link", { name: "Compte courant" })).toHaveAttribute(
      "href",
      "/comptes/courant",
    );
    expect(mocks.listTagOperations).toHaveBeenCalledWith({
      from: "2026-11-02",
      to: TODAY,
      accountIds: ["courant", "pro", "joint"],
      tagId: "loyer",
      direction: "expense",
      limit: 50,
    });
  });

  test("s'ouvrent aussi depuis la légende, pour les entrées comme sans tag", async () => {
    const user = userEvent.setup();
    mocks.listTagOperations.mockResolvedValue({
      rows: [operation("b", { amount: 200_000 })],
      hasMore: false,
    });
    renderDashboard();

    await user.click(legend(card("Reçus par tag"), /Salaire/));
    const dialog = await screen.findByRole("dialog", { name: "Reçus · Salaire" });
    expect(await within(dialog).findByText(/\+2/)).toHaveClass("text-success");
    await user.click(within(dialog).getByRole("link", { name: "Compte courant" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());

    await user.click(legend(expenses(), /Non catégorisé/));
    await screen.findByRole("dialog", { name: "Dépenses · Non catégorisé" });
    expect(mocks.listTagOperations).toHaveBeenLastCalledWith(
      expect.objectContaining({ tagId: null, direction: "expense" }),
    );
  });

  test("chargent la suite à la demande, sans retirer les lignes déjà affichées", async () => {
    const user = userEvent.setup();
    let release: () => void = () => {};
    mocks.listTagOperations.mockImplementation(({ limit }: OperationQuery) =>
      limit === 50
        ? Promise.resolve({ rows: [operation("a")], hasMore: true })
        : new Promise((resolve) => {
            release = () =>
              resolve({ rows: [operation("a"), operation("b")], hasMore: false });
          }),
    );
    renderDashboard();
    await user.click(legend(expenses(), /Loyer/));

    await user.click(await screen.findByRole("button", { name: "Afficher plus" }));

    expect(screen.getByText("Achat a")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Afficher plus" })).toBeDisabled();
    expect(screen.getByText("Chargement des opérations…")).toBeInTheDocument();
    await act(async () => release());
    expect(screen.getByText("Achat b")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Afficher plus" })).not.toBeInTheDocument();
  });

  test("disent quand il n'y a rien à afficher", async () => {
    renderDashboard();

    await userEvent.setup().click(legend(expenses(), /Loyer/));

    expect(await screen.findByText("Aucune opération à afficher.")).toBeInTheDocument();
  });

  test.each([
    ["une réponse refusée", () => Promise.resolve(null)],
    ["une erreur", () => Promise.reject(new Error("réseau"))],
  ])("signalent %s", async (_case, answer) => {
    mocks.listTagOperations.mockImplementation(answer);
    renderDashboard();

    await userEvent.setup().click(legend(expenses(), /Loyer/));

    expect(await screen.findByRole("alert")).toHaveTextContent("n'ont pas pu être chargées");
  });

  test("ignorent la réponse d'un détail refermé", async () => {
    const user = userEvent.setup();
    const releases: (() => void)[] = [];
    mocks.listTagOperations.mockImplementation(
      () =>
        new Promise((resolve, reject) => {
          releases.push(
            releases.length === 0
              ? () => resolve({ rows: [operation("tard")], hasMore: false })
              : () => reject(new Error("tard")),
          );
        }),
    );
    renderDashboard();

    for (const name of [/Loyer/, /Restaurant/]) {
      await user.click(legend(expenses(), name));
      await user.keyboard("{Escape}");
      await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    }
    await act(async () => releases.forEach((release) => release()));

    expect(screen.queryByText("Achat tard")).not.toBeInTheDocument();
  });

  test("sans dépense ni entrée, le disent", () => {
    renderDashboard({ ...data, movements: [] });

    expect(expenses()).toHaveTextContent("Aucune dépense sur la période.");
    expect(card("Reçus par tag")).toHaveTextContent("Aucune entrée d'argent sur la période.");
  });
});

describe("présentation", () => {
  test("sur mobile, replie les reçus et les flux derrière « Voir plus de détails »", async () => {
    const user = userEvent.setup();
    renderDashboard();
    const more = screen.getByRole("button", { name: "Voir plus de détails" });
    const details = document.getElementById(more.getAttribute("aria-controls")!)!;

    expect(more).toHaveAttribute("aria-expanded", "false");
    expect(details).toHaveClass("hidden", "md:contents");
    expect(details).toContainElement(card("Reçus par tag"));
    expect(details).toContainElement(card("Entrées et sorties"));
    expect(details).not.toContainElement(card("Dépenses par tag"));

    await user.click(more);
    expect(screen.getByRole("button", { name: "Voir moins de détails" })).toHaveAttribute(
      "aria-expanded",
      "true",
    );
    expect(details).not.toHaveClass("hidden");
  });

  test("sans compte à afficher, invite à en créer un", () => {
    renderDashboard(emptyData);

    expect(screen.getByRole("link", { name: "Gérer mes comptes" })).toHaveAttribute(
      "href",
      "/comptes",
    );
    expect(screen.queryByRole("group")).not.toBeInTheDocument();
  });
});
