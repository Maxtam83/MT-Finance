// @vitest-environment jsdom
import { act, fireEvent, render, renderHook, screen, waitFor, within } from "@testing-library/react";
import { renderToString } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { RulesPanel } from "@/components/organisms/rules-panel";
import { TagsPanel } from "@/components/organisms/tags-panel";
import { useDragReorder } from "@/hooks/use-drag-reorder";
import { useIsWideScreen } from "@/hooks/use-is-wide-screen";
import { HOLD_DELAY_MS } from "@/hooks/use-row-gestures";
import { edgeScrollStep } from "@/lib/reorder";
import type { RuleSummary } from "@/lib/rules/queries";
import type { TagSummary } from "@/lib/tags/queries";
import { FeedbackProvider } from "@/providers/feedback-provider";

const mocks = vi.hoisted(() => ({
  createRule: vi.fn(),
  updateRule: vi.fn(),
  deleteRule: vi.fn(),
  moveRule: vi.fn(),
  moveRuleTo: vi.fn(),
  createTag: vi.fn(),
  updateTag: vi.fn(),
  deleteTag: vi.fn(),
}));

vi.mock("@/actions/rules", () => mocks);
vi.mock("@/actions/tags", () => mocks);
// La lecture en base n'est pas nécessaire : seuls les types sont utilisés ici.
vi.mock("@/lib/rules/queries", () => ({}));

/** Hauteur donnée à chaque ligne, jsdom ne calculant aucune mise en page. */
const ROW_HEIGHT = 60;
/** Position verticale du milieu d'une ligne, la première commençant à 100 px. */
const middleOf = (index: number) => 100 + index * ROW_HEIGHT + ROW_HEIGHT / 2;

/** Règle simple désignée par son mot-clé. */
const ruleNamed = (id: string, pattern: string): RuleSummary => ({
  id,
  pattern,
  replacementLabel: "Libellé",
  accountId: null,
  accountName: null,
  tag: null,
  isTransfer: false,
  status: "active",
});

const rules = [ruleNamed("r1", "uber"), ruleNamed("r2", "sncf"), ruleNamed("r3", "free")];

const tag: TagSummary = {
  id: "t1",
  name: "Restaurant",
  color: "#ff8800",
  nature: "PLEASURE",
  transactionCount: 0,
  ruleCount: 0,
};

/** Affiche l'onglet des règles sous le fournisseur de confirmations. */
const renderRules = () =>
  render(
    <FeedbackProvider>
      <RulesPanel rules={rules} tags={[]} accounts={[]} />
    </FeedbackProvider>,
  );

/** Affiche l'onglet des tags sous le fournisseur de confirmations. */
const renderTags = () =>
  render(
    <FeedbackProvider>
      <TagsPanel tags={[tag, { ...tag, id: "t2", name: "Courses" }]} />
    </FeedbackProvider>,
  );

const button = (name: string | RegExp) => screen.getByRole("button", { name });
const maybeButton = (name: string) => screen.queryByRole("button", { name });
/** Surface tactile d'une règle, hors mode déplacement. */
const surface = (rank: number) => button(`Ouvrir la règle ${rank}`);
/** Surface tactile d'une règle en mode déplacement. */
const selector = (rank: number) => button(`Sélectionner la règle ${rank}`);
const rows = () => screen.getAllByRole("listitem");
/** Mots-clés des règles, dans l'ordre affiché. */
const shownOrder = () =>
  rows().map((row) => rules.find((rule) => row.textContent?.includes(rule.pattern!))?.pattern);
/** Décalage vertical de chaque ligne pendant un déplacement. */
const shifts = () => rows().map((row) => row.style.getPropertyValue("--shift"));
/** Décalage horizontal du contenu de la ligne qui porte la surface. */
const swipeOf = (element: Element) =>
  (element.parentElement as HTMLElement).style.getPropertyValue("--swipe");

/** Un doigt, ou le bouton principal de la souris. */
const finger = (clientX: number, clientY: number, change: PointerEventInit = {}) => ({
  pointerId: 1,
  isPrimary: true,
  button: 0,
  clientX,
  clientY,
  ...change,
});

/** Toucher simple, suivi du clic que le navigateur en déduit. */
function tap(element: Element) {
  fireEvent.pointerDown(element, finger(200, 130));
  fireEvent.pointerUp(element, finger(200, 130));
  fireEvent.click(element, { detail: 1 });
}

