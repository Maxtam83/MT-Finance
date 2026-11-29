import "@testing-library/jest-dom/vitest";
import { afterEach } from "vitest";

// Démonte les composants rendus entre deux tests d'interface.
afterEach(async () => {
  if (typeof document === "undefined") return;
  const { cleanup } = await import("@testing-library/react");
  cleanup();
  // Le démontage d'une fenêtre ouverte déclenche un retour arrière, traité plus
  // tard par jsdom : il ne doit pas atteindre le test suivant.
  await new Promise((resolve) => setTimeout(resolve, 10));
});
