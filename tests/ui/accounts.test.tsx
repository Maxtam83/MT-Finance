// @vitest-environment jsdom
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { AccountBadges } from "@/components/molecules/account-badges";
import { AccountIdField } from "@/components/molecules/account-id-field";
import { ArchiveAccountButton } from "@/components/molecules/archive-account-button";
import { CreatePanel } from "@/components/molecules/create-panel";
import { SelectField } from "@/components/molecules/select-field";
import { AccountCard } from "@/components/organisms/account-card";
import { AccountsSection } from "@/components/organisms/accounts-section";
import type { AccountSummary } from "@/lib/joint-accounts/queries";
import { FEEDBACK_DURATION_MS, FeedbackProvider } from "@/providers/feedback-provider";

const mocks = vi.hoisted(() => ({
  createAccount: vi.fn(),
  updateAccount: vi.fn(),
  archiveAccount: vi.fn(),
  restoreAccount: vi.fn(),
  deleteAccount: vi.fn(),
}));

vi.mock("@/actions/accounts", () => mocks);
vi.mock("@/actions/joint-accounts", () => ({
  requestJointAccount: vi.fn(),
  cancelJointAccountRequest: vi.fn(),
  leaveSharedAccount: vi.fn(),
  stopAccountSharing: vi.fn(),
}));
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
  isOwner: true,
  joint: null,
  pendingRequest: null,
};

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