/** Glissement horizontal complet, suivi du clic éventuel du navigateur. */
function swipe(element: Element, distance: number) {
  fireEvent.pointerDown(element, finger(300, 130));
  fireEvent.pointerMove(element, finger(300 + distance, 132));
  fireEvent.pointerUp(element, finger(300 + distance, 132));
  fireEvent.click(element, { detail: 1 });
}

/** Maintient le doigt au milieu d'une ligne jusqu'à sa saisie. */
function hold(element: Element, y: number) {
  fireEvent.pointerDown(element, finger(200, y));
  act(() => {
    vi.advanceTimersByTime(HOLD_DELAY_MS);
  });
}

/** Réussite renvoyée par le serveur. */
const done = (message: string) => ({ status: "success", message });

/** Champs reçus par une action simulée. */
const sentFields = (action: ReturnType<typeof vi.fn>, call = 0) =>
  Object.fromEntries((action.mock.calls[call]?.[1] as FormData).entries());

beforeEach(() => {
  for (const mock of Object.values(mocks)) mock.mockReset();
  mocks.moveRuleTo.mockResolvedValue(done("Priorité mise à jour."));
  vi.spyOn(Element.prototype, "getBoundingClientRect").mockImplementation(function (
    this: Element,
  ) {
    const index = Array.from(this.parentElement?.children ?? []).indexOf(this);
    return { top: 100 + index * ROW_HEIGHT, height: ROW_HEIGHT } as DOMRect;
  });
  window.scrollBy = vi.fn();
});

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe("toucher une ligne", () => {
  test("ouvre la modification de la règle, qui permet aussi de la supprimer", async () => {
    mocks.deleteRule.mockResolvedValue(done("Règle supprimée."));
    renderRules();

    tap(surface(2));

    const screenOfRule = await screen.findByRole("dialog", { name: "Modifier la règle" });
    expect(screenOfRule).toHaveAccessibleDescription(/Règle 2 : contient\s«\ssncf\s»\./);
    expect(within(screenOfRule).getByDisplayValue("sncf")).toBeInTheDocument();

    fireEvent.click(within(screenOfRule).getByRole("button", { name: "Supprimer la règle" }));

    // La confirmation remplace la modification dans le même écran.
    const confirmation = await screen.findByRole("dialog", { name: "Supprimer la règle" });
    expect(screen.getAllByRole("dialog")).toHaveLength(1);
    expect(within(confirmation).queryByDisplayValue("sncf")).not.toBeInTheDocument();
    expect(mocks.deleteRule).not.toHaveBeenCalled();

    fireEvent.click(within(confirmation).getByRole("button", { name: "Supprimer la règle" }));

    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    expect(sentFields(mocks.deleteRule)).toEqual({ ruleId: "r2" });
  });

  test("revient toujours à la modification à l'ouverture suivante", async () => {
    renderRules();
    swipe(surface(1), -90);
    fireEvent.click(button("Supprimer"));
    fireEvent.click(await screen.findByRole("button", { name: "Annuler" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());

    tap(surface(1));

    expect(await screen.findByRole("dialog", { name: "Modifier la règle" })).toBeInTheDocument();
    expect(mocks.deleteRule).not.toHaveBeenCalled();
  });

  test("ouvre la modification d'un tag", async () => {
    renderTags();

    tap(button("Ouvrir le tag Restaurant"));

    const screenOfTag = await screen.findByRole("dialog", { name: "Modifier le tag" });
    expect(within(screenOfTag).getByDisplayValue("Restaurant")).toBeInTheDocument();
    expect(
      within(screenOfTag).getByRole("button", { name: "Supprimer le tag" }),
    ).toBeInTheDocument();
  });

  test("reste un toucher malgré un léger tremblement", async () => {
    renderRules();

    fireEvent.pointerDown(surface(1), finger(200, 130));
    fireEvent.pointerMove(surface(1), finger(206, 136));
    fireEvent.pointerUp(surface(1), finger(206, 136));
    fireEvent.click(surface(1), { detail: 1 });

    expect(await screen.findByRole("dialog", { name: "Modifier la règle" })).toBeInTheDocument();
  });

  test("n'ouvre pas le menu du navigateur lors d'un appui long", () => {
    renderRules();

    expect(fireEvent.contextMenu(surface(1))).toBe(false);
  });

  test.each([
    ["un clic droit", { button: 2 }],
    ["un second doigt", { isPrimary: false }],
  ])("ignore %s", (_case, change) => {
    renderRules();

    fireEvent.pointerDown(surface(1), finger(300, 130, change));
    fireEvent.pointerMove(surface(1), finger(200, 130, change));

    expect(maybeButton("Supprimer")).not.toBeInTheDocument();
  });
});

describe("glisser une ligne vers la gauche", () => {
  test("découvre le bouton rouge « Supprimer » sans rien ouvrir ni envoyer", () => {
    renderRules();

    swipe(surface(1), -90);

    expect(button("Supprimer")).toHaveStyle({ width: "96px" });
    expect(button("Supprimer")).toHaveClass("bg-red-700", "text-white", "md:hidden");
    expect(swipeOf(surface(1))).toBe("-96px");
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(mocks.deleteRule).not.toHaveBeenCalled();
  });

  test("suit le doigt, sans dépasser la largeur du bouton", () => {
    renderRules();
    fireEvent.pointerDown(surface(1), finger(300, 130));

    fireEvent.pointerMove(surface(1), finger(270, 131));
    expect(button("Supprimer")).toHaveStyle({ width: "30px" });

    fireEvent.pointerMove(surface(1), finger(20, 131));
    expect(button("Supprimer")).toHaveStyle({ width: "96px" });

    fireEvent.pointerMove(surface(1), finger(340, 131));
    expect(maybeButton("Supprimer")).not.toBeInTheDocument();
  });

  test("revient en place s'il est trop court", () => {
    renderRules();

    swipe(surface(1), -40);

    expect(maybeButton("Supprimer")).not.toBeInTheDocument();
    expect(swipeOf(surface(1))).toBe("0px");
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  test("demande confirmation avant de supprimer la règle visée", async () => {
    mocks.deleteRule.mockResolvedValue(done("Règle supprimée."));
    renderRules();
    swipe(surface(3), -96);

    fireEvent.click(button("Supprimer"));

    const confirmation = await screen.findByRole("dialog", { name: "Supprimer la règle" });
    expect(confirmation).toHaveAccessibleDescription(/Règle 3 : contient\s«\sfree\s»\./);
    expect(confirmation).toHaveTextContent("Vos corrections manuelles sont conservées.");
    expect(mocks.deleteRule).not.toHaveBeenCalled();

    fireEvent.click(within(confirmation).getByRole("button", { name: "Supprimer la règle" }));

    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    expect(sentFields(mocks.deleteRule)).toEqual({ ruleId: "r3" });
    expect(screen.getByText("Règle supprimée.")).toBeInTheDocument();
  });

  test("demande confirmation avant de supprimer un tag, en rappelant ses usages", async () => {
    renderTags();
    swipe(button("Ouvrir le tag Courses"), -96);

    fireEvent.click(button("Supprimer"));

    const confirmation = await screen.findByRole("dialog", { name: "Supprimer le tag" });
    expect(confirmation).toHaveAccessibleDescription(/Courses/);
    expect(confirmation).toHaveTextContent("Aucune transaction ne porte ce tag.");
    expect(mocks.deleteTag).not.toHaveBeenCalled();
  });

  test("se referme d'un toucher sur la ligne, sans l'ouvrir", () => {
    renderRules();
    swipe(surface(1), -96);

    tap(surface(1));

    expect(maybeButton("Supprimer")).not.toBeInTheDocument();
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  test("se referme d'un glissement vers la droite", () => {
    renderRules();
    swipe(surface(1), -96);

    swipe(surface(1), 70);

    expect(maybeButton("Supprimer")).not.toBeInTheDocument();
  });

  test("laisse une seule ligne ouverte à la fois", () => {
    renderRules();
    swipe(surface(1), -96);

    swipe(surface(2), -96);

    expect(screen.getAllByRole("button", { name: "Supprimer" })).toHaveLength(1);
    expect(swipeOf(surface(1))).toBe("0px");
    expect(swipeOf(surface(2))).toBe("-96px");
  });

  test("reste ouvert tant qu'on touche la ligne, et se ferme en touchant ailleurs", () => {
    renderRules();
    swipe(surface(1), -96);

    fireEvent.pointerDown(button("Supprimer"), finger(300, 130));
    expect(button("Supprimer")).toBeInTheDocument();

    fireEvent.pointerDown(document.body, finger(10, 10));
    expect(maybeButton("Supprimer")).not.toBeInTheDocument();
  });

  test("laisse la page défiler quand le mouvement est vertical", () => {
    renderRules();

    fireEvent.pointerDown(surface(1), finger(200, 130));
    fireEvent.pointerMove(surface(1), finger(190, 190));
    expect(fireEvent.touchMove(surface(1))).toBe(true);
    fireEvent.pointerMove(surface(1), finger(100, 200));
    fireEvent.pointerUp(surface(1), finger(100, 200));
    fireEvent.click(surface(1), { detail: 1 });

    expect(maybeButton("Supprimer")).not.toBeInTheDocument();
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  test("bloque le défilement le temps du glissement seulement", () => {
    renderRules();
    expect(fireEvent.touchMove(surface(1))).toBe(true);

    fireEvent.pointerDown(surface(1), finger(300, 130));
    fireEvent.pointerMove(surface(1), finger(260, 131));
    expect(fireEvent.touchMove(surface(1))).toBe(false);

    fireEvent.pointerUp(surface(1), finger(260, 131));
    expect(fireEvent.touchMove(surface(1))).toBe(true);
  });

  test("revient à l'état précédent si le navigateur reprend le geste", () => {
    renderRules();
    fireEvent.pointerDown(surface(1), finger(300, 130));
    fireEvent.pointerMove(surface(1), finger(220, 131));

    fireEvent.pointerCancel(surface(1), finger(220, 131));

    expect(maybeButton("Supprimer")).not.toBeInTheDocument();
  });

  test("ne suit que le doigt qui a commencé le geste", () => {
    renderRules();
    const other = finger(100, 130, { pointerId: 2 });
    fireEvent.pointerDown(surface(1), finger(300, 130));

    fireEvent.pointerMove(surface(1), other);
    fireEvent.pointerUp(surface(1), other);
    fireEvent.pointerCancel(surface(1), other);

    expect(maybeButton("Supprimer")).not.toBeInTheDocument();
    fireEvent.pointerMove(surface(1), finger(200, 130));
    expect(button("Supprimer")).toBeInTheDocument();
  });

  test("ne gêne pas ensuite l'ouverture au clavier", async () => {
    renderRules();
    // Un défilement n'est suivi d'aucun clic : le clavier ne doit pas en pâtir.
    fireEvent.pointerDown(surface(1), finger(200, 130));
    fireEvent.pointerMove(surface(1), finger(200, 200));
    fireEvent.pointerCancel(surface(1), finger(200, 200));

    fireEvent.click(surface(1), { detail: 0 });

    expect(await screen.findByRole("dialog", { name: "Modifier la règle" })).toBeInTheDocument();
  });
});

describe("maintenir une règle", () => {
  beforeEach(() => {
    vi.useFakeTimers({
      toFake: ["setTimeout", "clearTimeout", "requestAnimationFrame", "cancelAnimationFrame"],
    });
  });

  test("passe en mode déplacement avec la règle sélectionnée", () => {
    const vibrate = vi.fn();
    vi.stubGlobal("navigator", { ...navigator, vibrate });
    const push = vi.spyOn(window.history, "pushState");
    renderRules();

    hold(surface(2), middleOf(1));

    expect(vibrate).toHaveBeenCalledOnce();
    expect(push).toHaveBeenCalledOnce();
    expect(selector(2)).toHaveAttribute("aria-pressed", "true");
    expect(selector(1)).toHaveAttribute("aria-pressed", "false");
    expect(screen.getByRole("group", { name: "Déplacement des règles" })).toHaveClass(
      "md:left-1/2",
    );
    expect(document.querySelectorAll("[data-slot='drag-handle']")).toHaveLength(3);
    expect(screen.getByText(/Faites glisser une poignée/)).toHaveAttribute("aria-hidden", "false");
    expect(screen.getByText(/gardez le doigt appuyé/).closest("p")).toHaveAttribute("aria-hidden", "true");
    expect(button("Nouvelle règle").parentElement).toHaveClass("invisible");
    expect(maybeButton("Réorganiser les règles")).not.toBeInTheDocument();
  });

  test("ne se déclenche ni avant le délai, ni après un mouvement", () => {
    renderRules();

    fireEvent.pointerDown(surface(1), finger(200, 130));
    act(() => {
      vi.advanceTimersByTime(HOLD_DELAY_MS - 1);
    });
    fireEvent.pointerUp(surface(1), finger(200, 130));
    act(() => {
      vi.advanceTimersByTime(HOLD_DELAY_MS);
    });
    expect(maybeButton("Terminé")).not.toBeInTheDocument();

    fireEvent.pointerDown(surface(1), finger(200, 130));
    fireEvent.pointerMove(surface(1), finger(200, 160));
    act(() => {
      vi.advanceTimersByTime(HOLD_DELAY_MS);
    });
    expect(maybeButton("Terminé")).not.toBeInTheDocument();
  });

  test("oublie un appui resté sans fin quand un autre commence", () => {
    renderRules();
    fireEvent.pointerDown(surface(1), finger(200, middleOf(0)));
    act(() => {
      vi.advanceTimersByTime(HOLD_DELAY_MS - 1);
    });

    fireEvent.pointerDown(surface(1), finger(200, middleOf(0)));
    act(() => {
      vi.advanceTimersByTime(1);
    });

    expect(maybeButton("Terminé")).not.toBeInTheDocument();
  });

  test("n'attend plus rien après la disparition de la liste", () => {
    const push = vi.spyOn(window.history, "pushState");
    const { unmount } = renderRules();
    fireEvent.pointerDown(surface(1), finger(200, 130));

    unmount();
    vi.advanceTimersByTime(HOLD_DELAY_MS);

    expect(push).not.toHaveBeenCalled();
  });

  test("fait suivre le doigt à la règle, puis envoie son nouveau rang", async () => {
    let answer: (value: unknown) => void = () => {};
    mocks.moveRuleTo.mockReturnValue(new Promise((resolve) => (answer = resolve)));
    renderRules();
    const pressed = surface(1);
    hold(pressed, middleOf(0));
    expect(fireEvent.touchMove(pressed)).toBe(false);

    fireEvent.pointerMove(pressed, finger(200, middleOf(0) + 100));

    expect(shifts()).toEqual(["100px", "-60px", "-60px"]);
    expect(rows()[0]).toHaveClass("translate-y-(--shift)", "shadow-card");
    expect(rows()[0]).not.toHaveClass("transition-transform");
    expect(rows()[1]).toHaveClass("transition-transform");
    expect(mocks.moveRuleTo).not.toHaveBeenCalled();

    await act(async () => {
      fireEvent.pointerUp(pressed, finger(200, middleOf(0) + 100));
    });

    // L'ordre est affiché sans attendre le serveur.
    expect(shownOrder()).toEqual(["sncf", "free", "uber"]);
    expect(shifts()).toEqual(["0px", "0px", "0px"]);
    expect(rows()[0]).not.toHaveClass("translate-y-(--shift)");
    expect(selector(3)).toHaveAttribute("aria-pressed", "true");
    expect(sentFields(mocks.moveRuleTo)).toEqual({ ruleId: "r1", position: "3" });

    await act(async () => answer(done("Priorité mise à jour — rien à recalculer.")));

    expect(screen.getByText("Priorité mise à jour — rien à recalculer.")).toBeInTheDocument();
  });

  test("ignore le clic qui suit l'appui maintenu", () => {
    renderRules();
    const pressed = surface(1);
    hold(pressed, middleOf(0));
    fireEvent.pointerUp(pressed, finger(200, middleOf(0)));
    tap(selector(2));

    fireEvent.pointerDown(selector(1), finger(200, middleOf(0)));
    act(() => {
      vi.advanceTimersByTime(HOLD_DELAY_MS);
    });
    fireEvent.pointerUp(selector(1), finger(200, middleOf(0)));
    fireEvent.click(selector(1), { detail: 1 });

    expect(selector(1)).toHaveAttribute("aria-pressed", "true");
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  test("n'envoie rien si la règle est reposée à sa place", () => {
    renderRules();
    const pressed = surface(2);
    hold(pressed, middleOf(1));
    fireEvent.pointerMove(pressed, finger(200, middleOf(1) + 10));

    fireEvent.pointerUp(pressed, finger(200, middleOf(1) + 10));

    expect(mocks.moveRuleTo).not.toHaveBeenCalled();
    expect(shownOrder()).toEqual(["uber", "sncf", "free"]);
  });

  test("n'applique rien si le système interrompt le geste", () => {
    renderRules();
    const pressed = surface(3);
    hold(pressed, middleOf(2));
    fireEvent.pointerMove(pressed, finger(200, middleOf(0)));
    expect(shifts()).toEqual(["60px", "60px", "-120px"]);

    fireEvent.pointerCancel(pressed, finger(200, middleOf(0)));

    expect(shifts()).toEqual(["0px", "0px", "0px"]);
    expect(mocks.moveRuleTo).not.toHaveBeenCalled();
  });

  test("referme une ligne glissée au moment de la saisir", () => {
    renderRules();
    swipe(surface(1), -96);

    hold(surface(1), middleOf(0));

    expect(maybeButton("Supprimer")).not.toBeInTheDocument();
    expect(button("Terminé")).toBeInTheDocument();
  });

  test("ne crée qu'une entrée d'historique, même en maintenant une autre règle", () => {
    const push = vi.spyOn(window.history, "pushState");
    renderRules();
    const pressed = surface(1);
    hold(pressed, middleOf(0));
    fireEvent.pointerUp(pressed, finger(200, middleOf(0)));

    hold(selector(3), middleOf(2));

    expect(push).toHaveBeenCalledOnce();
    expect(selector(3)).toHaveAttribute("aria-pressed", "true");
  });

  test("fait défiler la page près des bords, tant que le doigt y reste", () => {
    renderRules();
    const pressed = surface(2);
    hold(pressed, middleOf(1));
    const frame = () =>
      act(() => {
        vi.advanceTimersToNextFrame();
      });

    frame();
    expect(window.scrollBy).not.toHaveBeenCalled();

    fireEvent.pointerMove(pressed, finger(200, 20));
    frame();
    frame();
    expect(window.scrollBy).toHaveBeenCalledTimes(2);
    const speed = (pointerY: number) => edgeScrollStep(pointerY, middleOf(1), window.innerHeight);
    expect(window.scrollBy).toHaveBeenLastCalledWith(0, speed(20));

    fireEvent.pointerMove(pressed, finger(200, window.innerHeight - 10));
    frame();
    expect(window.scrollBy).toHaveBeenLastCalledWith(0, speed(window.innerHeight - 10));

    fireEvent.pointerUp(pressed, finger(200, window.innerHeight - 10));
    vi.mocked(window.scrollBy).mockClear();
    frame();
    expect(window.scrollBy).not.toHaveBeenCalled();
  });
});

describe("mode déplacement", () => {
  /** Entre dans le mode par le bouton prévu pour le clavier et le lecteur d'écran. */
  const reorder = () => fireEvent.click(button("Réorganiser les règles"));

  test("s'ouvre aussi sans geste, aucune règle n'étant encore sélectionnée", () => {
    renderRules();

    reorder();

    expect(button("Monter")).toBeDisabled();
    expect(button("Descendre")).toBeDisabled();
  });

  test.each([
    [1, true, false],
    [2, false, false],
    [3, false, true],
  ])("sélectionne la règle %i d'un toucher", (rank, isFirst, isLast) => {
    renderRules();
    reorder();

    tap(selector(rank));

    expect(selector(rank)).toHaveAttribute("aria-pressed", "true");
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(button("Monter").hasAttribute("disabled")).toBe(isFirst);
    expect(button("Descendre").hasAttribute("disabled")).toBe(isLast);
  });

  test.each([
    ["Monter", "1"],
    ["Descendre", "3"],
  ])("« %s » envoie le rang voisin de la règle sélectionnée", async (name, position) => {
    renderRules();
    reorder();
    tap(selector(2));

    await act(async () => {
      fireEvent.click(button(name));
    });

    expect(sentFields(mocks.moveRuleTo)).toEqual({ ruleId: "r2", position });
  });

  test("revient à l'ancien ordre et explique un refus du serveur", async () => {
    mocks.moveRuleTo.mockResolvedValue({ status: "error", message: "La liste a changé." });
    renderRules();
    reorder();
    tap(selector(1));

    fireEvent.click(button("Descendre"));

    expect(await screen.findByText("La liste a changé.")).toBeInTheDocument();
    await waitFor(() => expect(shownOrder()).toEqual(["uber", "sncf", "free"]));
  });

  test("ne propose plus de glisser pour supprimer", () => {
    renderRules();
    swipe(surface(1), -96);
    reorder();
    expect(maybeButton("Supprimer")).not.toBeInTheDocument();

    swipe(selector(2), -96);

    expect(maybeButton("Supprimer")).not.toBeInTheDocument();
    expect(swipeOf(selector(2))).toBe("0px");
  });

  test("ne ramène pas la page à son ancien défilement en quittant le mode", async () => {
    renderRules();

    reorder();
    expect(window.history.scrollRestoration).toBe("manual");
    fireEvent.click(button("Terminé"));

    // Le réglage habituel revient une fois l'entrée quittée.
    await waitFor(() => expect(window.history.scrollRestoration).toBe("auto"));
  });

  test("se quitte avec « Terminé »", async () => {
    renderRules();
    reorder();
    tap(selector(2));

    fireEvent.click(button("Terminé"));

    await waitFor(() => expect(maybeButton("Terminé")).not.toBeInTheDocument());
    expect(surface(2)).not.toHaveAttribute("aria-pressed");
    // Une nouvelle entrée dans le mode repart sans sélection.
    reorder();
    expect(selector(2)).toHaveAttribute("aria-pressed", "false");
    expect(button("Monter")).toBeDisabled();
  });

  test("se quitte avec le bouton « retour » du téléphone", async () => {
    renderRules();
    reorder();

    act(() => window.history.back());

    await waitFor(() => expect(maybeButton("Terminé")).not.toBeInTheDocument());
    expect(surface(1)).toBeInTheDocument();
  });

  describe("poignée", () => {
    /** Poignée de la ligne d'un rang donné. */
    const handle = (rank: number) =>
      rows()[rank - 1]!.querySelector("[data-slot='drag-handle']") as HTMLElement;

    test("déplace la règle dès que le doigt s'y pose", async () => {
      renderRules();
      reorder();
      const grip = handle(3);

      fireEvent.pointerDown(grip, finger(350, middleOf(2)));
      fireEvent.pointerMove(grip, finger(350, middleOf(0)));
      await act(async () => {
        fireEvent.pointerUp(grip, finger(350, middleOf(0)));
      });

      expect(grip).toHaveClass("touch-none");
      expect(grip).toHaveAttribute("aria-hidden", "true");
      expect(sentFields(mocks.moveRuleTo)).toEqual({ ruleId: "r3", position: "1" });
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    });

    test("ne suit que le doigt qui la tient, et n'applique rien s'il est interrompu", () => {
      renderRules();
      reorder();
      const grip = handle(1);
      const other = finger(350, middleOf(2), { pointerId: 2 });
      fireEvent.pointerDown(grip, finger(350, middleOf(0)));

      fireEvent.pointerMove(grip, other);
      fireEvent.pointerUp(grip, other);
      expect(shifts()).toEqual(["0px", "0px", "0px"]);

      fireEvent.pointerMove(grip, finger(350, middleOf(1) + 5));
      expect(shifts()).toEqual(["65px", "-60px", "0px"]);
      fireEvent.pointerCancel(grip, finger(350, middleOf(1)));

      expect(shifts()).toEqual(["0px", "0px", "0px"]);
      expect(mocks.moveRuleTo).not.toHaveBeenCalled();
    });

    test("ignore le clic droit", () => {
      renderRules();
      reorder();

      fireEvent.pointerDown(handle(1), finger(350, middleOf(0), { button: 2 }));
      fireEvent.pointerMove(handle(1), finger(350, middleOf(2)));

      expect(shifts()).toEqual(["0px", "0px", "0px"]);
    });
  });
});

describe("suivi d'une ligne saisie", () => {
  /** Suivi seul, relié à une liste de trois lignes posées dans la page. */
  function renderDrag() {
    const onMove = vi.fn();
    const hook = renderHook(() => useDragReorder(onMove));
    const list = document.createElement("ol");
    list.append(...[0, 1, 2].map(() => document.createElement("li")));
    hook.result.current.listRef.current = list;
    return { ...hook, onMove };
  }

  test("ignore ce qui arrive sans ligne saisie", () => {
    const { result, onMove } = renderDrag();

    act(() => {
      result.current.update(300);
      result.current.finish();
    });

    expect(result.current.drag).toBeNull();
    expect(onMove).not.toHaveBeenCalled();
  });

  test("ignore un défilement arrivé juste après le lâcher", () => {
    const { result } = renderDrag();
    act(() => result.current.start("r1", 0, middleOf(0)));

    // L'écouteur n'est pas encore retiré quand ce défilement survient.
    act(() => {
      result.current.cancel();
      fireEvent.scroll(window);
    });

    expect(result.current.drag).toBeNull();
  });

  test("ne fait plus rien défiler si l'image arrive juste après le lâcher", () => {
    vi.useFakeTimers({ toFake: ["requestAnimationFrame", "cancelAnimationFrame"] });
    const { result } = renderDrag();
    act(() => result.current.start("r1", 0, middleOf(0)));
    act(() => result.current.update(window.innerHeight - 10));

    // L'image est jouée avant que l'affichage n'ait pris le lâcher en compte.
    act(() => {
      result.current.cancel();
      vi.advanceTimersToNextFrame();
    });

    expect(window.scrollBy).not.toHaveBeenCalled();
  });
});

describe("sur ordinateur", () => {
  /** Simule un écran large, et de quoi le faire changer de largeur. */
  function useWideScreen() {
    const listeners = new Set<() => void>();
    const media = {
      matches: true,
      addEventListener: (_type: string, listener: () => void) => listeners.add(listener),
      removeEventListener: (_type: string, listener: () => void) => listeners.delete(listener),
    };
    window.matchMedia = vi.fn(() => media as unknown as MediaQueryList);
    return {
      narrow: () => {
        media.matches = false;
        act(() => listeners.forEach((listener) => listener()));
      },
    };
  }

  /** Surface du clic maintenu d'une règle. */
  const grab = (rank: number) => button(`Maintenir pour déplacer la règle ${rank}`);

  beforeEach(() => {
    vi.useFakeTimers({
      toFake: ["setTimeout", "clearTimeout", "requestAnimationFrame", "cancelAnimationFrame"],
    });
  });

  afterEach(() => {
    Reflect.deleteProperty(window, "matchMedia");
  });

  test("laisse les boutons au-dessus de la surface, hors du parcours au clavier", () => {
    useWideScreen();
    renderRules();

    expect(grab(1)).toHaveAttribute("tabindex", "-1");
    expect(grab(1)).toHaveClass("md:cursor-grab");
    expect(grab(1)).not.toHaveClass("md:hidden");
    expect(button("Modifier la règle 1").parentElement).toHaveClass("md:z-[2]");
    expect(screen.getByText(/maintenez le clic dessus/)).toHaveClass("md:inline");
  });

  test("n'ouvre rien au simple clic et ne découvre rien en glissant", () => {
    useWideScreen();
    renderRules();

    tap(grab(1));
    swipe(grab(1), -96);

    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(maybeButton("Supprimer")).not.toBeInTheDocument();
  });

  test("déplace une règle par un clic maintenu", async () => {
    useWideScreen();
    renderRules();
    const pressed = grab(3);

    hold(pressed, middleOf(2));
    fireEvent.pointerMove(pressed, finger(200, middleOf(0)));
    await act(async () => {
      fireEvent.pointerUp(pressed, finger(200, middleOf(0)));
    });

    expect(sentFields(mocks.moveRuleTo)).toEqual({ ruleId: "r3", position: "1" });
    expect(button("Modifier la règle 1").parentElement).toHaveClass("md:invisible");
    tap(selector(2));
    expect(selector(2)).toHaveAttribute("aria-pressed", "true");
  });

  test("suit la molette pendant le déplacement", () => {
    useWideScreen();
    renderRules();
    const pressed = grab(1);
    hold(pressed, middleOf(0));
    expect(shifts()).toEqual(["0px", "0px", "0px"]);

    // La page a défilé d'une ligne et demie sans que la souris ait bougé.
    vi.stubGlobal("scrollY", 100);
    fireEvent.scroll(window);

    expect(shifts()).toEqual(["100px", "-60px", "-60px"]);
  });

  test("quitte le mode avec Échap, sans appliquer le déplacement en cours", async () => {
    useWideScreen();
    renderRules();
    const pressed = grab(1);
    hold(pressed, middleOf(0));
    fireEvent.pointerMove(pressed, finger(200, middleOf(2)));
    fireEvent.keyDown(document, { key: "a" });
    expect(button("Terminé")).toBeInTheDocument();

    fireEvent.keyDown(document, { key: "Escape" });
    fireEvent.pointerUp(pressed, finger(200, middleOf(2)));
    vi.useRealTimers();

    await waitFor(() => expect(maybeButton("Terminé")).not.toBeInTheDocument());
    expect(shifts()).toEqual(["0px", "0px", "0px"]);
    expect(mocks.moveRuleTo).not.toHaveBeenCalled();
  });

  test("reprend les gestes tactiles quand la fenêtre devient étroite", () => {
    const screenSize = useWideScreen();
    renderRules();

    screenSize.narrow();

    expect(surface(1)).not.toHaveAttribute("tabindex");
  });

  test("ne donne aucun geste aux tags, qui ne se déplacent pas", () => {
    useWideScreen();
    renderTags();

    const area = button("Ouvrir le tag Restaurant");

    expect(area).toHaveClass("md:hidden");
  });
});

describe("largeur de l'écran", () => {
  test("est supposée étroite par le serveur", () => {
    /** Écrit la largeur devinée pendant le rendu. */
    function Probe() {
      return <p>{useIsWideScreen() ? "large" : "étroit"}</p>;
    }

    expect(renderToString(<Probe />)).toBe("<p>étroit</p>");
  });
});

describe("maintenir un tag", () => {
  test("ne déplace rien : les tags restent dans l'ordre alphabétique", () => {
    vi.useFakeTimers();
    renderTags();

    hold(button("Ouvrir le tag Restaurant"), middleOf(0));

    expect(maybeButton("Terminé")).not.toBeInTheDocument();
    expect(screen.getByText(/Touchez un tag pour le modifier/)).toHaveClass("md:hidden");
  });
});
