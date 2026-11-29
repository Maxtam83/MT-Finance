// @vitest-environment jsdom
import { act, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { Button } from "@/components/atoms/button";
import { ActionDialog } from "@/components/molecules/action-dialog";
import { quote } from "@/lib/format";

/** Fenêtre d'essai avec une saisie et un bouton qui la referme depuis son contenu. */
function Sample({ description }: { description?: string }) {
  return (
    <ActionDialog title="Titre" description={description} trigger={<Button>Ouvrir</Button>}>
      {(close) => (
        <>
          <input aria-label="Saisie" />
          <button onClick={close}>Terminer</button>
        </>
      )}
    </ActionDialog>
  );
}

/** Attend la fermeture. */
const closed = () => waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());

/** Affiche la fenêtre d'essai, l'ouvre et renvoie l'utilisateur simulé. */
const open = async () => {
  const user = userEvent.setup();
  const view = render(<Sample />);
  await user.click(screen.getByRole("button", { name: "Ouvrir" }));
  await screen.findByRole("dialog");
  return { user, view };
};

beforeEach(() => {
  window.history.replaceState({ marque: "next" }, "", "/comptes");
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe("fenêtre ou écran", () => {
  test("ne montre rien tant que le bouton n'est pas utilisé", () => {
    render(<Sample />);

    expect(screen.getByRole("button", { name: "Ouvrir" })).toBeInTheDocument();
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  test("occupe l'écran sur mobile et devient une fenêtre à partir de 768 px", async () => {
    await open();

    expect(screen.getByRole("dialog")).toHaveClass("inset-0", "md:rounded-3xl", "md:max-w-lg");
    // « Retour » sur mobile, la croix sur ordinateur : le CSS n'en montre qu'un.
    expect(screen.getByRole("button", { name: "Retour" })).toHaveClass("md:hidden");
    expect(screen.getByRole("button", { name: "Fermer" })).toHaveClass("hidden", "md:inline-flex");
  });

  test("porte son titre, et une description seulement si on la donne", async () => {
    const user = userEvent.setup();
    const { rerender } = render(<Sample />);
    await user.click(screen.getByRole("button", { name: "Ouvrir" }));
    expect(screen.getByRole("dialog", { name: "Titre" })).not.toHaveAttribute("aria-describedby");

    rerender(<Sample description="Précision" />);

    expect(screen.getByRole("dialog")).toHaveAccessibleDescription("Précision");
  });

  test("repart d'un contenu vierge à chaque ouverture", async () => {
    const { user } = await open();
    await user.type(screen.getByLabelText("Saisie"), "brouillon");
    await user.click(screen.getByRole("button", { name: "Terminer" }));
    await closed();

    await user.click(screen.getByRole("button", { name: "Ouvrir" }));

    expect(screen.getByLabelText("Saisie")).toHaveValue("");
  });

  test("garde les guillemets collés au nom", () => {
    expect(quote("Livret")).toBe(`«${String.fromCharCode(160)}Livret${String.fromCharCode(160)}»`);
  });
});

describe("bouton « retour »", () => {
  test("ajoute une entrée d'historique sans changer d'adresse ni perdre son état", async () => {
    const push = vi.spyOn(window.history, "pushState");

    await open();

    // Deux arguments seulement : sans adresse, celle de la page ne change pas.
    expect(push.mock.calls).toEqual([[{ marque: "next" }, ""]]);
    expect(window.location.pathname).toBe("/comptes");
    expect(window.history.state).toEqual({ marque: "next" });
  });

  test("referme la fenêtre sans reculer une seconde fois", async () => {
    await open();
    const back = vi.spyOn(window.history, "back");

    await act(async () => {
      window.history.back();
    });

    await closed();
    expect(back).toHaveBeenCalledTimes(1);
    expect(window.location.pathname).toBe("/comptes");
  });

  test.each([
    ["Terminer", null],
    ["Retour", null],
    ["Fermer", null],
    [null, "{Escape}"],
  ])("retire l'entrée une seule fois quand on ferme (%s %s)", async (button, key) => {
    const { user } = await open();
    const back = vi.spyOn(window.history, "back");

    if (button) await user.click(screen.getByRole("button", { name: button }));
    else await user.keyboard(key ?? "");

    await closed();
    expect(back).toHaveBeenCalledTimes(1);
  });

  test("retire l'entrée quand l'élément ouvert disparaît de la page", async () => {
    const { view } = await open();
    const back = vi.spyOn(window.history, "back");

    view.unmount();

    expect(back).toHaveBeenCalledTimes(1);
  });

  test("ne recule qu'une fois si la fenêtre se ferme au moment où son élément disparaît", async () => {
    /** Ligne supprimée par sa propre fenêtre, comme après une suppression. */
    function Row() {
      const [isDeleted, setIsDeleted] = useState(false);
      if (isDeleted) return <p>Supprimé</p>;
      return (
        <ActionDialog title="Titre" trigger={<Button>Ouvrir</Button>}>
          {(close) => (
            <button
              onClick={() => {
                close();
                setIsDeleted(true);
              }}
            >
              Supprimer
            </button>
          )}
        </ActionDialog>
      );
    }
    const user = userEvent.setup();
    render(<Row />);
    await user.click(screen.getByRole("button", { name: "Ouvrir" }));
    const back = vi.spyOn(window.history, "back");

    await user.click(screen.getByRole("button", { name: "Supprimer" }));

    expect(screen.getByText("Supprimé")).toBeInTheDocument();
    expect(back).toHaveBeenCalledTimes(1);
  });

  test("n'annule pas une navigation faite pendant que la fenêtre était ouverte", async () => {
    const { view } = await open();
    window.history.pushState({}, "", "/ailleurs");
    const back = vi.spyOn(window.history, "back");

    view.unmount();

    expect(back).not.toHaveBeenCalled();
    expect(window.location.pathname).toBe("/ailleurs");
  });

  test("ne réagit pas à un retour arrière quand elle est fermée", async () => {
    render(<Sample />);
    const back = vi.spyOn(window.history, "back");

    await act(async () => {
      window.dispatchEvent(new PopStateEvent("popstate"));
    });

    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(back).not.toHaveBeenCalled();
  });
});
