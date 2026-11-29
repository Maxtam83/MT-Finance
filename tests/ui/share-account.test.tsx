// @vitest-environment jsdom
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, test, vi } from "vitest";
import { ShareAccountLauncher } from "@/components/organisms/share-account-launcher";
import { ShareAccountScreen } from "@/components/organisms/share-account-screen";
import { accountSharePath } from "@/lib/navigation";
import { FeedbackProvider } from "@/providers/feedback-provider";

const mocks = vi.hoisted(() => ({ requestJointAccount: vi.fn(), replace: vi.fn() }));

vi.mock("@/actions/joint-accounts", () => ({
  requestJointAccount: mocks.requestJointAccount,
}));
vi.mock("next/navigation", () => ({ useRouter: () => ({ replace: mocks.replace }) }));

const NAME = "Transformer en compte joint";
const EMAIL_FIELD = "Adresse email de l'autre personne";

/** Remplit la demande et l'envoie. */
const send = async (user: ReturnType<typeof userEvent.setup>) => {
  await user.type(screen.getByLabelText(EMAIL_FIELD), "b@x.fr");
  await user.click(screen.getByRole("checkbox"));
  await user.click(screen.getByRole("button", { name: "Envoyer la demande" }));
};

/** Champs reçus par l'action simulée. */
const sentFields = () =>
  Object.fromEntries((mocks.requestJointAccount.mock.calls[0]?.[1] as FormData).entries());

beforeEach(() => {
  mocks.requestJointAccount.mockReset();
  mocks.replace.mockReset();
  // jsdom ne sait pas faire défiler la page.
  vi.spyOn(window, "scrollTo").mockImplementation(() => {});
});

describe("bouton de partage", () => {
  /** Affiche le bouton sous le fournisseur de confirmations. */
  const renderLauncher = () =>
    render(
      <FeedbackProvider>
        <ShareAccountLauncher accountId="c1" accountName="Livret" />
      </FeedbackProvider>,
    );

  /** Ouvre la fenêtre et renvoie l'utilisateur simulé. */
  const openDialog = async () => {
    const user = userEvent.setup();
    renderLauncher();
    await user.click(screen.getByRole("button", { name: NAME }));
    await screen.findByRole("dialog");
    return user;
  };

  test("mène à un écran à part sur mobile et ouvre une fenêtre sur ordinateur", () => {
    renderLauncher();

    const link = screen.getByRole("link", { name: NAME });
    expect(link).toHaveAttribute("href", "/comptes/c1/partager");
    expect(link).toHaveClass("md:hidden");
    const button = screen.getByRole("button", { name: NAME });
    // Une seule des deux versions est visible : le CSS bascule à 768 px.
    expect(button).toHaveClass("hidden", "md:inline-flex");
    expect(button).not.toHaveClass("inline-flex");
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  test("ouvre une fenêtre qui nomme le compte et contient le formulaire", async () => {
    await openDialog();

    const dialog = screen.getByRole("dialog", { name: NAME });
    expect(dialog).toHaveAccessibleDescription(/Partagez « Livret »/);
    expect(dialog).toContainElement(screen.getByLabelText(EMAIL_FIELD));
    expect(screen.getByRole("checkbox")).not.toBeChecked();
  });

  test.each(["Annuler", "Fermer"])("se referme avec « %s » sans rien envoyer", async (label) => {
    const user = await openDialog();

    await user.click(screen.getByRole("button", { name: label }));

    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    expect(mocks.requestJointAccount).not.toHaveBeenCalled();
  });

  test("se referme avec la touche Échap", async () => {
    const user = await openDialog();

    await user.keyboard("{Escape}");

    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
  });

  test("envoie la demande, se referme et confirme au niveau de la page", async () => {
    mocks.requestJointAccount.mockResolvedValue({ status: "success", message: "Enregistrée." });
    const user = await openDialog();

    await send(user);

    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    expect(screen.getByRole("status")).toHaveTextContent("Enregistrée.");
    expect(sentFields()).toEqual({
      accountId: "c1",
      inviteeEmail: "b@x.fr",
      tagOwner: "REQUESTER",
      consent: "on",
    });
  });

  test("reste ouverte en cas de refus, saisie conservée", async () => {
    mocks.requestJointAccount.mockResolvedValue({ status: "error", message: "Refusé." });
    const user = await openDialog();

    await send(user);

    expect(await screen.findByText("Refusé.")).toBeInTheDocument();
    expect(screen.getByRole("dialog")).toBeInTheDocument();
    expect(screen.getByLabelText(EMAIL_FIELD)).toHaveValue("b@x.fr");
  });
});

describe("écran de partage", () => {
  test("s'ouvre en haut de page, une seule fois", async () => {
    mocks.requestJointAccount.mockResolvedValue({ status: "error", message: "Refusé." });
    render(<ShareAccountScreen accountId="c1" />);

    await send(userEvent.setup());

    expect(await screen.findByText("Refusé.")).toBeInTheDocument();
    // La réponse du serveur ne doit pas ramener la personne en haut pendant sa saisie.
    expect(window.scrollTo).toHaveBeenCalledTimes(1);
    expect(window.scrollTo).toHaveBeenCalledWith(0, 0);
  });

  test("construit l'adresse de l'écran d'un compte", () => {
    expect(accountSharePath("abc")).toBe("/comptes/abc/partager");
  });

  test.each([
    ["success", 1],
    ["error", 0],
  ])("revient aux comptes seulement après un succès (%s)", async (status, calls) => {
    mocks.requestJointAccount.mockResolvedValue({ status, message: "Réponse." });
    render(<ShareAccountScreen accountId="c1" />);

    await send(userEvent.setup());

    expect(await screen.findByText("Réponse.")).toBeInTheDocument();
    expect(mocks.replace).toHaveBeenCalledTimes(calls);
    if (calls > 0) expect(mocks.replace).toHaveBeenCalledWith("/comptes");
  });
});
