// @vitest-environment jsdom
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, test, vi } from "vitest";
import { ColorDot } from "@/components/atoms/color-dot";
import { describeTagRemoval } from "@/components/molecules/delete-tag-button";
import { TabLinks } from "@/components/molecules/tab-links";
import { TagsPanel } from "@/components/organisms/tags-panel";
import { countLabel } from "@/lib/format";
import { describeTagUsage, getTagNatureName } from "@/lib/tags/labels";
import type { TagSummary } from "@/lib/tags/queries";
import { FeedbackProvider } from "@/providers/feedback-provider";

const mocks = vi.hoisted(() => ({ createTag: vi.fn(), updateTag: vi.fn(), deleteTag: vi.fn() }));

vi.mock("@/actions/tags", () => mocks);

const tag: TagSummary = {
  id: "t1",
  name: "Restaurant",
  color: "#ff8800",
  nature: "PLEASURE",
  transactionCount: 3,
  ruleCount: 1,
};

/** Champs reçus par une action simulée. */
const sentFields = (action: ReturnType<typeof vi.fn>) =>
  Object.fromEntries((action.mock.calls[0]?.[1] as FormData).entries());

/** Affiche l'onglet des tags sous le fournisseur de confirmations. */
const renderPanel = (tags: TagSummary[]) =>
  render(
    <FeedbackProvider>
      <TagsPanel tags={tags} />
    </FeedbackProvider>,
  );

beforeEach(() => {
  for (const mock of Object.values(mocks)) mock.mockReset();
});

describe("liste des tags", () => {
  test("montre la couleur, la nature et les usages de chaque tag", () => {
    const { container } = renderPanel([tag]);

    expect(screen.getByText("Restaurant")).toBeInTheDocument();
    expect(screen.getByText(/Plaisir · 3 transactions · 1 règle/)).toBeInTheDocument();
    expect(container.querySelector("[data-slot='color-dot']")).toHaveStyle({
      backgroundColor: "rgb(255, 136, 0)",
    });
  });

  test("invite à créer le premier tag", () => {
    renderPanel([]);

    expect(screen.getByText(/Aucun tag pour le moment/)).toBeInTheDocument();
    expect(screen.queryByRole("list")).not.toBeInTheDocument();
  });

  test("garde la pastille hors de la lecture d'écran", () => {
    const { container } = render(<ColorDot color="#000000" />);

    expect(container.firstChild).toHaveAttribute("aria-hidden", "true");
  });
});

