import { describe, expect, test } from "vitest";
import {
  clampOffset,
  dropIndex,
  edgeScrollStep,
  MAX_SCROLL_STEP_PX,
  moveToIndex,
  rowShift,
  SCROLL_STEP_PX,
} from "@/lib/reorder";

const items = [{ id: "a" }, { id: "b" }, { id: "c" }];

/** Trois lignes de hauteurs différentes, empilées à partir de 100 px. */
const boxes = [
  { top: 100, height: 40 },
  { top: 140, height: 100 },
  { top: 240, height: 60 },
];

/** Identifiants d'une liste, dans l'ordre. */
const ids = (list: { id: string }[]) => list.map((item) => item.id);

describe("moveToIndex", () => {
  test.each([
    ["a", 2, ["b", "c", "a"]],
    ["c", 0, ["c", "a", "b"]],
    ["b", 1, ["a", "b", "c"]],
    ["inconnu", 0, ["a", "b", "c"]],
  ])("place %s à l'index %i", (id, index, expected) => {
    expect(ids(moveToIndex(items, id, index))).toEqual(expected);
    // La liste reçue n'est jamais modifiée.
    expect(ids(items)).toEqual(["a", "b", "c"]);
  });
});

describe("clampOffset", () => {
  test.each([
    [0, -50, 0],
    [0, 500, 160],
    [1, -500, -40],
    [1, 500, 60],
    [2, -500, -140],
    [2, 30, 0],
    [1, 25, 25],
  ])("garde la ligne %i dans la liste pour un déplacement de %i px", (from, offset, expected) => {
    expect(clampOffset(boxes, from, offset)).toBe(expected);
  });
});

describe("dropIndex", () => {
  test.each([
    // La première ligne, de 40 px, descend : son bas doit franchir le milieu de la suivante.
    [0, 0, 0],
    [0, 50, 0],
    [0, 51, 1],
    [0, 131, 2],
    // La dernière remonte : son haut doit franchir le milieu de la précédente.
    [2, -50, 2],
    [2, -51, 1],
    [2, -121, 0],
    // La ligne du milieu va dans les deux sens.
    [1, -21, 0],
    [1, 31, 2],
  ])("pose la ligne %i, déplacée de %i px, à l'index %i", (from, offset, expected) => {
    expect(dropIndex(boxes, from, offset)).toBe(expected);
  });
});

describe("rowShift", () => {
  const shifts = (from: number, to: number) =>
    [0, 1, 2, 3].map((index) => rowShift(index, { from, to, offset: 12, height: 50 }));

  test("fait remonter les lignes dépassées vers le bas", () => {
    expect(shifts(0, 2)).toEqual([12, -50, -50, 0]);
  });

  test("fait descendre les lignes dépassées vers le haut", () => {
    expect(shifts(3, 1)).toEqual([0, 50, 50, 12]);
  });

  test("ne déplace que la ligne tenue tant qu'elle ne dépasse rien", () => {
    expect(shifts(1, 1)).toEqual([0, 12, 0, 0]);
  });
});

describe("edgeScrollStep", () => {
  test.each([
    ["à peine dans la zone du haut", 95, 300, -SCROLL_STEP_PX],
    ["à peine dans la zone du bas", 657, 400, SCROLL_STEP_PX],
    ["à mi-zone du haut", 48, 300, -20],
    ["à mi-zone du bas", 728, 400, 20],
    ["contre le bord haut", 0, 300, -MAX_SCROLL_STEP_PX],
    ["contre le bord bas", 800, 400, MAX_SCROLL_STEP_PX],
    ["au-delà de l'écran", -50, 300, -MAX_SCROLL_STEP_PX],
    ["au milieu de l'écran", 400, 300, 0],
    ["saisie près du haut, sans bouger", 40, 40, 0],
    ["saisie près du bas, sans bouger", 700, 700, 0],
    ["près du haut mais en redescendant", 60, 40, 0],
    ["près du bas mais en remontant", 690, 700, 0],
  ])("%s", (_case, pointerY, startY, expected) => {
    expect(edgeScrollStep(pointerY, startY, 800)).toBe(expected);
  });
});
