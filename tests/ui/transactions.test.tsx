// @vitest-environment jsdom
import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, test, vi } from "vitest";
import { TransactionSummary } from "@/components/molecules/transaction-summary";
import { NewTransactionButton, NewTransactionFab } from "@/components/organisms/new-transaction";
import { TransactionForm } from "@/components/organisms/transaction-form";
import { TransactionHistory } from "@/components/organisms/transaction-history";
import { countFilters, NO_CRITERIA } from "@/hooks/use-history-search";
import type { EntryAccount, HistoryPage, TransactionView } from "@/lib/transactions/queries";
import { FeedbackProvider } from "@/providers/feedback-provider";

const mocks = vi.hoisted(() => ({
  createTransaction: vi.fn(),
  updateTransaction: vi.fn(),
  removeTransaction: vi.fn(),
  restoreTransaction: vi.fn(),
  searchHistory: vi.fn(),
  pathname: { current: "/" },
}));

vi.mock("@/actions/transactions", () => mocks);
// La lecture en base n'est pas nécessaire : seuls les types sont utilisés ici.
vi.mock("@/lib/transactions/queries", () => ({}));
vi.mock("next/navigation", () => ({ usePathname: () => mocks.pathname.current }));

const TODAY = "2026-03-31";

const accounts: EntryAccount[] = [
  { id: "a1", name: "Courant", tags: [{ id: "t1", name: "Courses", color: "#00aa00" }] },
  { id: "a2", name: "Livret", tags: [{ id: "t2", name: "Épargne", color: "#0000aa" }] },
];

const row: TransactionView = {
  id: "x1",
  rawLabel: "CB CARREFOUR 0901",
  customLabel: "Courses",
  amount: -4520,
  date: new Date("2026-03-10T00:00:00Z"),
  type: "EXPENSE",
  status: "MANUAL",
  tag: { id: "t1", name: "Alimentation", color: "#00aa00" },
  isImported: false,
  isHidden: false,
  isCounted: true,
  transfer: null,
  version: "v1",
};

const page = (rows: TransactionView[] = [row], hasMore = false): HistoryPage => ({
  rows,
  hasMore,
});

const done = (message: string) => ({ status: "success", message });

/** Champs reçus par une action de formulaire simulée. */
const sentFields = (action: ReturnType<typeof vi.fn>) =>
  Object.fromEntries((action.mock.calls[0]?.[1] as FormData).entries());

/** Texte où les espaces insécables sont ramenées à des espaces. */
const plain = (element: Element) => element.textContent?.replace(/\s/g, " ");

/** Affiche l'historique sous le fournisseur de confirmations. */
function renderHistory(initial = page(), isWritable = true) {
  const history = (current: HistoryPage) => (
    <FeedbackProvider>
      <TransactionHistory
        accountId="a1"
        initial={current}
        tagChoices={accounts[0]!.tags}
        usedTags={accounts[0]!.tags}
        today={TODAY}
        isWritable={isWritable}
      />
    </FeedbackProvider>
  );
  const view = render(history(initial));
  return { ...view, refresh: (next: HistoryPage) => view.rerender(history(next)) };
}

/** Ouvre la saisie par le bouton flottant. */
async function openFab(pathname = "/", entry = accounts) {
  mocks.pathname.current = pathname;
  render(
    <FeedbackProvider>
      <NewTransactionFab accounts={entry} today={TODAY} />
    </FeedbackProvider>,
  );
  await userEvent.click(screen.getByRole("button", { name: "Nouvelle opération" }));
  return screen.findByRole("dialog", { name: "Nouvelle opération" });
}

beforeEach(() => {
  for (const mock of Object.values(mocks)) {
    if (typeof mock === "function") mock.mockReset();
  }
});

