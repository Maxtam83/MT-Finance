// @vitest-environment jsdom
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, test, vi } from "vitest";
import { TransactionHistory } from "@/components/organisms/transaction-history";
import type { HistoryPage, TagOption, TransactionView } from "@/lib/transactions/queries";
import { FeedbackProvider } from "@/providers/feedback-provider";

const mocks = vi.hoisted(() => ({
  bulkTransactions: vi.fn(),
  searchHistory: vi.fn(),
  updateTransaction: vi.fn(),
  removeTransaction: vi.fn(),
  restoreTransaction: vi.fn(),
}));

vi.mock("@/actions/transactions", () => mocks);
// La lecture en base n'est pas nécessaire : seuls les types sont utilisés ici.
vi.mock("@/lib/transactions/queries", () => ({}));

const TODAY = "2026-03-31";
const tags: TagOption[] = [{ id: "t1", name: "Courses", color: "#00aa00" }];

const row: TransactionView = {
  id: "x1",
  rawLabel: "CB CARREFOUR 0901",
  customLabel: "Courses",
  amount: -4520,
  date: new Date("2026-03-10T00:00:00Z"),
  type: "EXPENSE",
  status: "MANUAL",
  tag: tags[0]!,
  isImported: false,
  isHidden: false,
  isCounted: true,
  transfer: null,
  version: "v1",
};
const other: TransactionView = { ...row, id: "x2", customLabel: "Péage", rawLabel: "PEAGE A6" };

const page = (rows: TransactionView[] = [row]): HistoryPage => ({ rows, hasMore: false });
const done = (message: string) => ({ status: "success", message });

/** Champs reçus par la première action, un champ répété ne gardant que sa dernière valeur. */
const sentFields = (action: ReturnType<typeof vi.fn>) =>
  Object.fromEntries((action.mock.calls[0]?.[1] as FormData).entries());
/** Toutes les valeurs d'un champ répété. */
const sentAll = (action: ReturnType<typeof vi.fn>, name: string) =>
  (action.mock.calls[0]?.[1] as FormData).getAll(name);

/** Affiche l'historique sous le fournisseur de confirmations. */
function renderHistory(initial = page(), isWritable = true) {
  const history = (current: HistoryPage) => (
    <FeedbackProvider>
      <TransactionHistory
        accountId="a1"
        initial={current}
        tagChoices={tags}
        usedTags={tags}
        today={TODAY}
        isWritable={isWritable}
      />
    </FeedbackProvider>
  );
  const view = render(history(initial));
  return { ...view, refresh: (next: HistoryPage) => view.rerender(history(next)) };
}

const start = () =>
  userEvent.click(screen.getByRole("button", { name: "Sélectionner des opérations" }));
const bar = () => screen.getByRole("group", { name: "Actions sur les opérations sélectionnées" });
const count = () => within(bar()).getByRole("status");
const pick = (name: RegExp) => userEvent.click(screen.getByRole("checkbox", { name }));
const action = (name: string) => within(bar()).getByRole("button", { name });
const noBar = () =>
  expect(screen.queryByRole("group", { name: /Actions sur/ })).not.toBeInTheDocument();

/** Ouvre la sélection et coche les deux opérations. */
async function selectBoth() {
  renderHistory(page([row, other]));
  await start();
  await pick(/Courses/);
  await pick(/Péage/);
}

beforeEach(() => {
  for (const mock of Object.values(mocks)) mock.mockReset();
});

