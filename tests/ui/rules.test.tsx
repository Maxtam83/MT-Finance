// @vitest-environment jsdom
import { act, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, test, vi } from "vitest";
import { RuleDescription } from "@/components/molecules/rule-description";
import { RulesPanel } from "@/components/organisms/rules-panel";
import type { RuleAccount, RuleSummary } from "@/lib/rules/queries";
import { FeedbackProvider } from "@/providers/feedback-provider";

const mocks = vi.hoisted(() => ({
  createRule: vi.fn(),
  updateRule: vi.fn(),
  deleteRule: vi.fn(),
  moveRule: vi.fn(),
  moveRuleTo: vi.fn(),
}));

vi.mock("@/actions/rules", () => mocks);
// La lecture en base n'est pas nécessaire : seuls les types sont utilisés ici.
vi.mock("@/lib/rules/queries", () => ({}));

const rule: RuleSummary = {
  id: "r1",
  pattern: "carrefour",
  replacementLabel: "Courses",
  accountId: null,
  accountName: null,
  tag: { id: "t1", name: "Alimentation", color: "#00aa00" },
  isTransfer: false,
  status: "active",
};

const tags = [{ id: "t1", name: "Alimentation" }];

const accounts: RuleAccount[] = [
  { id: "a1", name: "Courant", isActive: true, isShared: false },
  { id: "a2", name: "Commun", isActive: false, isShared: true },
];

/** Champs reçus par une action simulée. */
const sentFields = (action: ReturnType<typeof vi.fn>) =>
  Object.fromEntries((action.mock.calls[0]?.[1] as FormData).entries());

/** Réussite renvoyée par le serveur. */
const done = (message: string) => ({ status: "success", message });

/** Affiche l'onglet des règles sous le fournisseur de confirmations. */
const renderPanel = (rules: RuleSummary[]) =>
  render(
    <FeedbackProvider>
      <RulesPanel rules={rules} tags={tags} accounts={accounts} />
    </FeedbackProvider>,
  );

beforeEach(() => {
  for (const mock of Object.values(mocks)) mock.mockReset();
});

