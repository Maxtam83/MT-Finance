// @vitest-environment jsdom
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { archiveConfirmation } from "@/components/molecules/account-confirmations";
import { AccountIdField } from "@/components/molecules/account-id-field";
import { AccountSharingInfo } from "@/components/molecules/account-sharing-info";
import { ConfirmAction } from "@/components/molecules/confirm-action";
import { SelectField } from "@/components/molecules/select-field";
import { getShortAccountTypeLabel } from "@/lib/accounts/labels";
import { AccountRow } from "@/components/organisms/account-row";
import { AccountsSection } from "@/components/organisms/accounts-section";
import type { AccountSummary } from "@/lib/joint-accounts/queries";
import { FEEDBACK_DURATION_MS, FeedbackProvider } from "@/providers/feedback-provider";

const mocks = vi.hoisted(() => ({
  createAccount: vi.fn(),
  updateAccount: vi.fn(),
  archiveAccount: vi.fn(),
  restoreAccount: vi.fn(),
  deleteAccount: vi.fn(),
  requestJointAccount: vi.fn(),
  cancelJointAccountRequest: vi.fn(),
  leaveSharedAccount: vi.fn(),
  stopAccountSharing: vi.fn(),
}));

vi.mock("@/actions/accounts", () => mocks);
vi.mock("@/actions/joint-accounts", () => mocks);
// La lecture en base n'est pas nécessaire : seuls les types sont utilisés ici.
vi.mock("@/lib/joint-accounts/queries", () => ({}));

const TODAY = "2026-11-29";

const account: AccountSummary = {
  id: "c1",
  name: "Revolut Pro",
  type: "PRO",
  scope: "PRO",
  isActive: true,
  initialBalance: -4590,
  initialBalanceDate: new Date("2026-01-15T00:00:00Z"),
  balance: 128_050,
  isOwner: true,
  joint: null,
  pendingRequest: null,
};

/** Attend la fermeture de la fenêtre ou de l'écran. */
const closed = () => waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());

/** Champs reçus par une action simulée. */
const sentFields = (action: ReturnType<typeof vi.fn>) =>
  Object.fromEntries((action.mock.calls[0]?.[1] as FormData).entries());

/** Réussite renvoyée par le serveur. */
const done = (message: string) => ({ status: "success", message });

/** Affiche un composant sous le fournisseur de confirmations. */
const renderWithFeedback = (node: React.ReactNode) =>
  render(<FeedbackProvider>{node}</FeedbackProvider>);

beforeEach(() => {
  for (const mock of Object.values(mocks)) mock.mockReset();
});

const joint = { sharedWith: "b@x.fr", tagOwner: "Vous" };
const pendingRequest = {
  id: "r1",
  inviteeEmail: "b@x.fr",
  expiresAt: new Date("2026-12-04T12:00:00Z"),
};

/** Texte où les espaces insécables sont ramenées à des espaces. */
const plain = (element: Element) => element.textContent?.replace(/\s/g, " ");

/** Affiche la ligne d'un compte sous le fournisseur de confirmations. */
const renderRow = (change: Partial<AccountSummary> = {}) =>
  renderWithFeedback(
    <ul>
      <AccountRow account={{ ...account, ...change }} today={TODAY} />
    </ul>,
  );

/** Ouvre le menu « … » du compte affiché. */
async function openMenu(user: ReturnType<typeof userEvent.setup>) {
  await user.click(screen.getByRole("button", { name: "Actions du compte Revolut Pro" }));
  return screen.findByRole("menu");
}

/** Choisit une action dans le menu. */
async function choose(user: ReturnType<typeof userEvent.setup>, name: RegExp) {
  await openMenu(user);
  await user.click(screen.getByRole("menuitem", { name }));
}

/** Noms des actions proposées pour un compte dans l'état donné. */
async function menuOf(change: Partial<AccountSummary>) {
  renderRow(change);
  await openMenu(userEvent.setup());
  return screen.getAllByRole("menuitem").map((item) => item.textContent);
}

