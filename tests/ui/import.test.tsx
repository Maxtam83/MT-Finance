// @vitest-environment jsdom
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, onTestFinished, test, vi } from "vitest";
import { CheckboxField } from "@/components/molecules/checkbox-field";
import { FileDropzone } from "@/components/molecules/file-dropzone";
import { ImportCounts } from "@/components/molecules/import-counts";
import { IMPORT_PAGE_SIZE } from "@/components/molecules/paged-list";
import { StatementLine } from "@/components/molecules/statement-line";
import { ImportReport } from "@/components/organisms/import-report";
import { ImportWizard } from "@/components/organisms/import-wizard";
import type { ImportPreview, PreviewLine, PreviewManual } from "@/lib/import/preview";
import type { ImportAccount } from "@/lib/import/queries";

const mocks = vi.hoisted(() => ({ previewImport: vi.fn(), confirmImport: vi.fn() }));

vi.mock("@/actions/import", () => mocks);
// La lecture en base n'est pas nécessaire : seuls les types sont utilisés ici.
vi.mock("@/lib/import/queries", () => ({}));

// Relevés et opérations inventés : le dépôt est public.

const accounts: ImportAccount[] = [
  { id: "a1", name: "Courant", type: "CHECKING", currency: "EUR", isShared: false },
  { id: "a2", name: "Commun", type: "SAVINGS", currency: "EUR", isShared: true },
];

/** Export inventé, au format de La Banque Postale. */
const STATEMENT = [
  "Date;Libellé;Montant(EUROS)",
  '12/03/2026;"ACHAT CB EN COURS FRANCE";-4,41',
  "10/03/2026;ACHAT CB CAFE;-2,50",
  "09/03/2026;ACHAT CB CAFE;-2,50",
  "08/03/2026;SALAIRE;1000,00",
].join("\n");

const statementFile = (content = STATEMENT, name = "releve.csv") => new File([content], name);

const line = (index: number, change: Partial<PreviewLine> = {}): PreviewLine => ({
  index,
  date: "2026-03-10",
  purchaseDate: null,
  label: `LIGNE ${index}`,
  amount: -250,
  customLabel: null,
  tag: null,
  isTransfer: false,
  ...change,
});

const manual = (id: string, change: Partial<PreviewManual> = {}): PreviewManual => ({
  id,
  date: "2026-03-09",
  label: `Saisie ${id}`,
  tag: null,
  ...change,
});

const preview = (change: Partial<ImportPreview> = {}): ImportPreview => ({
  digest: "d1",
  accountName: "Courant",
  duplicates: 0,
  beforeStart: 0,
  additions: [line(0)],
  merges: [],
  conflicts: [],
  areRulesHidden: false,
  ...change,
});

/** Récapitulatif avec une fusion automatique et deux lignes à trancher sur la même saisie. */
const withConflicts = () =>
  preview({
    duplicates: 5,
    additions: [line(0)],
    merges: [
      { line: line(1), manual: manual("auto", { tag: { name: "Sorties", color: "#00aa00" } }) },
    ],
    conflicts: [
      {
        line: line(2, { purchaseDate: "2026-03-08" }),
        candidates: [manual("m1"), manual("m2")],
      },
      { line: line(3, { purchaseDate: "2026-03-10" }), candidates: [manual("m1")] },
    ],
  });

const ready = (value: ImportPreview) => ({ status: "ready", preview: value });
const report = (added = 1, merged = 0, duplicates = 0) => ({
  status: "done",
  report: { added, merged, duplicates },
});

/** Observe les retours en haut de page. jsdom ne met rien en page : seul l'appel est vérifiable. */
function watchScroll() {
  const scrollIntoView = vi.fn();
  HTMLElement.prototype.scrollIntoView = scrollIntoView;
  onTestFinished(() => {
    delete (HTMLElement.prototype as Partial<HTMLElement>).scrollIntoView;
  });
  return scrollIntoView;
}

/** Texte où les espaces insécables sont ramenées à des espaces. */
const plain = (element: Element) => element.textContent?.replace(/\s/g, " ") ?? "";

beforeEach(() => {
  for (const mock of Object.values(mocks)) mock.mockReset();
});

/** Choisit le compte puis le fichier, comme à la souris. */
async function load(user: ReturnType<typeof userEvent.setup>, file = statementFile()) {
  await user.selectOptions(screen.getByLabelText("Compte qui reçoit le relevé"), "a1");
  await user.upload(screen.getByLabelText(/Glissez votre relevé ici/), file);
}