describe("création et modification d'un tag", () => {
  test("crée un tag avec la couleur choisie, puis confirme", async () => {
    mocks.createTag.mockResolvedValue({ status: "success", message: "Tag créé." });
    const user = userEvent.setup();
    renderPanel([]);

    await user.click(screen.getByRole("button", { name: "Nouveau tag" }));
    await user.type(screen.getByLabelText("Nom du tag"), "Loyer");
    fireEvent.change(screen.getByLabelText("Couleur : sélecteur"), {
      target: { value: "#00aa00" },
    });
    expect(screen.getByLabelText("Couleur")).toHaveValue("#00aa00");
    await user.selectOptions(screen.getByLabelText("Nature"), "INCOME");
    await user.click(screen.getByRole("button", { name: "Créer le tag" }));

    expect(await screen.findByText("Tag créé.")).toBeInTheDocument();
    expect(sentFields(mocks.createTag)).toEqual({
      name: "Loyer",
      color: "#00aa00",
      nature: "INCOME",
    });
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
  });

  test("ne reporte sur le sélecteur qu'un code complet", async () => {
    const user = userEvent.setup();
    renderPanel([]);
    await user.click(screen.getByRole("button", { name: "Nouveau tag" }));
    const code = screen.getByLabelText("Couleur");
    const picker = screen.getByLabelText("Couleur : sélecteur");

    await user.clear(code);
    await user.type(code, "#AB");
    expect(picker).toHaveValue("#1085ec");
    await user.type(code, "CDEF");

    expect(picker).toHaveValue("#abcdef");
    expect(code).toHaveValue("#ABCDEF");
  });

  test("préremplit la modification, la referme après un succès ou sur demande", async () => {
    mocks.updateTag.mockResolvedValue({ status: "success", message: "Tag mis à jour." });
    const user = userEvent.setup();
    renderPanel([tag]);

    await user.click(screen.getByRole("button", { name: "Modifier le tag Restaurant" }));
    await user.click(screen.getByRole("button", { name: "Annuler" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    await user.click(screen.getByRole("button", { name: "Modifier le tag Restaurant" }));
    expect(screen.getByLabelText("Nom du tag")).toHaveValue("Restaurant");
    expect(screen.getByLabelText("Nature")).toHaveValue("PLEASURE");
    await user.click(screen.getByRole("button", { name: "Enregistrer" }));

    expect(await screen.findByText("Tag mis à jour.")).toBeInTheDocument();
    expect(sentFields(mocks.updateTag)).toEqual({
      tagId: "t1",
      name: "Restaurant",
      color: "#ff8800",
      nature: "PLEASURE",
    });
  });
});

describe("suppression d'un tag", () => {
  test("annonce les usages avant de supprimer", async () => {
    mocks.deleteTag.mockResolvedValue({ status: "success", message: "Tag supprimé." });
    const user = userEvent.setup();
    renderPanel([tag]);

    await user.click(screen.getByRole("button", { name: "Supprimer le tag Restaurant" }));
    expect(screen.getByRole("dialog")).toHaveAccessibleDescription(/^«\sRestaurant\s»$/);
    expect(screen.getByText(/retirée de 3 transactions/)).toBeInTheDocument();
    expect(mocks.deleteTag).not.toHaveBeenCalled();
    await user.click(screen.getByRole("button", { name: "Supprimer le tag" }));

    await waitFor(() => expect(mocks.deleteTag).toHaveBeenCalled());
    expect(sentFields(mocks.deleteTag)).toEqual({ tagId: "t1" });
  });

  test.each([
    [0, 0, "Aucune transaction ne porte ce tag."],
    [1, 0, "L'étiquette sera retirée de 1 transaction. Aucune transaction n'est supprimée."],
    [
      0,
      2,
      "Aucune transaction ne porte ce tag. Règles concernées : 2. Sans libellé de substitution, elles n'auront plus d'effet.",
    ],
  ])("décrit %i transaction(s) et %i règle(s)", (transactionCount, ruleCount, expected) => {
    expect(describeTagRemoval({ ...tag, transactionCount, ruleCount })).toBe(expected);
  });
});

describe("briques communes", () => {
  test("accorde les nombres", () => {
    const space = String.fromCharCode(160);

    expect([0, 1, 2].map((count) => countLabel(count, "règle"))).toEqual([
      `0${space}règle`,
      `1${space}règle`,
      `2${space}règles`,
    ]);
  });

  test("ne permet de couper la ligne qu'après le point médian", () => {
    const breakable = describeTagUsage({ ...tag, transactionCount: 2, ruleCount: 3 }).split(" ");

    expect(breakable).toHaveLength(3);
    expect(breakable.slice(0, -1).every((part) => part.endsWith("·"))).toBe(true);
  });

  test.each([
    [0, 0, "Plaisir"],
    [3, 0, "Plaisir · 3 transactions"],
    [0, 1, "Plaisir · 1 règle"],
    [1, 2, "Plaisir · 1 transaction · 2 règles"],
  ])("n'affiche que les usages réels (%i, %i)", (transactionCount, ruleCount, expected) => {
    const usage = describeTagUsage({ ...tag, transactionCount, ruleCount });

    // Les espaces insécables s'affichent comme des espaces.
    expect(usage.replace(/\s/g, " ")).toBe(expected);
  });

  test("nomme les natures connues et laisse les autres", () => {
    expect(getTagNatureName("ESSENTIAL")).toBe("Essentiel");
    expect(getTagNatureName("toString")).toBe("toString");
  });

  test("signale l'onglet affiché", () => {
    render(
      <TabLinks
        label="Rubriques"
        tabs={[
          { href: "/a", label: "Un", isActive: true },
          { href: "/b", label: "Deux", isActive: false },
        ]}
      />,
    );

    expect(screen.getByRole("link", { name: "Un" })).toHaveAttribute("aria-current", "page");
    expect(screen.getByRole("link", { name: "Deux" })).not.toHaveAttribute("aria-current");
  });
});