describe("ligne d'un compte", () => {
  test("montre le nom, le type, le partage et le solde, et ouvre les opérations", () => {
    renderRow();

    const link = screen.getByRole("link");
    expect(link).toHaveAttribute("href", "/comptes/c1");
    expect(link).toHaveTextContent("Revolut Pro");
    // Le nom court sert sur mobile, le nom complet sur ordinateur.
    expect(screen.getByText("Pro")).toHaveClass("md:hidden");
    expect(screen.getByText("Compte professionnel")).toHaveClass("hidden", "md:inline");
    expect(screen.getByText("Solde actuel :").parentElement).toHaveClass(
      "row-span-2",
      "md:row-span-1",
    );
    expect(link).toHaveTextContent("Personnel");
    expect(plain(link)).toContain("Solde actuel : 1 280,50 €");
    expect(screen.queryByText("c1")).not.toBeInTheDocument();
    expect(screen.queryByRole("menu")).not.toBeInTheDocument();
  });

  test("signale un compte joint et un solde négatif", () => {
    renderRow({ joint, balance: -100 });

    expect(screen.getByText("Joint")).toBeInTheDocument();
    expect(screen.queryByText("Personnel")).not.toBeInTheDocument();
    expect(screen.getByText("Solde actuel :").parentElement).toHaveClass("text-destructive");
  });

  test("signale une demande de partage en attente", () => {
    renderRow({ pendingRequest });

    expect(screen.getByText("Demande en attente")).toBeInTheDocument();
  });

  test.each<[string, Partial<AccountSummary>, string[]]>([
    [
      "propriétaire d'un compte personnel",
      {},
      [
        "Modifier les informations",
        "Copier l'identifiant",
        "Transformer en compte joint",
        "Archiver",
        "Supprimer",
      ],
    ],
    [
      "propriétaire d'un compte joint",
      { joint },
      [
        "Modifier les informations",
        "Copier l'identifiant",
        "Arrêter le partage",
        "Archiver",
        "SupprimerArrêtez d'abord le partage",
      ],
    ],
    [
      "membre d'un compte joint",
      { joint, isOwner: false },
      ["Copier l'identifiant", "Quitter le compte joint"],
    ],
    [
      "demande en attente",
      { pendingRequest },
      [
        "Modifier les informations",
        "Copier l'identifiant",
        "Annuler la demande de partage",
        "Archiver",
        "Supprimer",
      ],
    ],
    [
      "compte archivé",
      { isActive: false },
      ["Modifier les informations", "Copier l'identifiant", "Réactiver", "Supprimer"],
    ],
  ])("ne propose que les actions possibles : %s", async (_case, change, expected) => {
    expect(await menuOf(change)).toEqual(expected);
  });

  test("bloque la suppression d'un compte partagé", async () => {
    await menuOf({ joint });

    expect(screen.getByRole("menuitem", { name: /^Supprimer/ })).toHaveAttribute(
      "aria-disabled",
      "true",
    );
  });

  test("copie l'identifiant depuis le menu et le confirme", async () => {
    const user = userEvent.setup();
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "clipboard", { value: { writeText }, configurable: true });
    renderRow();

    await choose(user, /Copier l'identifiant/);

    expect(writeText).toHaveBeenCalledWith("c1");
    expect(await screen.findByText("Identifiant du compte copié.")).toBeInTheDocument();
  });

  test("affiche l'identifiant quand le navigateur refuse la copie", async () => {
    const user = userEvent.setup();
    const writeText = vi.fn().mockRejectedValue(new Error("refusé"));
    Object.defineProperty(navigator, "clipboard", { value: { writeText }, configurable: true });
    renderRow();

    await choose(user, /Copier l'identifiant/);

    const dialog = await screen.findByRole("dialog", { name: "Identifiant du compte" });
    expect(dialog).toHaveTextContent("c1");
  });

  test("ouvre la demande de partage, qu'on peut abandonner", async () => {
    const user = userEvent.setup();
    renderRow();

    await choose(user, /Transformer en compte joint/);

    const dialog = await screen.findByRole("dialog", { name: "Transformer en compte joint" });
    expect(dialog).toHaveAccessibleDescription(/Partagez «\sRevolut Pro\s»/);
    await user.click(screen.getByRole("button", { name: "Annuler" }));
    await closed();
    expect(mocks.requestJointAccount).not.toHaveBeenCalled();
  });

  test.each([
    [
      true,
      /Arrêter le partage/,
      "Confirmer l'arrêt du partage",
      /b@x.fr perdra l'accès/,
      "stopAccountSharing" as const,
    ],
    [
      false,
      /Quitter le compte joint/,
      "Confirmer mon départ",
      /Vous perdrez l'accès/,
      "leaveSharedAccount" as const,
    ],
  ])(
    "annonce les conséquences avant de mettre fin au partage (propriétaire : %s)",
    async (isOwner, item, confirm, warning, action) => {
      mocks[action].mockResolvedValue(done("Fait."));
      const user = userEvent.setup();
      renderRow({ joint, isOwner });

      await choose(user, item);

      expect(await screen.findByRole("dialog")).toHaveAccessibleDescription(
        /Compte «\sRevolut Pro\s» partagé avec b@x\.fr/,
      );
      expect(screen.getByText(warning)).toBeInTheDocument();
      expect(mocks[action]).not.toHaveBeenCalled();
      await user.click(screen.getByRole("button", { name: confirm }));
      await waitFor(() => expect(sentFields(mocks[action])).toEqual({ accountId: "c1" }));
      await closed();
    },
  );

  test("rappelle la demande avant de l'annuler", async () => {
    mocks.cancelJointAccountRequest.mockResolvedValue(done("Demande annulée."));
    const user = userEvent.setup();
    renderRow({ pendingRequest });

    await choose(user, /Annuler la demande de partage/);

    expect(await screen.findByRole("dialog")).toHaveAccessibleDescription(
      /Demande envoyée à b@x\.fr, valable jusqu'au 4 décembre 2026/,
    );
    expect(screen.getByRole("button", { name: "Garder la demande" })).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Confirmer l'annulation" }));
    await waitFor(() =>
      expect(sentFields(mocks.cancelJointAccountRequest)).toEqual({ requestId: "r1" }),
    );
  });

  test.each([
    [/Arrêter le partage/, { joint }],
    [/Annuler la demande/, { pendingRequest }],
  ])(
    "reste affiché sans erreur si le partage change pendant que l'écran est ouvert",
    async (item, change) => {
      const user = userEvent.setup();
      const view = renderRow(change);
      await choose(user, item);
      await screen.findByRole("dialog");

      view.rerender(
        <FeedbackProvider>
          <ul>
            <AccountRow account={account} today={TODAY} />
          </ul>
        </FeedbackProvider>,
      );

      expect(screen.getByRole("dialog", { name: "Modifier le compte" })).toBeInTheDocument();
    },
  );
});

describe("nom court d'un type de compte", () => {
  test.each([
    ["CHECKING", "Courant"],
    ["PRO", "Pro"],
    ["CRYPTO", "Crypto"],
    ["SAVINGS", "Épargne"],
    ["PEA", "PEA"],
    ["AUTRE", "AUTRE"],
  ])("abrège %s en « %s »", (type, expected) => {
    expect(getShortAccountTypeLabel(type)).toBe(expected);
  });
});

describe("partage décrit sur la page du compte", () => {
  test.each([
    [true, "propriétaire"],
    [false, "membre"],
  ])("nomme l'autre personne, le rôle et le référent (%s)", (isOwner, role) => {
    const { container } = render(<AccountSharingInfo account={{ ...account, isOwner, joint }} />);

    expect(container).toHaveTextContent(
      `Compte joint avec b@x.fr. Vous en êtes ${role}. Référent des tags : Vous.`,
    );
  });

  test("rappelle la demande en attente, et rien sans partage", () => {
    const { container, rerender } = render(
      <AccountSharingInfo account={{ ...account, pendingRequest }} />,
    );
    expect(container).toHaveTextContent(/envoyée à b@x\.fr.*4 décembre 2026/);

    rerender(<AccountSharingInfo account={account} />);

    expect(container).toBeEmptyDOMElement();
  });
});

describe("copie de l'identifiant", () => {
  /** Remplace le presse-papiers et clique sur le bouton de copie. */
  const copy = async (writeText: () => Promise<void>) => {
    const user = userEvent.setup();
    Object.defineProperty(navigator, "clipboard", { value: { writeText }, configurable: true });
    render(<AccountIdField accountId="cm123" accountName="Livret" />);
    await user.click(screen.getByRole("button", { name: "Copier l'identifiant de Livret" }));
  };

  test("copie l'identifiant et le confirme", async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);

    await copy(writeText);

    expect(writeText).toHaveBeenCalledWith("cm123");
    expect(screen.getByText("Copié")).toBeInTheDocument();
  });

  test("explique un refus du navigateur", async () => {
    await copy(vi.fn().mockRejectedValue(new Error("refusé")));

    expect(screen.getByText(/Copie impossible/)).toBeInTheDocument();
  });
});

