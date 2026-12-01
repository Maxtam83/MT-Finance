// @vitest-environment jsdom
import { render } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { ViewportGuard } from "@/providers/viewport-guard";

const reload = vi.fn();

/** Simule un appareil : largeur de l'écran et largeur de la mise en page. */
function showOn(screenWidth: number, layoutWidth: number) {
  vi.stubGlobal("screen", { width: screenWidth });
  vi.stubGlobal("innerWidth", layoutWidth);
  render(<ViewportGuard />).unmount();
}

beforeEach(() => {
  window.sessionStorage.clear();
  reload.mockClear();
  // `location.reload` n'est pas remplaçable : tout l'objet l'est.
  vi.stubGlobal("location", { reload });
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("largeur d'affichage sur téléphone", () => {
  test("ne recharge pas un téléphone affiché à sa largeur", () => {
    showOn(384, 384);

    expect(reload).not.toHaveBeenCalled();
  });

  test("ne recharge pas un ordinateur", () => {
    showOn(1920, 1920);

    expect(reload).not.toHaveBeenCalled();
  });

  test("recharge un téléphone resté en mise en page d'ordinateur", () => {
    showOn(384, 980);

    expect(reload).toHaveBeenCalledOnce();
  });

  test("ne recharge pas en boucle si la mise en page reste large", () => {
    showOn(384, 980);
    showOn(384, 980);

    expect(reload).toHaveBeenCalledOnce();
  });

  test("corrige de nouveau après un retour à la normale", () => {
    showOn(384, 980);
    showOn(384, 384);
    showOn(384, 980);

    expect(reload).toHaveBeenCalledTimes(2);
  });
});
