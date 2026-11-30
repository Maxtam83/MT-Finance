// @vitest-environment jsdom
import { act, fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, test, vi } from "vitest";
import { AmountField } from "@/components/molecules/amount-field";
import { ColorField } from "@/components/molecules/color-field";
import { replaceInputValue } from "@/lib/input-filters";

const UNSIGNED_REFUSAL = /^Chiffres et virgule seulement, sans signe\. Exemple\s: 12,50$/;
const SIGNED_REFUSAL = /^Chiffres, virgule et signe moins seulement\. Exemple\s: -245,30$/;

/** Affiche un champ montant dans un formulaire, et rend de quoi l'essayer. */
function renderAmount(props: { isSigned?: boolean; defaultValue?: string } = {}) {
  const onSubmit = vi.fn((event: { preventDefault: () => void }) => event.preventDefault());
  const view = render(
    <form onSubmit={onSubmit}>
      <AmountField id="montant" name="amount" label="Montant" {...props} />
    </form>,
  );
  return {
    ...view,
    user: userEvent.setup(),
    field: screen.getByLabelText<HTMLInputElement>("Montant"),
    form: view.container.querySelector("form")!,
    onSubmit,
  };
}

describe("champ d'un montant", () => {
  test("demande le clavier numérique, sans longueur qui couperait un collage", () => {
    const { field } = renderAmount();

    expect(field).toHaveAttribute("inputmode", "decimal");
    expect(field).toHaveAttribute("type", "text");
    expect(field).not.toHaveAttribute("maxlength");
    expect(screen.queryByRole("button")).not.toBeInTheDocument();
  });

  test("n'écrit ni lettre ni troisième décimale, et dit pourquoi", async () => {
    const { user, field } = renderAmount();

    await user.type(field, "abc");
    expect(field).toHaveValue("");
    expect(field).toHaveAccessibleDescription(UNSIGNED_REFUSAL);

    await user.type(field, "12.5");
    expect(field).toHaveValue("12,5");
    expect(screen.queryByText(UNSIGNED_REFUSAL)).not.toBeInTheDocument();

    await user.type(field, "09");
    expect(field).toHaveValue("12,50");
    expect(screen.getByText(UNSIGNED_REFUSAL)).toBeInTheDocument();
  });

  test("nettoie un montant collé depuis un relevé", async () => {
    const { user, field } = renderAmount();

    await user.click(field);
    await user.paste("1 234,56 €");

    expect(field).toHaveValue("1234,56");
  });

  test.each(["1.234,56", "1,234.56", "-45,90", "123456789012345678901234"])(
    "refuse en entier « %s » collé, sans le couper",
    async (pasted) => {
      const { user, field } = renderAmount({ defaultValue: "8,00" });

      await user.tripleClick(field);
      await user.paste(pasted);

      expect(field).toHaveValue("8,00");
      expect(screen.getByText(UNSIGNED_REFUSAL)).toBeInTheDocument();
    },
  );

  test("laisse le curseur à sa place après un caractère refusé ou ajouté", async () => {
    const { user, field } = renderAmount({ defaultValue: "1234" });

    await user.type(field, "a5", { initialSelectionStart: 2, initialSelectionEnd: 2 });
    expect(field).toHaveValue("12534");
    expect(field.selectionStart).toBe(3);

    await user.clear(field);
    await user.type(field, "5");
    // La virgule tapée en tête reçoit son zéro : le curseur reste après elle.
    await user.type(field, ",", { initialSelectionStart: 0, initialSelectionEnd: 0 });
    expect(field).toHaveValue("0,5");
    expect(field.selectionStart).toBe(2);
  });

  test("reprend sa valeur de départ avec le formulaire", async () => {
    const { user, field, form } = renderAmount({ defaultValue: "8,00" });
    await user.clear(field);
    await user.type(field, "12x");

    act(() => form.reset());
    expect(field).toHaveValue("8,00");
    expect(screen.queryByText(UNSIGNED_REFUSAL)).not.toBeInTheDocument();

    // Un refus après la remise à zéro ne doit pas ramener l'ancienne saisie.
    fireEvent.change(field, { target: { value: "abc" } });
    expect(field).toHaveValue("8,00");
  });

  test("n'écoute plus le formulaire une fois retiré", () => {
    const { form, unmount } = renderAmount();
    const removed = vi.spyOn(form, "removeEventListener");

    unmount();

    expect(removed).toHaveBeenCalledWith("reset", expect.any(Function));
  });

  test("fonctionne hors d'un formulaire", async () => {
    render(<AmountField id="seul" name="amount" label="Montant" />);

    await userEvent.type(screen.getByLabelText("Montant"), "4,2");

    expect(screen.getByLabelText("Montant")).toHaveValue("4,2");
  });
});