describe("liste des règles", () => {
  test("numérote les règles et bloque les déplacements impossibles", () => {
    renderPanel([rule, { ...rule, id: "r2", pattern: "uber" }]);

    expect(screen.getAllByRole("listitem")).toHaveLength(2);
    expect(screen.getByLabelText("Priorité 1")).toHaveTextContent("1");
    expect(screen.getByRole("button", { name: "Monter la règle 1" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Descendre la règle 1" })).toBeEnabled();
    expect(screen.getByRole("button", { name: "Monter la règle 2" })).toBeEnabled();
    expect(screen.getByRole("button", { name: "Descendre la règle 2" })).toBeDisabled();
  });

  test("explique son fonctionnement et invite à créer la première règle", () => {
    renderPanel([]);

    expect(screen.getByText(/la plus haute l'emporte/)).toBeInTheDocument();
    expect(screen.getByText(/Aucune règle pour le moment/)).toBeInTheDocument();
    expect(screen.queryByRole("list")).not.toBeInTheDocument();
  });

  /** Texte complet d'une ligne, mentions réservées aux lecteurs d'écran comprises. */
  const lines = (container: HTMLElement) =>
    [...container.querySelectorAll("p")].map((line) => line.textContent);

  test("montre le mot-clé en titre, puis son effet sur une seule ligne", () => {
    const { container } = render(<RuleDescription rule={rule} />);

    expect(lines(container)).toEqual([
      "Mot-clé : carrefour",
      "Tag : AlimentationNouveau libellé : Courses",
    ]);
    const [title, details] = container.querySelectorAll("p");
    // Deux styles seulement : le titre, puis les détails.
    expect(title).toHaveClass("text-base", "font-semibold");
    expect(details).toHaveClass("text-sm", "text-muted-foreground");
    for (const part of details?.querySelectorAll("*") ?? []) {
      expect(part.getAttribute("class") ?? "").not.toMatch(/(?:^| )(?:text-(?:xs|base|foreground)|font-)/);
    }
  });

  test("liste tous les mots-clés d'une règle, séparés par un point médian", () => {
    const { container } = render(
      <RuleDescription rule={{ ...rule, pattern: "mcdo\nburger king\nkfc" }} />,
    );

    expect(lines(container)[0]).toBe("Mots-clés : mcdo · burger king · kfc");
  });

  test("n'indique le compte que si la règle en vise un", () => {
    const { container, rerender } = render(<RuleDescription rule={rule} />);
    expect(container).not.toHaveTextContent("Compte :");

    rerender(
      <RuleDescription
        rule={{ ...rule, tag: null, replacementLabel: null, accountId: "a1", accountName: "Courant" }}
      />,
    );

    expect(lines(container)).toEqual(["Mot-clé : carrefour", "Compte : Courant"]);
  });

  test("n'ajoute pas de ligne vide à une règle qui n'a plus aucun effet", () => {
    const { container } = render(
      <RuleDescription rule={{ ...rule, tag: null, replacementLabel: null, status: "empty" }} />,
    );

    expect(lines(container)).toEqual([
      "Mot-clé : carrefour",
      "Sans effet : ajoutez un tag, un libellé ou le virement interne, ou supprimez cette règle.",
    ]);
  });

  test("annonce un virement interne parmi les effets de la règle", () => {
    const { container } = render(
      <RuleDescription rule={{ ...rule, tag: null, replacementLabel: null, isTransfer: true }} />,
    );

    expect(lines(container)).toEqual(["Mot-clé : carrefour", "Type : Virement interne"]);
  });

  test.each([
    ["inactive" as const, /^Inactive : sur ce compte joint/],
    ["empty" as const, /^Sans effet : /],
    ["unreadable" as const, /^Illisible : ses mots-clés/],
  ])("signale une règle « %s » avec une phrase d'explication", (status, note) => {
    render(
      <RuleDescription
        rule={{
          ...rule,
          status,
          pattern: status === "unreadable" ? null : "x",
          accountId: "a9",
          accountName: status === "inactive" ? "Commun" : null,
          tag: null,
          replacementLabel: null,
        }}
      />,
    );

    expect(screen.getByText(note)).toBeInTheDocument();
    expect(
      screen.getByText(status === "inactive" ? "Commun" : "Compte non accessible"),
    ).toBeInTheDocument();
    expect(screen.queryByText("Nouveau libellé :")).not.toBeInTheDocument();
    expect(screen.queryByText("Règle illisible") !== null).toBe(status === "unreadable");
  });
});

describe("création d'une règle", () => {
  test("transmet les champs et annonce les transactions mises à jour", async () => {
    const message = "Règle enregistrée — 14 transactions passées mises à jour.";
    mocks.createRule.mockResolvedValue(done(message));
    const user = userEvent.setup();
    renderPanel([]);

    await user.click(screen.getByRole("button", { name: "Nouvelle règle" }));
    await user.type(screen.getByLabelText("Mots-clés détectés dans le libellé bancaire"), "uber");
    await user.selectOptions(screen.getByLabelText("Compte visé"), "a1");
    await user.selectOptions(screen.getByLabelText("Tag à associer"), "t1");
    await user.type(screen.getByLabelText("Libellé de substitution (facultatif)"), "Trajet");
    await user.click(screen.getByRole("button", { name: "Créer la règle" }));

    expect(await screen.findByText(message)).toBeInTheDocument();
    expect(sentFields(mocks.createRule)).toEqual({
      pattern: "uber",
      accountId: "a1",
      tagId: "t1",
      replacementLabel: "Trajet",
    });
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
  });

  test("envoie plusieurs mots-clés, un par ligne", async () => {
    mocks.createRule.mockResolvedValue(done("Règle enregistrée."));
    const user = userEvent.setup();
    renderPanel([]);

    await user.click(screen.getByRole("button", { name: "Nouvelle règle" }));
    const patterns = screen.getByLabelText("Mots-clés détectés dans le libellé bancaire");
    expect(patterns).toHaveAccessibleDescription(/Un mot-clé par ligne/);
    await user.type(patterns, "mcdo{Enter}burger king{Enter}kfc");
    await user.selectOptions(screen.getByLabelText("Tag à associer"), "t1");
    await user.click(screen.getByRole("button", { name: "Créer la règle" }));

    await waitFor(() => expect(mocks.createRule).toHaveBeenCalled());
    expect(sentFields(mocks.createRule).pattern).toBe("mcdo\nburger king\nkfc");
  });

  test("propose de marquer les opérations reconnues comme virements internes", async () => {
    mocks.createRule.mockResolvedValue(done("Règle enregistrée."));
    const user = userEvent.setup();
    renderPanel([]);

    await user.click(screen.getByRole("button", { name: "Nouvelle règle" }));
    await user.type(screen.getByLabelText("Mots-clés détectés dans le libellé bancaire"), "FR76 0000");
    const transfer = screen.getByRole("checkbox", { name: "Virement interne" });
    expect(transfer).not.toBeChecked();
    expect(transfer).toHaveAccessibleDescription(/Un IBAN fait un mot-clé précis/);
    await user.click(transfer);
    await user.click(screen.getByRole("button", { name: "Créer la règle" }));

    await waitFor(() => expect(mocks.createRule).toHaveBeenCalled());
    expect(sentFields(mocks.createRule).isTransfer).toBe("on");
  });

  test("reprend la case d'une règle qui marque déjà les virements", async () => {
    const user = userEvent.setup();
    renderPanel([{ ...rule, isTransfer: true }]);

    await user.click(screen.getByRole("button", { name: "Modifier la règle 1" }));

    expect(screen.getByRole("checkbox", { name: "Virement interne" })).toBeChecked();
  });

  test("signale les comptes joints et archivés dans la liste", async () => {
    const user = userEvent.setup();
    renderPanel([]);

    await user.click(screen.getByRole("button", { name: "Nouvelle règle" }));

    expect(screen.getByRole("option", { name: "Tous les comptes" })).toBeInTheDocument();
    expect(screen.getByRole("option", { name: "Courant" })).toBeInTheDocument();
    expect(
      screen.getByRole("option", { name: "Commun · compte joint · archivé" }),
    ).toBeInTheDocument();
  });

  test("indique que l'application au passé est en cours", async () => {
    let finish: (result: unknown) => void = () => {};
    mocks.createRule.mockReturnValue(new Promise((resolve) => (finish = resolve)));
    const user = userEvent.setup();
    renderPanel([]);
    await user.click(screen.getByRole("button", { name: "Nouvelle règle" }));
    await user.type(screen.getByLabelText("Mots-clés détectés dans le libellé bancaire"), "uber");

    await user.click(screen.getByRole("button", { name: "Créer la règle" }));

    expect(screen.getByRole("button", { name: "Application en cours…" })).toBeDisabled();
    // L'action doit aboutir : React retient sinon les mises à jour des tests suivants.
    await act(async () => finish(done("Terminé.")));
  });
});

describe("modification d'une règle", () => {
  test("préremplit les champs et referme après un succès", async () => {
    mocks.updateRule.mockResolvedValue(done("Règle enregistrée."));
    const user = userEvent.setup();
    renderPanel([{ ...rule, accountId: "a1", accountName: "Courant" }]);

    await user.click(screen.getByRole("button", { name: "Modifier la règle 1" }));
    await user.click(screen.getByRole("button", { name: "Annuler" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    await user.click(screen.getByRole("button", { name: "Modifier la règle 1" }));
    expect(screen.getByRole("dialog")).toHaveAccessibleDescription(
      /^Règle 1 : contient «\scarrefour\s»\.$/,
    );
    await user.click(screen.getByRole("button", { name: "Enregistrer" }));

    await waitFor(() =>
      expect(screen.queryByLabelText("Compte visé")).not.toBeInTheDocument(),
    );
    expect(sentFields(mocks.updateRule)).toEqual({
      ruleId: "r1",
      pattern: "carrefour",
      accountId: "a1",
      tagId: "t1",
      replacementLabel: "Courses",
    });
  });

  test.each([
    ["Ancien commun", "Ancien commun · indisponible"],
    [null, "Compte · indisponible"],
  ])(
    "n'élargit pas en silence une règle dont le compte est indisponible (%s)",
    async (accountName, option) => {
      const user = userEvent.setup();
      renderPanel([
        {
          ...rule,
          pattern: null,
          replacementLabel: null,
          tag: null,
          accountId: "a9",
          accountName,
          status: "inactive",
        },
      ]);

      await user.click(screen.getByRole("button", { name: "Modifier la règle 1" }));

      expect(screen.getByRole("dialog")).toHaveAccessibleDescription("Règle 1, illisible.");
      expect(screen.getByLabelText("Compte visé")).toHaveValue("a9");
      expect(screen.getByRole("option", { name: option })).toBeInTheDocument();
      expect(screen.getByLabelText("Mots-clés détectés dans le libellé bancaire")).toHaveValue("");
      expect(screen.getByLabelText("Tag à associer")).toHaveValue("");
    },
  );
});

describe("priorité et suppression", () => {
  test.each([
    ["Monter la règle 2", { ruleId: "r2", direction: "up" }],
    ["Descendre la règle 2", { ruleId: "r2", direction: "down" }],
  ])("« %s » transmet le sens choisi", async (name, expected) => {
    mocks.moveRule.mockResolvedValue(done("Priorité mise à jour."));
    renderPanel([rule, { ...rule, id: "r2" }, { ...rule, id: "r3" }]);

    await userEvent.setup().click(screen.getByRole("button", { name }));

    expect(await screen.findByText("Priorité mise à jour.")).toBeInTheDocument();
    expect(sentFields(mocks.moveRule)).toEqual(expected);
  });

  test("affiche le refus d'un déplacement près de la règle", async () => {
    mocks.moveRule.mockResolvedValue({ status: "error", message: "Impossible." });
    renderPanel([rule, { ...rule, id: "r2" }]);

    await userEvent.setup().click(screen.getByRole("button", { name: "Monter la règle 2" }));

    expect(await screen.findByText("Impossible.")).toBeInTheDocument();
  });

  test("prévient du recalcul avant de supprimer", async () => {
    mocks.deleteRule.mockResolvedValue(done("Règle supprimée."));
    const user = userEvent.setup();
    renderPanel([rule]);

    await user.click(screen.getByRole("button", { name: "Supprimer la règle 1" }));
    expect(screen.getByRole("dialog")).toHaveAccessibleDescription(
      /^Règle 1 : contient «\scarrefour\s»\.$/,
    );
    expect(screen.getByText(/seront recalculées avec vos autres règles/)).toBeInTheDocument();
    expect(mocks.deleteRule).not.toHaveBeenCalled();
    await user.click(screen.getByRole("button", { name: "Supprimer la règle" }));

    await waitFor(() => expect(sentFields(mocks.deleteRule)).toEqual({ ruleId: "r1" }));
  });
});