/** Ouvre l'assistant jusqu'au récapitulatif donné. */
async function openRecap(value: ImportPreview, file?: File) {
  mocks.previewImport.mockResolvedValue(ready(value));
  const user = userEvent.setup();
  const view = render(<ImportWizard accounts={accounts} />);
  await load(user, file);
  await screen.findByRole("heading", { name: "Récapitulatif" });
  return { user, ...view };
}

describe("zone de dépôt", () => {
  const renderZone = (disabled = false) => {
    const onSelect = vi.fn();
    render(
      <FileDropzone
        id="f"
        accept=".csv"
        label="Déposer"
        hint="Aide"
        disabled={disabled}
        onSelect={onSelect}
      />,
    );
    const zone = screen.getByText("Déposer").closest("label")!;
    return { onSelect, zone };
  };

  test("accepte un fichier glissé puis lâché, en signalant le survol", () => {
    const { onSelect, zone } = renderZone();
    const file = statementFile();

    expect(fireEvent.dragOver(zone)).toBe(false);
    expect(zone).toHaveAttribute("data-over");
    fireEvent.dragLeave(zone);
    expect(zone).not.toHaveAttribute("data-over");
    // Sans ce refus, le navigateur ouvrirait le fichier à la place de l'application.
    expect(fireEvent.drop(zone, { dataTransfer: { files: [file] } })).toBe(false);

    expect(onSelect).toHaveBeenCalledWith([file]);
  });

  test("retient le fichier lâché sans le lire quand elle est désactivée", () => {
    const { onSelect, zone } = renderZone(true);

    expect(fireEvent.dragOver(zone)).toBe(false);
    expect(zone).not.toHaveAttribute("data-over");
    expect(fireEvent.drop(zone, { dataTransfer: { files: [statementFile()] } })).toBe(false);

    expect(onSelect).not.toHaveBeenCalled();
  });

  test("ignore une sélection vide", () => {
    const { onSelect } = renderZone();

    fireEvent.change(screen.getByLabelText(/Déposer/), { target: { files: [] } });
    fireEvent.change(screen.getByLabelText(/Déposer/), { target: { files: null } });

    expect(onSelect).not.toHaveBeenCalled();
  });
});

describe("éléments du récapitulatif", () => {
  test("mettent en avant un nombre qui demande une décision, sauf s'il est nul", () => {
    render(
      <ImportCounts
        counts={[
          { label: "À trancher", value: 2, isHighlighted: true },
          { label: "Rien", value: 0, isHighlighted: true },
        ]}
      />,
    );

    expect(screen.getByText("À trancher").parentElement).toHaveClass("border-brand");
    expect(screen.getByText("Rien").parentElement).not.toHaveClass("border-brand");
  });

  test("affichent une ligne avec ou sans date, montant, tag et virement", () => {
    const { container, rerender } = render(
      <StatementLine title="Sans rien" date={null} amount={null} />,
    );
    expect(plain(container)).toBe("Sans rien");

    rerender(<StatementLine title="Entrée" date="2026-03-10" amount={1250} />);
    expect(plain(container)).toContain("+12,50 €");
    expect(screen.getByText(/12,50/)).toHaveClass("text-success");
    expect(container).toHaveTextContent("10 mars 2026");

    rerender(
      <StatementLine
        title="Virement"
        date="2026-03-10"
        amount={1250}
        tag={{ name: "Épargne", color: "#000000" }}
        isTransfer
      />,
    );
    expect(screen.getByText("Virement interne")).toBeInTheDocument();
    expect(screen.getByText("Épargne")).toBeInTheDocument();
    expect(screen.getByText(/12,50/)).not.toHaveClass("text-success");
  });

  test("relient l'aide d'une case à cocher à celle-ci", () => {
    const { rerender } = render(<CheckboxField id="c" label="Case" hint="Précision" />);
    expect(screen.getByRole("checkbox", { name: "Case" })).toHaveAccessibleDescription("Précision");

    rerender(<CheckboxField id="c" label="Case" />);
    expect(screen.getByRole("checkbox", { name: "Case" })).not.toHaveAttribute("aria-describedby");
  });

  test.each([
    [0, 0, 0, ["0 nouvelle transaction ajoutée", "0 saisie manuelle confirmée et fusionnée"]],
    [2, 3, 4, ["2 nouvelles transactions ajoutées", "3 saisies manuelles confirmées et fusionnées"]],
  ])("accordent le bilan (%i, %i, %i)", (added, merged, duplicates, expected) => {
    render(
      <ImportReport
        report={{ added, merged, duplicates }}
        account={{ id: "a1", name: "Courant" }}
        onRestart={() => {}}
      />,
    );

    const items = within(screen.getByRole("list", { name: "Bilan" })).getAllByRole("listitem");
    expect(items.slice(0, 2).map(plain)).toEqual(expected);
    expect(plain(items[2]!)).toContain(duplicates > 1 ? "doublons de relevé ignorés" : "doublon");
  });
});