describe("saisie rapide", () => {
  test("place le bouton flottant en bas à droite, sur mobile seulement", () => {
    mocks.pathname.current = "/";
    render(<NewTransactionFab accounts={accounts} today={TODAY} />);

    expect(screen.getByRole("button", { name: "Nouvelle opération" })).toHaveClass(
      "fixed",
      "right-4",
      "md:hidden",
    );
  });

  test("propose une dépense du jour, avec le tag laissé aux règles", async () => {
    mocks.createTransaction.mockResolvedValue(done("Opération enregistrée."));
    const dialog = await openFab();

    expect(within(dialog).getByRole("radio", { name: "Dépense" })).toBeChecked();
    expect(within(dialog).getByLabelText("Date")).toHaveValue(TODAY);
    expect(within(dialog).getByLabelText("Compte")).toHaveValue("a1");
    expect(within(dialog).queryByLabelText(/Compte crédité/)).not.toBeInTheDocument();
    await userEvent.type(within(dialog).getByLabelText("Montant en euros"), "12,50");
    await userEvent.type(within(dialog).getByLabelText("Libellé"), "Boulangerie");
    await userEvent.click(within(dialog).getByRole("button", { name: "Enregistrer" }));

    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    expect(sentFields(mocks.createTransaction)).toEqual({
      type: "EXPENSE",
      amount: "12,50",
      label: "Boulangerie",
      accountId: "a1",
      date: TODAY,
      tagId: "",
    });
    expect(screen.getByText("Opération enregistrée.")).toBeInTheDocument();
  });

  test.each([
    ["/comptes/a2", "a2"],
    ["/comptes/inconnu", "a1"],
    ["/comptes", "a1"],
  ])("choisit d'avance le compte de la page %s", async (pathname, expected) => {
    const dialog = await openFab(pathname);

    expect(within(dialog).getByLabelText("Compte")).toHaveValue(expected);
  });

  test("propose les tags du compte choisi", async () => {
    const dialog = await openFab();
    const tags = () =>
      within(within(dialog).getByLabelText("Tag (facultatif)"))
        .getAllByRole("option")
        .map((option) => option.textContent);
    expect(tags()).toEqual(["Automatique", "Courses"]);

    await userEvent.selectOptions(within(dialog).getByLabelText("Compte"), "a2");

    expect(tags()).toEqual(["Automatique", "Épargne"]);
  });

  test("demande le compte crédité d'un virement, sans le compte débité", async () => {
    const dialog = await openFab();

    await userEvent.click(within(dialog).getByRole("radio", { name: "Virement interne" }));

    const destinations = () =>
      within(within(dialog).getByLabelText(/Compte crédité/))
        .getAllByRole("option")
        .map((option) => option.textContent);
    expect(destinations()).toEqual(["Aucun", "Livret"]);
    await userEvent.selectOptions(within(dialog).getByLabelText("Compte débité"), "a2");
    expect(destinations()).toEqual(["Aucun", "Courant"]);
  });

  test("se rabat sur un autre compte si celui choisi disparaît pendant la saisie", () => {
    const form = (list: EntryAccount[]) => (
      <TransactionForm accounts={list} today={TODAY} defaultAccountId="a2" onClose={() => {}} />
    );
    const { rerender } = render(form(accounts));

    rerender(form([accounts[0]!]));

    expect(screen.getByLabelText("Compte")).toHaveValue("a1");
  });

  test("invite à créer un compte quand il n'y en a pas", async () => {
    const dialog = await openFab("/", []);

    const link = within(dialog).getByRole("link", { name: "Créez d'abord un compte" });
    expect(link).toHaveAttribute("href", "/comptes");
    link.addEventListener("click", (event) => event.preventDefault());
    await userEvent.click(link);
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
  });

  test("offre un bouton sur ordinateur, avec le compte de la page", async () => {
    render(<NewTransactionButton accounts={accounts} today={TODAY} defaultAccountId="a2" />);

    const trigger = screen.getByRole("button", { name: "Nouvelle opération" });
    expect(trigger.closest("div")).toHaveClass("hidden", "md:block");
    await userEvent.click(trigger);
    const dialog = await screen.findByRole("dialog");
    expect(within(dialog).getByLabelText("Compte")).toHaveValue("a2");
    await userEvent.click(within(dialog).getByRole("button", { name: "Annuler" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
  });
});

describe("ligne d'opération", () => {
  test("montre le libellé de substitution, puis l'origine, le statut et le montant", () => {
    const { container } = render(<TransactionSummary transaction={row} />);

    const [title, origin] = container.querySelectorAll("p");
    expect(title).toHaveTextContent("Courses");
    expect(title).toHaveClass("text-base", "font-semibold");
    expect(origin).toHaveTextContent("Libellé d'origine : CB CARREFOUR 0901");
    expect(origin).toHaveClass("text-xs");
    expect(screen.getByText("En attente relevé")).toBeInTheDocument();
    expect(screen.getByText("Alimentation")).toBeInTheDocument();
    expect(screen.getByText("10 mars 2026")).toBeInTheDocument();
    expect(plain(container)).toContain("-45,20 €");
  });

  test.each([
    ["CONFIRMED", "Confirmée par relevé"],
    ["RECONCILED", "Rapprochée"],
  ])("distingue une ligne %s d'une saisie en attente", (status, label) => {
    const { container } = render(
      <TransactionSummary transaction={{ ...row, status, customLabel: null, tag: null }} />,
    );

    expect(screen.getByText(label)).toHaveClass("sr-only");
    expect(screen.queryByText("En attente relevé")).not.toBeInTheDocument();
    expect(container.querySelector("p")).toHaveTextContent("CB CARREFOUR 0901");
    expect(screen.queryByText(/Libellé d'origine/)).not.toBeInTheDocument();
  });

  test("affiche un revenu en vert avec son signe", () => {
    const { container } = render(
      <TransactionSummary transaction={{ ...row, type: "INCOME", amount: 120_000 }} />,
    );

    expect(container.querySelector(".text-success.tabular-nums")).toHaveTextContent(/^\+1/);
  });

  test("grise un virement, nomme le compte lié et signale ce qui est hors solde", () => {
    const { container } = render(
      <TransactionSummary
        transaction={{
          ...row,
          type: "INTERNAL_TRANSFER",
          isCounted: false,
          transfer: { accountName: "Livret", canChange: true },
        }}
      />,
    );

    expect(container.querySelector(".tabular-nums")).toHaveClass("text-muted-foreground");
    expect(screen.getByText("Virement interne :")).toHaveClass("sr-only");
    expect(screen.getByText("Lié à Livret")).toBeInTheDocument();
    expect(screen.getByText("Avant la date de départ, hors solde")).toBeInTheDocument();
  });

  test("ne nomme pas un compte lié inaccessible", () => {
    render(
      <TransactionSummary
        transaction={{ ...row, transfer: { accountName: null, canChange: false } }}
      />,
    );

    expect(screen.queryByText(/Lié à/)).not.toBeInTheDocument();
  });
});

describe("modification et suppression", () => {
  const edit = () => screen.getByRole("button", { name: /^Modifier l'opération Courses/ });
  const remove = () => screen.getByRole("button", { name: /^Supprimer l'opération Courses/ });

  test("préremplit la modification et rappelle le libellé d'origine, non modifiable", async () => {
    mocks.updateTransaction.mockResolvedValue(done("Opération mise à jour."));
    renderHistory();

    await userEvent.click(edit());

    const dialog = await screen.findByRole("dialog", { name: "Modifier l'opération" });
    expect(plain(dialog)).toContain("« CB CARREFOUR 0901 »");
    expect(within(dialog).queryByDisplayValue("CB CARREFOUR 0901")).not.toBeInTheDocument();
    expect(within(dialog).getByLabelText("Montant en euros")).toHaveValue("45,20");
    expect(within(dialog).getByLabelText("Date")).toHaveValue("2026-03-10");
    await userEvent.click(within(dialog).getByRole("button", { name: "Enregistrer" }));

    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    expect(sentFields(mocks.updateTransaction)).toEqual({
      transactionId: "x1",
      version: "v1",
      type: "EXPENSE",
      amount: "45,20",
      date: "2026-03-10",
      customLabel: "Courses",
      tagId: "t1",
    });
  });

  test("avertit et demande un accord avant de retirer un mouvement lié", async () => {
    mocks.updateTransaction.mockResolvedValue({ status: "error", message: "Cochez la case." });
    renderHistory(
      page([
        {
          ...row,
          customLabel: null,
          tag: null,
          type: "INTERNAL_TRANSFER",
          transfer: { accountName: "Livret", canChange: true },
        },
      ]),
    );
    await userEvent.click(screen.getByRole("button", { name: /^Modifier l'opération CB/ }));
    const dialog = await screen.findByRole("dialog");
    expect(within(dialog).queryByRole("checkbox")).not.toBeInTheDocument();

    await userEvent.click(within(dialog).getByRole("radio", { name: "Dépense" }));
    await userEvent.click(within(dialog).getByRole("checkbox", { name: /mouvement lié/ }));
    await userEvent.click(within(dialog).getByRole("button", { name: "Enregistrer" }));

    expect(await within(dialog).findByText("Cochez la case.")).toBeInTheDocument();
    expect(sentFields(mocks.updateTransaction)).toMatchObject({
      confirmUnlink: "on",
      tagId: "",
      customLabel: "",
    });
  });

  test("n'offre pas de supprimer un virement hors d'atteinte, et l'explique", async () => {
    renderHistory(page([{ ...row, transfer: { accountName: null, canChange: false } }]));

    expect(screen.queryByRole("button", { name: /^Supprimer/ })).not.toBeInTheDocument();
    await userEvent.click(edit());

    const dialog = await screen.findByRole("dialog");
    expect(within(dialog).getByText(/seuls son libellé et son tag/)).toBeInTheDocument();
    expect(
      within(dialog).queryByRole("button", { name: "Supprimer l'opération" }),
    ).not.toBeInTheDocument();
  });

  test("supprime une saisie manuelle après confirmation", async () => {
    mocks.removeTransaction.mockResolvedValue(done("Opération supprimée."));
    renderHistory();

    await userEvent.click(remove());
    const dialog = await screen.findByRole("dialog", { name: "Supprimer l'opération" });
    expect(dialog).toHaveAccessibleDescription(/Courses/);
    expect(within(dialog).queryByRole("radio")).not.toBeInTheDocument();
    expect(mocks.removeTransaction).not.toHaveBeenCalled();
    await userEvent.click(within(dialog).getByRole("button", { name: "Confirmer" }));

    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    expect(sentFields(mocks.removeTransaction)).toEqual({ transactionId: "x1", mode: "delete" });
  });

  test.each([
    [null, "hide"],
    [/Supprimer définitivement/, "delete"],
  ])("propose de masquer une opération importée (choix %s)", async (choice, mode) => {
    mocks.removeTransaction.mockResolvedValue(done("Fait."));
    renderHistory(
      page([{ ...row, isImported: true, transfer: { accountName: "Livret", canChange: true } }]),
    );

    await userEvent.click(remove());
    const dialog = await screen.findByRole("dialog");
    expect(dialog).toHaveTextContent("le mouvement de l'autre compte suit le même sort");
    expect(within(dialog).getByRole("radio", { name: /^Masquer/ })).toBeChecked();
    if (choice) await userEvent.click(within(dialog).getByRole("radio", { name: choice }));
    await userEvent.click(within(dialog).getByRole("button", { name: "Confirmer" }));

    await waitFor(() => expect(mocks.removeTransaction).toHaveBeenCalled());
    expect(sentFields(mocks.removeTransaction)).toEqual({ transactionId: "x1", mode });
  });

  test("ouvre la modification d'un toucher sur mobile", async () => {
    renderHistory();

    fireEvent.click(screen.getByRole("button", { name: /^Ouvrir l'opération Courses/ }));

    expect(
      await screen.findByRole("dialog", { name: "Modifier l'opération" }),
    ).toBeInTheDocument();
    expect(screen.getByText(/glissez vers la gauche pour la supprimer/)).toHaveClass("md:hidden");
  });

  test("restaure une opération masquée, et garde un refus sous la ligne", async () => {
    mocks.restoreTransaction.mockResolvedValue({ status: "error", message: "Impossible." });
    renderHistory(page([{ ...row, isHidden: true }]));

    expect(screen.queryByRole("button", { name: /^Modifier/ })).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: /^Restaurer l'opération Courses/ }));

    expect(await screen.findByText("Impossible.")).toBeInTheDocument();
    expect(sentFields(mocks.restoreTransaction)).toEqual({ transactionId: "x1" });
  });

  test("ne propose rien sur un compte archivé", () => {
    renderHistory(page(), false);

    expect(screen.queryByRole("button", { name: /l'opération/ })).not.toBeInTheDocument();
    expect(screen.queryByText(/glissez vers la gauche/)).not.toBeInTheDocument();
  });

  test("annonce un historique vide", () => {
    renderHistory(page([]));

    expect(screen.getByText("Aucune opération sur ce compte pour le moment.")).toBeInTheDocument();
  });
});

describe("recherche et filtres", () => {
  const searchFor = async (text: string) => {
    await userEvent.type(screen.getByRole("searchbox"), text);
    await userEvent.click(screen.getByRole("button", { name: "Rechercher" }));
  };
  const other = { ...row, id: "x2", customLabel: "Péage" };

  test("compte les filtres actifs, recherche exclue", () => {
    expect(countFilters(NO_CRITERIA)).toBe(0);
    expect(countFilters({ ...NO_CRITERIA, search: "a" })).toBe(0);
    expect(
      countFilters({ from: "2026-01-01", to: "2026-02-01", tagId: "t", status: "manual", search: "" }),
    ).toBe(4);
  });

  test("interroge le serveur sans jamais mettre le texte dans l'adresse", async () => {
    mocks.searchHistory.mockResolvedValue(page([other]));
    renderHistory();
    const address = window.location.href;
    expect(screen.getByRole("search")).toHaveAttribute("method", "post");

    await searchFor("péage");

    expect(await screen.findByText("Péage")).toBeInTheDocument();
    expect(mocks.searchHistory).toHaveBeenLastCalledWith({
      accountId: "a1",
      from: "",
      to: "",
      tagId: "",
      status: "all",
      search: "péage",
      limit: 50,
    });
    expect(window.location.href).toBe(address);
  });

  test("revient à l'historique complet quand la recherche est vidée", async () => {
    mocks.searchHistory.mockResolvedValue(page([]));
    renderHistory();
    await searchFor("rien");
    expect(await screen.findByText("Aucune opération ne correspond.")).toBeInTheDocument();

    await userEvent.clear(screen.getByRole("searchbox"));
    await userEvent.click(screen.getByRole("button", { name: "Rechercher" }));

    expect(screen.getByText("Courses")).toBeInTheDocument();
    expect(mocks.searchHistory).toHaveBeenCalledTimes(1);
  });

  test("réinterroge le serveur quand l'historique change", async () => {
    mocks.searchHistory.mockResolvedValue(page([other]));
    const { refresh } = renderHistory();
    await searchFor("péage");
    await screen.findByText("Péage");

    refresh(page());

    await waitFor(() => expect(mocks.searchHistory).toHaveBeenCalledTimes(2));
  });

  test("garde les lignes pendant l'attente et ignore une réponse dépassée", async () => {
    const answers: ((value: HistoryPage) => void)[] = [];
    mocks.searchHistory.mockImplementation(
      () => new Promise<HistoryPage>((resolve) => answers.push(resolve)),
    );
    renderHistory();
    await searchFor("a");
    expect(screen.getByText("Recherche en cours…")).toBeInTheDocument();
    expect(screen.getByText("Courses")).toBeInTheDocument();
    await searchFor("b");

    await act(async () => answers[0]!(page([{ ...other, customLabel: "Dépassée" }])));
    await act(async () => answers[1]!(page([other])));

    expect(screen.getByText("Péage")).toBeInTheDocument();
    expect(screen.queryByText("Dépassée")).not.toBeInTheDocument();
    expect(screen.queryByText("Recherche en cours…")).not.toBeInTheDocument();
  });

  test.each([
    ["une réponse vide", () => Promise.resolve(null)],
    ["une panne", () => Promise.reject(new Error("réseau"))],
  ])("signale %s", async (_case, answer) => {
    mocks.searchHistory.mockImplementation(answer);
    renderHistory();

    await searchFor("a");

    expect(await screen.findByText("La recherche a échoué. Réessayez.")).toBeInTheDocument();
  });

  test("ignore la panne d'une demande dépassée", async () => {
    let fail: (reason: Error) => void = () => {};
    mocks.searchHistory
      .mockImplementationOnce(() => new Promise((_resolve, reject) => (fail = reject)))
      .mockResolvedValue(page([other]));
    renderHistory();
    await searchFor("a");
    await searchFor("b");
    await screen.findByText("Péage");

    await act(async () => fail(new Error("réseau")));

    expect(screen.queryByText(/a échoué/)).not.toBeInTheDocument();
  });

  test("applique les filtres choisis dans leur fenêtre, puis les efface", async () => {
    mocks.searchHistory.mockResolvedValue(page([{ ...row, isHidden: true }]));
    renderHistory();
    await userEvent.click(screen.getByRole("button", { name: "Filtres" }));
    const dialog = await screen.findByRole("dialog", { name: "Filtrer l'historique" });
    fireEvent.change(within(dialog).getByLabelText("Du"), { target: { value: "2026-03-01" } });
    await userEvent.selectOptions(within(dialog).getByLabelText("Tag"), "t1");
    await userEvent.selectOptions(within(dialog).getByLabelText("Statut"), "hidden");
    expect(mocks.searchHistory).not.toHaveBeenCalled();

    await userEvent.click(within(dialog).getByRole("button", { name: "Appliquer" }));

    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    expect(mocks.searchHistory).toHaveBeenLastCalledWith(
      expect.objectContaining({ from: "2026-03-01", to: "", tagId: "t1", status: "hidden" }),
    );
    expect(screen.getByText("Masquées")).toBeInTheDocument();
    expect(await screen.findByRole("button", { name: /^Restaurer/ })).toBeInTheDocument();
    expect(screen.queryByText(/glissez vers la gauche/)).not.toBeInTheDocument();

    await userEvent.click(screen.getByRole("button", { name: "Filtres, 3 actifs" }));
    await userEvent.click(await screen.findByRole("button", { name: "Tout effacer" }));

    await waitFor(() => expect(screen.getByRole("button", { name: "Filtres" })).toBeVisible());
    expect(screen.queryByText("Masquées")).not.toBeInTheDocument();
  });

  test("affiche plus de lignes à la demande", async () => {
    mocks.searchHistory.mockResolvedValue(page([row, other]));
    renderHistory(page([row], true));

    await userEvent.click(screen.getByRole("button", { name: "Afficher plus" }));

    expect(await screen.findByText("Péage")).toBeInTheDocument();
    expect(mocks.searchHistory).toHaveBeenLastCalledWith(
      expect.objectContaining({ limit: 100 }),
    );
    expect(screen.queryByRole("button", { name: "Afficher plus" })).not.toBeInTheDocument();
  });
});