describe("champ d'un montant signé", () => {
  test("change le signe avec le bouton, sans envoyer le formulaire", async () => {
    const { user, field, onSubmit } = renderAmount({ isSigned: true });
    const sign = screen.getByRole("button", { name: "Montant négatif" });
    expect(sign).toHaveAttribute("aria-pressed", "false");

    await user.type(field, "245,30");
    await user.click(sign);
    expect(field).toHaveValue("-245,30");
    expect(sign).toHaveAttribute("aria-pressed", "true");
    // Le clavier du téléphone reste ouvert.
    expect(field).toHaveFocus();

    await user.click(sign);
    expect(field).toHaveValue("245,30");
    expect(sign).toHaveAttribute("aria-pressed", "false");
    expect(onSubmit).not.toHaveBeenCalled();
  });

  test("accepte le signe avant le montant, au bouton comme au clavier", async () => {
    const { user, field } = renderAmount({ isSigned: true });

    await user.click(screen.getByRole("button", { name: "Montant négatif" }));
    await user.type(field, "12");
    expect(field).toHaveValue("-12");

    await user.clear(field);
    await user.type(field, "-7,5");
    expect(field).toHaveValue("-7,5");
  });

  test("garde le signe choisi quand la saisie suivante est refusée", async () => {
    const { user, field } = renderAmount({ isSigned: true, defaultValue: "-45,90" });
    const sign = screen.getByRole("button", { name: "Montant négatif" });
    expect(sign).toHaveAttribute("aria-pressed", "true");

    await user.click(sign);
    await user.type(field, "x");

    expect(field).toHaveValue("45,90");
    expect(screen.getByText(SIGNED_REFUSAL)).toBeInTheDocument();
    await user.click(sign);
    expect(screen.queryByText(SIGNED_REFUSAL)).not.toBeInTheDocument();
  });
});

describe("champ d'une couleur", () => {
  const REFUSAL = /^Une couleur s'écrit comme #1085ec\s: chiffres et lettres de A à F\.$/;

  /** Affiche le champ avec sa couleur de départ. */
  function renderColor() {
    render(<ColorField id="couleur" name="color" label="Couleur" defaultValue="#1085ec" />);
    return {
      user: userEvent.setup(),
      code: screen.getByLabelText("Couleur"),
      picker: screen.getByLabelText("Couleur : sélecteur"),
    };
  }

  test("n'écrit qu'un code hexadécimal, et dit pourquoi", async () => {
    const { user, code } = renderColor();

    await user.clear(code);
    await user.type(code, "#12zz34");

    expect(code).toHaveValue("#1234");
    expect(screen.queryByText(REFUSAL)).not.toBeInTheDocument();
    await user.type(code, "-");
    expect(code).toHaveValue("#1234");
    expect(code).toHaveAccessibleDescription(REFUSAL);
  });

  test("complète un code collé sans « # », et le reporte sur le sélecteur", async () => {
    const { user, code, picker } = renderColor();

    await user.tripleClick(code);
    await user.paste("  FF8800 ");

    expect(code).toHaveValue("#FF8800");
    expect(picker).toHaveValue("#ff8800");
  });

  test("efface l'explication après un choix au sélecteur", async () => {
    const { user, code, picker } = renderColor();
    await user.type(code, "x");
    expect(screen.getByText(REFUSAL)).toBeInTheDocument();

    fireEvent.change(picker, { target: { value: "#00aa00" } });

    expect(code).toHaveValue("#00aa00");
    expect(screen.queryByText(REFUSAL)).not.toBeInTheDocument();
  });
});

describe("remplacement d'une saisie", () => {
  test("place le curseur à la fin quand le champ n'en indique pas", () => {
    const input = document.createElement("input");
    input.value = "12.5";
    vi.spyOn(input, "selectionStart", "get").mockReturnValue(null);
    const moved = vi.spyOn(input, "setSelectionRange");

    replaceInputValue(input, "12,5");

    expect(input.value).toBe("12,5");
    expect(moved).toHaveBeenCalledWith(4, 4);
  });
});