describe("choix du compte et du fichier", () => {
  test("n'accepte un fichier qu'une fois le compte choisi", async () => {
    const user = userEvent.setup();
    render(<ImportWizard accounts={accounts} />);

    expect(screen.getByLabelText(/Glissez votre relevé ici/)).toBeDisabled();
    expect(screen.getByRole("option", { name: "Commun · Épargne · joint" })).toBeInTheDocument();
    expect(screen.getByText(/n'est pas envoyé/)).toBeInTheDocument();

    await user.selectOptions(screen.getByLabelText("Compte qui reçoit le relevé"), "a1");

    expect(screen.getByLabelText(/Glissez votre relevé ici/)).toBeEnabled();
  });

  test("lit le fichier sur place et n'envoie que ses opérations", async () => {
    await openRecap(preview());

    expect(mocks.previewImport).toHaveBeenCalledWith({
      accountId: "a1",
      source: "LBP_CSV",
      lines: expect.arrayContaining([
        expect.objectContaining({ label: "SALAIRE", amount: 100_000 }),
      ]),
    });
    expect(mocks.previewImport.mock.calls[0]![0].lines).toHaveLength(3);
    expect(JSON.stringify(mocks.previewImport.mock.calls[0])).not.toContain("EN COURS");
  });

  test.each([
    [statementFile("a;b", "x.csv"), "Format non reconnu."],
    [statementFile(STATEMENT, "x.xlsx"), "Les classeurs Excel ne sont pas pris en charge"],
  ])("explique pourquoi un fichier est refusé (%#)", async (file, message) => {
    // L'attribut `accept` n'empêche pas de lâcher un autre fichier.
    const user = userEvent.setup({ applyAccept: false });
    render(<ImportWizard accounts={accounts} />);

    await load(user, file);

    expect(await screen.findByRole("alert")).toHaveTextContent(message);
    expect(mocks.previewImport).not.toHaveBeenCalled();
  });

  test("refuse plusieurs fichiers à la fois, puis oublie l'erreur au changement de compte", async () => {
    const user = userEvent.setup();
    render(<ImportWizard accounts={accounts} />);
    await user.selectOptions(screen.getByLabelText("Compte qui reçoit le relevé"), "a1");
    const zone = screen.getByText("Glissez votre relevé ici").closest("label")!;

    fireEvent.drop(zone, { dataTransfer: { files: [statementFile(), statementFile()] } });

    expect(await screen.findByRole("alert")).toHaveTextContent("un seul fichier à la fois");
    await user.selectOptions(screen.getByLabelText("Compte qui reçoit le relevé"), "a2");
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });

  test("ne fait rien d'un dépôt vide", async () => {
    const user = userEvent.setup();
    render(<ImportWizard accounts={accounts} />);
    await user.selectOptions(screen.getByLabelText("Compte qui reçoit le relevé"), "a1");

    fireEvent.drop(screen.getByText("Glissez votre relevé ici").closest("label")!, {
      dataTransfer: { files: [] },
    });

    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    expect(mocks.previewImport).not.toHaveBeenCalled();
  });

  test.each([
    [() => mocks.previewImport.mockResolvedValue({ status: "error", message: "Refus du serveur." }), "Refus du serveur."],
    [() => mocks.previewImport.mockRejectedValue(new Error("détail interne")), "La lecture du relevé a échoué. Réessayez."],
  ])("affiche un échec de l'analyse sans détail technique (%#)", async (arrange, message) => {
    arrange();
    const user = userEvent.setup();
    render(<ImportWizard accounts={accounts} />);

    await load(user);

    expect(await screen.findByRole("alert")).toHaveTextContent(message);
    expect(screen.getByLabelText("Compte qui reçoit le relevé")).toBeEnabled();
  });

  test("signale la lecture en cours et bloque un second envoi", async () => {
    mocks.previewImport.mockReturnValue(new Promise(() => {}));
    const user = userEvent.setup();
    render(<ImportWizard accounts={accounts} />);

    await load(user);

    expect(await screen.findByText("Lecture du relevé…")).toBeInTheDocument();
    expect(screen.getByLabelText("Compte qui reçoit le relevé")).toBeDisabled();
  });
});

describe("récapitulatif", () => {
  test("nomme le compte et le fichier avant tout enregistrement", async () => {
    const { container } = await openRecap(preview({ duplicates: 5 }));

    expect(screen.getByText("Rien n'est encore enregistré.")).toBeInTheDocument();
    expect(screen.getByText("Compte qui recevra ces opérations")).toBeInTheDocument();
    expect(plain(container)).toContain(
      "releve.csv · La Banque Postale (CSV) · du 8 mars 2026 au 10 mars 2026 · 3 opérations",
    );
    const skipped = screen.getByRole("list", { name: "Lignes écartées" });
    expect(skipped).toHaveTextContent("ACHAT CB EN COURS FRANCE");
    expect(skipped).toHaveTextContent("elle reviendra avec son libellé définitif");
    expect(screen.getByText("Déjà importées").parentElement).toHaveTextContent("5");
    expect(mocks.confirmImport).not.toHaveBeenCalled();
    // Le titre de l'écran reçoit le focus pour la suite au clavier.
    expect(document.activeElement).toContainElement(screen.getByRole("heading", { level: 2 }));
  });

  test("détaille les nouvelles opérations, leur effet des règles et les mises en garde", async () => {
    mocks.previewImport.mockResolvedValue(
      ready(
        preview({
          beforeStart: 2,
          areRulesHidden: true,
          additions: [line(0, { customLabel: "Mon café", isTransfer: true })],
        }),
      ),
    );
    const user = userEvent.setup();
    render(<ImportWizard accounts={accounts} />);
    await user.selectOptions(screen.getByLabelText("Compte qui reçoit le relevé"), "a2");
    // Des frais que le solde ne confirme pas.
    const revolut = [
      "Type,Product,Started Date,Completed Date,Description,Amount,Fee,Currency,State,Balance",
      "Card,Current,2026-03-10 09:00:00,2026-03-10 09:00:00,A,-1.00,0.00,EUR,COMPLETED,10.00",
      "Card,Current,2026-03-11 09:00:00,2026-03-11 09:00:00,B,-1.00,0.50,EUR,COMPLETED,9.00",
    ].join("\n");
    await user.upload(screen.getByLabelText(/Glissez votre relevé ici/), statementFile(revolut));

    const additions = await screen.findByRole("list", { name: "Nouvelles opérations" });
    expect(additions).toHaveTextContent("Mon café");
    expect(additions).toHaveTextContent("Ligne du relevé : LIGNE 0");
    expect(additions).toHaveTextContent("Virement interne");
    expect(screen.getByRole("alert")).toHaveTextContent("ne confirme pas le calcul des frais");
    expect(screen.getByText(/avant la date de départ du compte/)).toBeInTheDocument();
    expect(screen.getByText(/les règles de la personne référente/)).toBeInTheDocument();
    expect(screen.getByText("Épargne · compte joint")).toBeInTheDocument();
    expect(screen.queryByRole("list", { name: "Lignes écartées" })).not.toBeInTheDocument();
  });

  test("affiche un long relevé par tranches", async () => {
    const additions = Array.from({ length: IMPORT_PAGE_SIZE + 3 }, (_, index) => line(index));
    const { user } = await openRecap(preview({ additions }));
    const list = screen.getByRole("list", { name: "Nouvelles opérations" });

    expect(within(list).getAllByRole("listitem")).toHaveLength(IMPORT_PAGE_SIZE);
    await user.click(screen.getByRole("button", { name: "Afficher plus (3)" }));

    expect(within(list).getAllByRole("listitem")).toHaveLength(IMPORT_PAGE_SIZE + 3);
    expect(screen.queryByRole("button", { name: /Afficher plus/ })).not.toBeInTheDocument();
  });

  test("permet de ne pas fusionner, et d'y revenir", async () => {
    const merge = { line: line(1), manual: manual("auto") };
    const { user } = await openRecap(preview({ additions: [], merges: [merge] }));
    const count = (label: string) => screen.getByText(label).parentElement;
    const apart = screen.getByRole("checkbox", { name: /Ne pas fusionner/ });
    expect(screen.getByRole("list", { name: "Fusions automatiques" })).toHaveTextContent(
      "Saisie auto",
    );
    expect(count("À fusionner")).toHaveTextContent("1");

    await user.click(apart);
    expect(count("À fusionner")).toHaveTextContent("0");
    expect(count("À ajouter")).toHaveTextContent("1");
    await user.click(apart);
    expect(count("À fusionner")).toHaveTextContent("1");
    await user.click(apart);

    mocks.confirmImport.mockResolvedValue(report());
    await user.click(screen.getByRole("button", { name: "Valider l'import" }));

    await screen.findByRole("heading", { name: "Import terminé" });
    expect(mocks.confirmImport).toHaveBeenCalledWith(
      expect.objectContaining({
        accountId: "a1",
        source: "LBP_CSV",
        digest: "d1",
        decisions: [{ index: 1, action: "create" }],
      }),
    );
  });

  test("n'offre rien à valider quand tout est déjà importé", async () => {
    const { user } = await openRecap(preview({ additions: [], duplicates: 3 }));

    expect(screen.getByText(/Toutes les opérations de ce relevé sont déjà/)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Valider l'import" })).not.toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Choisir un autre fichier" }));

    expect(screen.getByLabelText("Compte qui reçoit le relevé")).toHaveValue("a1");
  });

  test("s'abandonne sans rien enregistrer", async () => {
    const { user } = await openRecap(preview());

    await user.click(screen.getByRole("button", { name: "Annuler" }));

    expect(screen.getByRole("region", { name: "Source de l'import" })).toBeInTheDocument();
    expect(mocks.confirmImport).not.toHaveBeenCalled();
  });
});

describe("résolution des conflits", () => {
  const open = async () => {
    const view = await openRecap(withConflicts());
    await view.user.click(screen.getByRole("button", { name: /^Résoudre 2\sconflits$/ }));
    return view;
  };
  const choices = (position: number) =>
    within(screen.getByRole("region", { name: `Choix ${position}` }));
  const fuse = (position: number) =>
    choices(position).getAllByRole("button", { name: "Fusionner avec cette saisie" });
  const createButton = (position: number) =>
    choices(position).getByRole("button", { name: "Créer comme nouvelle transaction distincte" });
  const validate = () => screen.getByRole("button", { name: "Valider l'import" });

  test("remplace le récapitulatif par un écran dédié, banque à gauche et choix à droite", async () => {
    const scrollIntoView = watchScroll();
    await open();

    // L'écran des conflits s'ouvre par son début, et non à la hauteur du bouton touché.
    expect(scrollIntoView).toHaveBeenLastCalledWith({ block: "start" });

    expect(screen.queryByRole("heading", { name: "Récapitulatif" })).not.toBeInTheDocument();
    const bank = screen.getByRole("region", { name: "Ligne bancaire 1" });
    expect(bank).toHaveTextContent("LIGNE 2");
    expect(bank).toHaveTextContent("Achat du 8 mars 2026");
    // Une date d'achat identique à la date bancaire n'apprend rien.
    expect(screen.getByRole("region", { name: "Ligne bancaire 2" })).not.toHaveTextContent("Achat du");
    expect(choices(1).getByText("Saisie m2")).toBeInTheDocument();
    expect(fuse(1)).toHaveLength(2);
    expect(screen.getByRole("status")).toHaveTextContent("Tranchés : 0 sur 2");
    expect(validate()).toBeDisabled();
  });

  test("réserve une saisie choisie, et n'active la validation qu'une fois tout tranché", async () => {
    const { user } = await open();

    await user.click(fuse(1)[0]!);

    expect(
      choices(1).getByRole("button", { name: "Fusionner avec cette saisie", pressed: true }),
    ).toBe(fuse(1)[0]);
    expect(fuse(2)[0]).toBeDisabled();
    expect(choices(2).getByText("Déjà choisie pour une autre ligne.")).toBeInTheDocument();
    expect(validate()).toBeDisabled();

    await user.click(createButton(2));
    expect(createButton(2)).toHaveAttribute("aria-pressed", "true");
    expect(validate()).toBeEnabled();

    mocks.confirmImport.mockResolvedValue(report(2, 2, 5));
    await user.click(validate());

    await screen.findByRole("heading", { name: "Import terminé" });
    expect(mocks.confirmImport.mock.calls[0]![0].decisions).toEqual([
      { index: 2, action: "merge", manualId: "m1" },
      { index: 3, action: "create" },
    ]);
    expect(screen.getByRole("link", { name: "Voir les opérations" })).toHaveAttribute(
      "href",
      "/comptes/a1",
    );
    await user.click(screen.getByRole("button", { name: "Importer un autre relevé" }));
    expect(screen.getByRole("region", { name: "Source de l'import" })).toBeInTheDocument();
  });

  test("garde les choix en revenant au récapitulatif, y compris par le « retour »", async () => {
    const { user } = await open();
    await user.click(createButton(1));

    await user.click(screen.getByRole("button", { name: "Retour au récapitulatif" }));
    expect(await screen.findByRole("heading", { name: "Récapitulatif" })).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: /^Résoudre 2\sconflits$/ }));
    expect(createButton(1)).toHaveAttribute("aria-pressed", "true");

    window.history.back();

    expect(await screen.findByRole("heading", { name: "Récapitulatif" })).toBeInTheDocument();
  });
});

