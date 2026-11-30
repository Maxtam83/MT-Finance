/* Calculs du déplacement d'une ligne dans une liste, sans accès à la page. */

/** Hauteur à partir du haut de l'écran sous laquelle la page défile vers le haut. */
const TOP_SCROLL_ZONE_PX = 96;
/** Même zone en bas, plus haute : la barre de déplacement l'occupe en partie. */
const BOTTOM_SCROLL_ZONE_PX = 144;
/** Défilement par image à l'entrée d'une zone, puis au bord de l'écran. */
export const SCROLL_STEP_PX = 8;
export const MAX_SCROLL_STEP_PX = 32;

/** Place d'une ligne, mesurée depuis le haut du document. */
export interface RowBox {
  top: number;
  height: number;
}

/** Copie de la liste dans laquelle l'élément désigné occupe l'index voulu. */
export function moveToIndex<T extends { id: string }>(
  items: readonly T[],
  id: string,
  index: number,
): T[] {
  const moved = items.find((item) => item.id === id);
  const ordered = items.filter((item) => item.id !== id);
  if (moved) ordered.splice(index, 0, moved);
  return ordered;
}

/** Limite le déplacement de la ligne saisie aux bords de la liste. */
export function clampOffset(boxes: readonly RowBox[], from: number, offset: number): number {
  const dragged = boxes[from]!;
  const first = boxes[0]!;
  const last = boxes[boxes.length - 1]!;
  const lowest = last.top + last.height - (dragged.top + dragged.height);
  return Math.min(lowest, Math.max(first.top - dragged.top, offset));
}

/**
 * Index où la ligne saisie se poserait. Une voisine est dépassée quand le bord
 * qui avance franchit son milieu, même si les lignes n'ont pas la même hauteur.
 */
export function dropIndex(boxes: readonly RowBox[], from: number, offset: number): number {
  const dragged = boxes[from]!;
  const direction = offset < 0 ? -1 : 1;
  const edge = dragged.top + offset + (direction > 0 ? dragged.height : 0);

  let target = from;
  for (let index = from + direction; boxes[index]; index += direction) {
    const middle = boxes[index]!.top + boxes[index]!.height / 2;
    if ((edge - middle) * direction <= 0) break;
    target = index;
  }
  return target;
}

/** Déplacement en cours : ligne saisie, place visée et hauteur de la ligne saisie. */
export interface DragPosition {
  from: number;
  to: number;
  offset: number;
  height: number;
}

/** Décalage vertical d'une ligne : la saisie suit le doigt, les dépassées lui cèdent la place. */
export function rowShift(index: number, { from, to, offset, height }: DragPosition): number {
  if (index === from) return offset;
  if (index > from && index <= to) return -height;
  if (index < from && index >= to) return height;
  return 0;
}

/** Pas de défilement, d'autant plus grand que le pointeur est proche du bord. */
function scrollSpeed(distanceToEdge: number, zone: number): number {
  const depth = Math.min(1, (zone - distanceToEdge) / zone);
  return Math.round(SCROLL_STEP_PX + (MAX_SCROLL_STEP_PX - SCROLL_STEP_PX) * depth);
}

/**
 * Défilement automatique près d'un bord. Il ne démarre que si le doigt est allé
 * vers ce bord : saisir une ligne déjà proche du bord ne fait rien défiler.
 */
export function edgeScrollStep(pointerY: number, startY: number, viewportHeight: number): number {
  if (pointerY < startY && pointerY < TOP_SCROLL_ZONE_PX) {
    return -scrollSpeed(pointerY, TOP_SCROLL_ZONE_PX);
  }
  if (pointerY > startY && pointerY > viewportHeight - BOTTOM_SCROLL_ZONE_PX) {
    return scrollSpeed(viewportHeight - pointerY, BOTTOM_SCROLL_ZONE_PX);
  }
  return 0;
}