describe("création d'un compte", () => {
  /** Ouvre le formulaire, saisit un nom et un solde, puis valide. */
  const create = async () => {
    const user = userEvent.setup();
    renderWithFeedback(<AccountsSection accounts={[]} today={TODAY} />);
    await user.click(screen.getByRole("button", { name: "Nouveau compte" }));
    await user.type(screen.getByLabelText("Nom du compte"), "Boursobank");
    await user.selectOptions(screen.getByLabelText("Type de compte"), "SAVINGS");
    await user.click(screen.getByRole("radio", { name: "Professionnel" }));
    await user.type(screen.getByLabelText("Solde initial en euros"), "-12,50");
    await user.click(screen.getByRole("button", { name: "Créer le compte" }));
    return user;
  };

  test("transmet les champs, referme le formulaire et confirme", async () => {
    mocks.createAccount.mockResolvedValue(done("Compte créé."));

    await create();

    expect(await screen.findByText("Compte créé.")).toBeInTheDocument();
    await closed();
    expect(sentFields(mocks.createAccount)).toEqual({
      name: "Boursobank",
      type: "SAVINGS",
      scope: "PRO",
      initialBalance: "-12,50",
      initialBalanceDate: TODAY,
    });
  });

  test("garde la saisie en cas de refus, et permet de renoncer", async () => {
    mocks.createAccount.mockResolvedValue({ status: "error", message: "Refusé." });

    const user = await create();

    expect(await screen.findByText("Refusé.")).toBeInTheDocument();
    expect(screen.getByLabelText("Nom du compte")).toHaveValue("Boursobank");
    await user.click(screen.getByRole("button", { name: "Annuler" }));
    await closed();
  });

  test("propose aujourd'hui comme date de départ, sans date future", async () => {
    const user = userEvent.setup();
    render(<AccountsSection accounts={[]} today={TODAY} />);
    await user.click(screen.getByRole("button", { name: "Nouveau compte" }));

    const date = screen.getByLabelText("Date de départ");
    expect(date).toHaveValue(TODAY);
    expect(date).toHaveAttribute("max", TODAY);
    // Clavier numérique ; le bouton remplace le signe moins qu'il n'a pas sur iPhone.
    expect(screen.getByLabelText("Solde initial en euros")).toHaveAttribute("inputmode", "decimal");
    expect(screen.getByRole("button", { name: "Montant négatif" })).toBeInTheDocument();
  });
});