describe("sélection en lot", () => {
  test("remplace les gestes de chaque ligne par une case, avec une barre d'actions", async () => {
    renderHistory(page([row, other]));
    noBar();

    await start();

    expect(screen.getAllByRole("checkbox")).toHaveLength(2);
    expect(screen.queryByRole("button", { name: /^Modifier l'opération/ })).not.toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: "Sélectionner des opérations" }),
    ).not.toBeInTheDocument();
    expect(screen.getByText(/Cochez les opérations à traiter ensemble/)).toBeInTheDocument();
    expect(count()).toHaveTextContent("0 sur 2 sélectionnées");
    for (const name of ["Tag", "Libellé", "Supprimer"]) expect(action(name)).toBeDisabled();
  });

  test("coche une ligne en la touchant, puis tout ou rien", async () => {
    renderHistory(page([row, other]));
    await start();

    await userEvent.click(screen.getByText("Péage"));
    expect(count()).toHaveTextContent("1 sur 2 sélectionnées");
    expect(screen.getByRole("checkbox", { name: /Péage/ })).toBeChecked();
    expect(action("Tag")).toBeEnabled();

    await userEvent.click(within(bar()).getByRole("button", { name: "Tout sélectionner" }));
    expect(count()).toHaveTextContent("2 sur 2 sélectionnées");
    await userEvent.click(within(bar()).getByRole("button", { name: "Tout désélectionner" }));
    expect(count()).toHaveTextContent("0 sur 2 sélectionnées");

    await pick(/Courses/);
    await pick(/Courses/);
    expect(screen.getByRole("checkbox", { name: /Courses/ })).not.toBeChecked();
  });

  test("quitte la sélection avec « Terminé » et l'oublie", async () => {
    renderHistory(page([row, other]));
    await start();
    await pick(/Courses/);

    await userEvent.click(action("Terminé"));

    noBar();
    expect(
      screen.getByRole("button", { name: /^Modifier l'opération Courses/ }),
    ).toBeInTheDocument();
    await start();
    expect(screen.getByRole("checkbox", { name: /Courses/ })).not.toBeChecked();
  });

  test("oublie une opération qui disparaît de la liste", async () => {
    const view = renderHistory(page([row, other]));
    await start();
    await pick(/Courses/);

    view.refresh(page([other]));

    expect(count()).toHaveTextContent("0 sur 1 sélectionnées");
  });

  test("n'est pas proposée sur un compte archivé, sans opération ni parmi les masquées", async () => {
    const trigger = () => screen.queryByRole("button", { name: "Sélectionner des opérations" });
    mocks.searchHistory.mockResolvedValue(page([{ ...row, isHidden: true }]));
    renderHistory(page([row]), false).unmount();
    expect(trigger()).not.toBeInTheDocument();
    renderHistory(page([])).unmount();
    expect(trigger()).not.toBeInTheDocument();

    renderHistory();
    expect(trigger()).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Filtres" }));
    const dialog = await screen.findByRole("dialog", { name: "Filtrer l'historique" });
    await userEvent.selectOptions(within(dialog).getByLabelText("Statut"), "hidden");
    await userEvent.click(within(dialog).getByRole("button", { name: "Appliquer" }));

    await screen.findByRole("button", { name: /^Restaurer/ });
    expect(trigger()).not.toBeInTheDocument();
  });

  test("laisse cocher un virement dont le compte lié est hors d'atteinte", async () => {
    renderHistory(page([{ ...row, transfer: { accountName: null, canChange: false } }]));
    await start();

    await pick(/Courses/);

    expect(count()).toHaveTextContent("1 sur 1 sélectionnées");
  });
});

describe("actions en lot", () => {
  test("pose un tag sur les opérations cochées, puis quitte la sélection", async () => {
    mocks.bulkTransactions.mockResolvedValue(done("2 opérations modifiées."));
    await selectBoth();

    await userEvent.click(action("Tag"));
    const dialog = await screen.findByRole("dialog", { name: "Changer le tag" });
    expect(dialog).toHaveAccessibleDescription(/^Pour 2\sopérations\.$/);
    expect(within(dialog).getByLabelText("Tag")).toHaveValue("");
    await userEvent.selectOptions(within(dialog).getByLabelText("Tag"), "t1");
    await userEvent.click(within(dialog).getByRole("button", { name: "Appliquer" }));

    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    expect(sentFields(mocks.bulkTransactions)).toMatchObject({
      accountId: "a1",
      operation: "tag",
      tagId: "t1",
    });
    expect(sentAll(mocks.bulkTransactions, "transactionIds")).toEqual(["x1", "x2"]);
    noBar();
    expect(screen.getByText("2 opérations modifiées.")).toBeInTheDocument();
  });

  test("retire le tag quand « Aucun tag » reste choisi", async () => {
    mocks.bulkTransactions.mockResolvedValue(done("1 opération modifiée."));
    renderHistory(page([row, other]));
    await start();
    await pick(/Courses/);

    await userEvent.click(action("Tag"));
    const dialog = await screen.findByRole("dialog", { name: "Changer le tag" });
    expect(dialog).toHaveAccessibleDescription(/^Pour 1\sopération\.$/);
    await userEvent.click(within(dialog).getByRole("button", { name: "Appliquer" }));

    await waitFor(() => expect(mocks.bulkTransactions).toHaveBeenCalled());
    expect(sentFields(mocks.bulkTransactions)).toMatchObject({ operation: "tag", tagId: "" });
  });

  test("pose, puis retire, un libellé de substitution", async () => {
    mocks.bulkTransactions.mockResolvedValue(done("Fait."));
    await selectBoth();

    await userEvent.click(action("Libellé"));
    const dialog = await screen.findByRole("dialog", { name: "Changer le libellé" });
    expect(dialog).toHaveTextContent("Laissez le champ vide pour retirer le libellé");
    await userEvent.type(within(dialog).getByLabelText("Libellé de substitution"), "Sorties");
    await userEvent.click(within(dialog).getByRole("button", { name: "Appliquer" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    expect(sentFields(mocks.bulkTransactions)).toMatchObject({
      operation: "label",
      customLabel: "Sorties",
    });

    mocks.bulkTransactions.mockClear();
    await start();
    await pick(/Courses/);
    await userEvent.click(action("Libellé"));
    await userEvent.click(
      within(await screen.findByRole("dialog")).getByRole("button", { name: "Appliquer" }),
    );
    await waitFor(() => expect(mocks.bulkTransactions).toHaveBeenCalled());
    expect(sentFields(mocks.bulkTransactions)).toMatchObject({
      operation: "label",
      customLabel: "",
    });
  });

  test("garde la sélection et explique un refus ; « Annuler » referme sans rien envoyer", async () => {
    mocks.bulkTransactions.mockResolvedValue({ status: "error", message: "Tag indisponible." });
    await selectBoth();

    await userEvent.click(action("Tag"));
    const dialog = await screen.findByRole("dialog", { name: "Changer le tag" });
    await userEvent.click(within(dialog).getByRole("button", { name: "Appliquer" }));

    expect(await within(dialog).findByText("Tag indisponible.")).toBeInTheDocument();

    mocks.bulkTransactions.mockClear();
    await userEvent.click(within(dialog).getByRole("button", { name: "Annuler" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    expect(mocks.bulkTransactions).not.toHaveBeenCalled();
    expect(count()).toHaveTextContent("2 sur 2 sélectionnées");
  });

  test.each([
    [null, "hide"],
    [/Tout supprimer définitivement/, "delete"],
  ])("supprime les opérations cochées après confirmation (choix %s)", async (choice, mode) => {
    mocks.bulkTransactions.mockResolvedValue(done("2 opérations supprimées."));
    await selectBoth();

    await userEvent.click(action("Supprimer"));
    const dialog = await screen.findByRole("dialog", { name: "Supprimer les opérations" });
    expect(dialog).toHaveTextContent(/Supprimer 2\sopérations ?/);
    expect(mocks.bulkTransactions).not.toHaveBeenCalled();
    expect(within(dialog).getByRole("radio", { name: /^Masquer/ })).toBeChecked();
    if (choice) await userEvent.click(within(dialog).getByRole("radio", { name: choice }));
    await userEvent.click(within(dialog).getByRole("button", { name: "Confirmer" }));

    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    expect(sentFields(mocks.bulkTransactions)).toMatchObject({
      accountId: "a1",
      operation: "delete",
      mode,
    });
    expect(sentAll(mocks.bulkTransactions, "transactionIds")).toEqual(["x1", "x2"]);
    noBar();
  });
});
