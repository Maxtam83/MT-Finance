import "@testing-library/jest-dom/vitest";
import { afterEach, expect } from "vitest";

// Une clé React en double ne fait rien échouer d'elle-même : React se contente de
// l'écrire en console. Elle est retenue ici pour faire échouer le test en cause.
const duplicateKeys: string[] = [];
const writeError = console.error;
console.error = (...values: unknown[]) => {
  if (String(values[0]).includes("two children with the same key")) {
    duplicateKeys.push(values.map(String).join(" "));
  }
  writeError(...values);
};

// Démonte les composants rendus entre deux tests d'interface.
afterEach(async () => {
  if (typeof document === "undefined") return;
  const { cleanup } = await import("@testing-library/react");
  cleanup();
  // Le démontage d'une fenêtre ouverte déclenche un retour arrière, traité plus
  // tard par jsdom : il ne doit pas atteindre le test suivant.
  await new Promise((resolve) => setTimeout(resolve, 10));
});

// Déclaré après le démontage : il vérifie aussi ce que celui-ci a écrit.
afterEach(() => {
  expect(duplicateKeys.splice(0), "clés React en double").toEqual([]);
});
