// @vitest-environment jsdom
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, test, vi } from "vitest";
import { AccountMenu } from "@/components/organisms/account-menu";
import type { AccountSummary } from "@/lib/joint-accounts/queries";
import { FeedbackProvider } from "@/providers/feedback-provider";

const mocks = vi.hoisted(() => ({ requestJointAccount: vi.fn() }));

vi.mock("@/actions/joint-accounts", () => ({
  requestJointAccount: mocks.requestJointAccount,
}));
vi.mock("@/actions/accounts", () => ({ restoreAccount: vi.fn() }));
vi.mock("@/lib/joint-accounts/queries", () => ({}));

const account: AccountSummary = {
  id: "c1",
  name: "Livret",
  type: "SAVINGS",
  scope: "PERSONAL",
  isActive: true,
  initialBalance: 0,
  initialBalanceDate: new Date("2026-01-01T00:00:00Z"),
  balance: 0,
  isOwner: true,
  joint: null,
  pendingRequest: null,
};

const NAME = "Transformer en compte joint";
const EMAIL_FIELD = "Adresse email de l'autre personne";

/** Ouvre le partage depuis le menu du compte et renvoie l'utilisateur simulé. */
const open = async () => {
  const user = userEvent.setup();
  render(
    <FeedbackProvider>
      <AccountMenu account={account} today="2026-11-30" />
    </FeedbackProvider>,
  );
  await user.click(screen.getByRole("button", { name: "Actions du compte Livret" }));
  await user.click(await screen.findByRole("menuitem", { name: NAME }));
  await screen.findByRole("dialog");
  return user;
};

/** Remplit la demande et l'envoie. */
const send = async (user: ReturnType<typeof userEvent.setup>) => {
  await user.type(screen.getByLabelText(EMAIL_FIELD), "b@x.fr");
  await user.click(screen.getByRole("checkbox"));
  await user.click(screen.getByRole("button", { name: "Envoyer la demande" }));
};

/** Attend la fermeture. */
const closed = () => waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());

beforeEach(() => {
  mocks.requestJointAccount.mockReset();
});

describe("partage d'un compte", () => {
  test("nomme le compte et ne coche pas l'accord à l'avance", async () => {
    await open();

    const dialog = screen.getByRole("dialog", { name: NAME });
    expect(dialog).toHaveAccessibleDescription(/Partagez «\sLivret\s»/);
    expect(dialog).toContainElement(screen.getByLabelText(EMAIL_FIELD));
    expect(screen.getByRole("checkbox")).not.toBeChecked();
  });

  test("permet de renoncer sans rien envoyer", async () => {
    const user = await open();

    await user.click(screen.getByRole("button", { name: "Annuler" }));

    await closed();
    expect(mocks.requestJointAccount).not.toHaveBeenCalled();
  });

  test("envoie la demande, se referme et confirme au niveau de la page", async () => {
    mocks.requestJointAccount.mockResolvedValue({ status: "success", message: "Enregistrée." });
    const user = await open();

    await send(user);

    await closed();
    expect(screen.getByRole("status")).toHaveTextContent("Enregistrée.");
    const sent = mocks.requestJointAccount.mock.calls[0]?.[1] as FormData;
    expect(Object.fromEntries(sent.entries())).toEqual({
      accountId: "c1",
      inviteeEmail: "b@x.fr",
      tagOwner: "REQUESTER",
      consent: "on",
    });
  });

  test("reste ouvert en cas de refus, saisie conservée", async () => {
    mocks.requestJointAccount.mockResolvedValue({ status: "error", message: "Refusé." });
    const user = await open();

    await send(user);

    expect(await screen.findByText("Refusé.")).toBeInTheDocument();
    expect(screen.getByRole("dialog")).toBeInTheDocument();
    expect(screen.getByLabelText(EMAIL_FIELD)).toHaveValue("b@x.fr");
  });
});