describe("gestion d'un compte", () => {
  test("préremplit la modification et la referme après un succès", async () => {
    mocks.updateAccount.mockResolvedValue(done("Compte mis à jour."));
    const user = userEvent.setup();
    renderRow();

    await choose(user, /Modifier les informations/);
    expect(await screen.findByLabelText("Nom du compte")).toHaveValue("Revolut Pro");
    expect(screen.getByLabelText("Type de compte")).toHaveValue("PRO");
    expect(screen.getByLabelText("Solde initial en euros")).toHaveValue("-45,90");
    expect(screen.getByLabelText("Date de départ")).toHaveValue("2026-01-15");
    await user.click(screen.getByRole("button", { name: "Enregistrer" }));

    expect(await screen.findByText("Compte mis à jour.")).toBeInTheDocument();
    expect(sentFields(mocks.updateAccount)).toMatchObject({ accountId: "c1", scope: "PRO" });
    await closed();
  });

  test.each([
    [false, /demande de partage en attente serait annulée/],
    [true, /L'autre personne le verra aussi comme archivé/],
  ])("explique l'archivage avant de l'appliquer (partagé : %s)", async (isShared, warning) => {
    mocks.archiveAccount.mockResolvedValue(done("Compte archivé."));
    const user = userEvent.setup();
    renderRow({ joint: isShared ? joint : null });

    await choose(user, /^Archiver/);
    expect(await screen.findByRole("dialog")).toHaveAccessibleDescription(/^«\sRevolut Pro\s»$/);
    expect(screen.getByText(warning)).toBeInTheDocument();
    expect(mocks.archiveAccount).not.toHaveBeenCalled();
    await user.click(screen.getByRole("button", { name: "Archiver le compte" }));

    await waitFor(() => expect(sentFields(mocks.archiveAccount)).toEqual({ accountId: "c1" }));
  });

  test("réactive un compte archivé depuis le menu", async () => {
    mocks.restoreAccount.mockResolvedValue(done("Compte réactivé."));
    renderRow({ isActive: false });

    await choose(userEvent.setup(), /Réactiver/);

    expect(await screen.findByText("Compte réactivé.")).toBeInTheDocument();
    expect(sentFields(mocks.restoreAccount)).toEqual({ accountId: "c1" });
  });

  test("garde sous la ligne le refus d'une réactivation", async () => {
    mocks.restoreAccount.mockResolvedValue({ status: "error", message: "Compte introuvable." });
    renderRow({ isActive: false });

    await choose(userEvent.setup(), /Réactiver/);

    expect(await screen.findByText("Compte introuvable.")).toBeInTheDocument();
  });

  test("n'active la suppression qu'après la saisie exacte du nom", async () => {
    mocks.deleteAccount.mockResolvedValue(done("Compte supprimé définitivement."));
    const user = userEvent.setup();
    renderRow();

    await choose(user, /^Supprimer/);
    const confirm = await screen.findByRole("button", { name: "Supprimer ce compte" });
    const field = screen.getByLabelText("Pour confirmer, saisissez « Revolut Pro »");
    expect(confirm).toBeDisabled();
    await user.type(field, "Revolut");
    expect(confirm).toBeDisabled();
    await user.type(field, " Pro");
    await user.click(confirm);

    await waitFor(() => expect(mocks.deleteAccount).toHaveBeenCalled());
    expect(sentFields(mocks.deleteAccount)).toEqual({
      accountId: "c1",
      confirmation: "Revolut Pro",
    });
  });

  test("oublie la saisie quand on renonce à supprimer", async () => {
    const user = userEvent.setup();
    renderRow();

    await choose(user, /^Supprimer/);
    await user.type(await screen.findByLabelText(/Pour confirmer/), "Revolut Pro");
    await user.click(screen.getByRole("button", { name: "Annuler" }));
    await closed();
    await choose(user, /^Supprimer/);

    expect(await screen.findByLabelText(/Pour confirmer/)).toHaveValue("");
  });
});

describe("comptes archivés", () => {
  test("sont repliés à part des comptes actifs", () => {
    render(
      <AccountsSection
        accounts={[account, { ...account, id: "c2", name: "Ancien", isActive: false }]}
        today={TODAY}
      />,
    );

    const folded = screen.getByText("Comptes archivés (1)").closest("details");

    expect(folded).toHaveTextContent("Ancien");
    expect(folded).not.toHaveTextContent("Revolut Pro");
  });

  test("laissent un message quand aucun compte n'est actif", () => {
    render(<AccountsSection accounts={[{ ...account, isActive: false }]} today={TODAY} />);

    expect(screen.getByText("Tous vos comptes sont archivés.")).toBeInTheDocument();
  });
});

describe("briques communes", () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  /** Confirmation d'archivage affichée seule. */
  const archiveButton = () => (
    <ConfirmAction {...archiveConfirmation("c1", false)} triggerLabel="Archiver" />
  );

  test("fonctionne aussi sans fournisseur de confirmations", async () => {
    mocks.archiveAccount.mockResolvedValue(done("Compte archivé."));
    const user = userEvent.setup();
    render(archiveButton());

    await user.click(screen.getByRole("button", { name: "Archiver" }));
    await user.click(screen.getByRole("button", { name: "Archiver le compte" }));

    // Aucun message à afficher, mais l'action aboutit et la fenêtre se referme.
    await closed();
    expect(mocks.archiveAccount).toHaveBeenCalled();
    expect(screen.queryByRole("status")).not.toBeInTheDocument();
  });

  test("relie l'aide à sa liste déroulante", () => {
    render(
      <>
        <SelectField id="a" label="Avec aide" hint="Précision" options={[]} />
        <SelectField id="b" label="Sans aide" options={[{ value: "1", label: "Un" }]} />
      </>,
    );

    expect(screen.getByLabelText("Avec aide")).toHaveAccessibleDescription("Précision");
    expect(screen.getByLabelText("Sans aide")).not.toHaveAttribute("aria-describedby");
  });

  test("efface la confirmation après un délai, ou à la demande", async () => {
    mocks.archiveAccount.mockResolvedValue(done("Fait."));
    renderWithFeedback(archiveButton());
    const status = () => screen.getByRole("status");
    /** Archive le compte et attend la réponse. */
    const archive = async () => {
      const user = userEvent.setup();
      await user.click(screen.getByRole("button", { name: "Archiver" }));
      await user.click(screen.getByRole("button", { name: "Archiver le compte" }));
      await closed();
    };

    await archive();
    expect(status()).toHaveTextContent("Fait.");
    fireEvent.click(screen.getByRole("button", { name: "Fermer le message" }));
    expect(status()).toBeEmptyDOMElement();

    vi.useFakeTimers({ shouldAdvanceTime: true });
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Archiver" }));
    });
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Archiver le compte" }));
    });
    expect(status()).toHaveTextContent("Fait.");
    await act(async () => {
      await vi.advanceTimersByTimeAsync(FEEDBACK_DURATION_MS);
    });
    expect(status()).toBeEmptyDOMElement();
  });
});