describe("carte d'un compte", () => {
  test("montre son solde, sa date de départ, son périmètre et son identifiant", () => {
    render(<AccountCard account={account} today={TODAY} />);

    expect(screen.getByText("-45,90 €")).toBeInTheDocument();
    expect(screen.getByText("15 janvier 2026")).toBeInTheDocument();
    expect(screen.getByText("Professionnel")).toBeInTheDocument();
    expect(screen.getByText("c1")).toBeInTheDocument();
    expect(screen.queryByText(/Compte joint ·/)).not.toBeInTheDocument();
    expect(screen.queryByText("Archivé")).not.toBeInTheDocument();
  });

  test("ne laisse aucune gestion à un simple membre", () => {
    render(<AccountCard account={{ ...account, isOwner: false }} today={TODAY} />);

    expect(screen.getByText(/Seul le propriétaire peut modifier/)).toBeInTheDocument();
    for (const name of ["Modifier", "Archiver", "Supprimer définitivement"]) {
      expect(screen.queryByRole("button", { name })).not.toBeInTheDocument();
    }
  });

  test("remplace la suppression par une explication quand le compte est partagé", () => {
    render(
      <AccountCard
        account={{ ...account, joint: { sharedWith: "b@x.fr", tagOwner: "Vous" } }}
        today={TODAY}
      />,
    );

    expect(screen.getByText(/arrêtez d'abord le partage/)).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: "Supprimer définitivement" }),
    ).not.toBeInTheDocument();
  });

  test("ne propose pas de partager un compte archivé, mais de le réactiver", () => {
    render(<AccountCard account={{ ...account, isActive: false }} today={TODAY} />);

    expect(screen.getByText("Archivé")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Réactiver" })).toBeInTheDocument();
    expect(screen.queryByText("Transformer en compte joint")).not.toBeInTheDocument();
  });

  test.each([
    [true, "Compte joint · Propriétaire"],
    [false, "Compte joint · Membre"],
  ])("indique le rôle sur un compte partagé (propriétaire : %s)", (isOwner, badge) => {
    render(<AccountBadges scope="PERSONAL" isActive isShared isOwner={isOwner} />);

    expect(screen.getByText(badge)).toBeInTheDocument();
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
    expect(screen.queryByLabelText("Nom du compte")).not.toBeInTheDocument();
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
    expect(screen.queryByLabelText("Nom du compte")).not.toBeInTheDocument();
  });

  test("propose aujourd'hui comme date de départ, sans date future", async () => {
    const user = userEvent.setup();
    render(<AccountsSection accounts={[]} today={TODAY} />);
    await user.click(screen.getByRole("button", { name: "Nouveau compte" }));

    const date = screen.getByLabelText("Date de départ");
    expect(date).toHaveValue(TODAY);
    expect(date).toHaveAttribute("max", TODAY);
    // Le clavier décimal d'un iPhone ne permettrait pas de saisir un découvert.
    expect(screen.getByLabelText("Solde initial en euros")).not.toHaveAttribute("inputmode");
  });
});

describe("gestion d'un compte", () => {
  test("préremplit la modification et la referme après un succès", async () => {
    mocks.updateAccount.mockResolvedValue(done("Compte mis à jour."));
    const user = userEvent.setup();
    renderWithFeedback(<AccountCard account={account} today={TODAY} />);

    await user.click(screen.getByRole("button", { name: "Modifier" }));
    expect(screen.getByLabelText("Nom du compte")).toHaveValue("Revolut Pro");
    expect(screen.getByLabelText("Type de compte")).toHaveValue("PRO");
    expect(screen.getByLabelText("Solde initial en euros")).toHaveValue("-45,90");
    expect(screen.getByLabelText("Date de départ")).toHaveValue("2026-01-15");
    await user.click(screen.getByRole("button", { name: "Enregistrer" }));

    expect(await screen.findByText("Compte mis à jour.")).toBeInTheDocument();
    expect(sentFields(mocks.updateAccount)).toMatchObject({ accountId: "c1", scope: "PRO" });
    expect(screen.queryByLabelText("Nom du compte")).not.toBeInTheDocument();
  });

  test.each([
    [false, /demande de partage en attente serait annulée/],
    [true, /L'autre personne le verra aussi comme archivé/],
  ])("explique l'archivage avant de l'appliquer (partagé : %s)", async (isShared, warning) => {
    mocks.archiveAccount.mockResolvedValue(done("Compte archivé."));
    const user = userEvent.setup();
    renderWithFeedback(<ArchiveAccountButton accountId="c1" isShared={isShared} />);

    await user.click(screen.getByRole("button", { name: "Archiver" }));
    expect(screen.getByText(warning)).toBeInTheDocument();
    expect(mocks.archiveAccount).not.toHaveBeenCalled();
    await user.click(screen.getByRole("button", { name: "Archiver le compte" }));

    await waitFor(() => expect(sentFields(mocks.archiveAccount)).toEqual({ accountId: "c1" }));
  });

  test("réactive un compte archivé en un clic", async () => {
    mocks.restoreAccount.mockResolvedValue(done("Compte réactivé."));
    renderWithFeedback(<AccountCard account={{ ...account, isActive: false }} today={TODAY} />);

    await userEvent.setup().click(screen.getByRole("button", { name: "Réactiver" }));

    expect(await screen.findAllByText("Compte réactivé.")).not.toHaveLength(0);
    expect(sentFields(mocks.restoreAccount)).toEqual({ accountId: "c1" });
  });

  test("n'active la suppression qu'après la saisie exacte du nom", async () => {
    mocks.deleteAccount.mockResolvedValue(done("Compte supprimé définitivement."));
    const user = userEvent.setup();
    renderWithFeedback(<AccountCard account={account} today={TODAY} />);

    await user.click(screen.getByRole("button", { name: "Supprimer définitivement" }));
    const confirm = screen.getByRole("button", { name: "Supprimer ce compte" });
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
    render(<AccountCard account={account} today={TODAY} />);

    await user.click(screen.getByRole("button", { name: "Supprimer définitivement" }));
    await user.type(screen.getByLabelText(/Pour confirmer/), "Revolut Pro");
    await user.click(screen.getByRole("button", { name: "Annuler" }));
    await user.click(screen.getByRole("button", { name: "Supprimer définitivement" }));

    expect(screen.getByLabelText(/Pour confirmer/)).toHaveValue("");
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

  test("fonctionne aussi sans fournisseur de confirmations", async () => {
    mocks.archiveAccount.mockResolvedValue(done("Compte archivé."));
    const user = userEvent.setup();
    render(<ArchiveAccountButton accountId="c1" isShared={false} />);

    await user.click(screen.getByRole("button", { name: "Archiver" }));
    await user.click(screen.getByRole("button", { name: "Archiver le compte" }));

    expect(await screen.findByText("Compte archivé.")).toBeInTheDocument();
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

  test("laisse le contenu d'un panneau le refermer", async () => {
    const user = userEvent.setup();
    render(
      <CreatePanel buttonLabel="Ajouter" title="Titre" description="Détail" icon="i">
        {(close) => <button onClick={close}>Fermer</button>}
      </CreatePanel>,
    );

    await user.click(screen.getByRole("button", { name: "Ajouter" }));
    await user.click(screen.getByRole("button", { name: "Fermer" }));

    expect(screen.getByRole("button", { name: "Ajouter" })).toBeInTheDocument();
  });

  test("efface la confirmation après un délai, ou à la demande", async () => {
    mocks.restoreAccount.mockResolvedValue(done("Fait."));
    renderWithFeedback(<AccountCard account={{ ...account, isActive: false }} today={TODAY} />);
    const status = () => screen.getByRole("status");
    /** Réactive le compte et attend la réponse. */
    const restore = () =>
      act(async () => {
        fireEvent.click(screen.getByRole("button", { name: "Réactiver" }));
      });
    vi.useFakeTimers();

    await restore();
    expect(status()).toHaveTextContent("Fait.");
    await act(async () => {
      await vi.advanceTimersByTimeAsync(FEEDBACK_DURATION_MS);
    });
    expect(status()).toBeEmptyDOMElement();

    await restore();
    fireEvent.click(screen.getByRole("button", { name: "Fermer le message" }));
    expect(status()).toBeEmptyDOMElement();
  });
});