describe("validation refusée", () => {
  test("revient au nouveau récapitulatif quand la situation a changé", async () => {
    const { user } = await openRecap(preview());
    mocks.confirmImport.mockResolvedValue({
      status: "stale",
      message: "La situation a changé.",
      preview: preview({ digest: "d2", duplicates: 9 }),
    });

    await user.click(screen.getByRole("button", { name: "Valider l'import" }));

    expect(await screen.findByRole("alert")).toHaveTextContent("La situation a changé.");
    expect(screen.getByText("Déjà importées").parentElement).toHaveTextContent("9");
    mocks.confirmImport.mockResolvedValue(report());
    await user.click(screen.getByRole("button", { name: "Valider l'import" }));
    await screen.findByRole("heading", { name: "Import terminé" });
    expect(mocks.confirmImport.mock.calls[1]![0].digest).toBe("d2");
  });

  test.each([
    [() => mocks.confirmImport.mockResolvedValue({ status: "error", message: "Compte indisponible." }), "Compte indisponible."],
    [() => mocks.confirmImport.mockRejectedValue(new Error("réseau")), "les lignes déjà enregistrées ne seront pas doublées"],
  ])("reste sur le récapitulatif et explique l'échec (%#)", async (arrange, message) => {
    const { user } = await openRecap(preview());
    arrange();
    const scrollIntoView = watchScroll();

    await user.click(screen.getByRole("button", { name: "Valider l'import" }));

    expect(await screen.findByRole("alert")).toHaveTextContent(message);
    // L'écran ne change pas : sans ce retour en haut, le message resterait hors de vue.
    expect(scrollIntoView).toHaveBeenCalledWith({ block: "start" });
    expect(screen.getByRole("heading", { name: "Récapitulatif" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Valider l'import" })).toBeEnabled();
  });

  test("empêche un double envoi pendant l'enregistrement", async () => {
    const { user } = await openRecap(withConflicts());
    await user.click(screen.getByRole("button", { name: /^Résoudre 2\sconflits$/ }));
    for (const button of screen.getAllByRole("button", { name: /Créer comme nouvelle/ })) {
      await user.click(button);
    }
    mocks.confirmImport.mockReturnValue(new Promise(() => {}));

    await user.click(screen.getByRole("button", { name: "Valider l'import" }));

    await waitFor(() =>
      expect(screen.getByRole("button", { name: "Enregistrement…" })).toBeDisabled(),
    );
  });

  test("désactive aussi la validation depuis le récapitulatif", async () => {
    const { user } = await openRecap(preview());
    mocks.confirmImport.mockReturnValue(new Promise(() => {}));

    await user.click(screen.getByRole("button", { name: "Valider l'import" }));

    await waitFor(() =>
      expect(screen.getByRole("button", { name: "Enregistrement…" })).toBeDisabled(),
    );
    expect(screen.getByRole("button", { name: "Annuler" })).toBeDisabled();
  });
});
