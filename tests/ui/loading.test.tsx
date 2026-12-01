// @vitest-environment jsdom
import { render, screen } from "@testing-library/react";
import { describe, expect, test } from "vitest";
import Loading from "@/app/(app)/loading";

describe("chargement d'une page", () => {
  test("annonce le chargement et masque la silhouette aux lecteurs d'écran", () => {
    const { container } = render(<Loading />);

    expect(screen.getByRole("status")).toHaveTextContent("Chargement de la page…");
    const shapes = container.querySelectorAll('[data-slot="skeleton"]');
    expect(shapes).toHaveLength(4);
    for (const shape of shapes) expect(shape.closest("[aria-hidden]")).not.toBeNull();
  });
});
