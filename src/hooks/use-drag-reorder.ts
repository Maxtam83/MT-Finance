"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { DragHandlers } from "@/hooks/use-row-gestures";
import { clampOffset, dropIndex, edgeScrollStep } from "@/lib/reorder";
import type { DragPosition, RowBox } from "@/lib/reorder";

/** État affiché pendant qu'une ligne est saisie. */
export interface ActiveDrag extends DragPosition {
  id: string;
}

/** Ce qu'une liste dit à l'une de ses lignes déplaçables. */
export interface RowReordering {
  /** Mode déplacement : toucher sélectionne, la poignée apparaît. */
  isActive: boolean;
  isSelected: boolean;
  /** La ligne est tenue par le doigt. */
  isDragged: boolean;
  /** Décalage vertical pendant un déplacement ; `null` quand rien n'est tenu. */
  shift: number | null;
  onSelect: () => void;
  drag: DragHandlers;
}

/** Mesures prises au moment de la saisie, et dernière position du doigt. */
interface DragSession {
  id: string;
  from: number;
  to: number;
  boxes: RowBox[];
  /** Position du doigt à la saisie, à l'écran. */
  startY: number;
  /** Même position, depuis le haut du document : elle survit au défilement. */
  startPageY: number;
  pointerY: number;
}

/**
 * Déplacement d'une ligne en suivant le doigt. La liste n'est réellement
 * réordonnée qu'au lâcher, par `onMove`, avec le nouveau rang compté à partir de 1.
 */
export function useDragReorder(onMove: (id: string, rank: number) => void) {
  const listRef = useRef<HTMLOListElement>(null);
  const session = useRef<DragSession | null>(null);
  const [drag, setDrag] = useState<ActiveDrag | null>(null);

  /** Recalcule la place visée d'après la position du doigt à l'écran. */
  const update = useCallback((pointerY: number) => {
    const current = session.current;
    if (!current) return;
    const { id, from, boxes, startPageY } = current;
    const offset = clampOffset(boxes, from, pointerY + window.scrollY - startPageY);
    current.pointerY = pointerY;
    current.to = dropIndex(boxes, from, offset);
    setDrag({ id, from, to: current.to, offset, height: boxes[from]!.height });
  }, []);

  /** Saisit une ligne : les places de toutes les lignes sont mesurées une fois. */
  const start = useCallback(
    (id: string, from: number, pointerY: number) => {
      const boxes = Array.from(listRef.current!.children, (row) => {
        const { top, height } = row.getBoundingClientRect();
        return { top: top + window.scrollY, height };
      });
      const startPageY = pointerY + window.scrollY;
      session.current = { id, from, to: from, boxes, startY: pointerY, startPageY, pointerY };
      update(pointerY);
    },
    [update],
  );

  /** Lâche la ligne sans rien changer. */
  const cancel = useCallback(() => {
    session.current = null;
    setDrag(null);
  }, []);

  /** Pose la ligne à la place visée. */
  const finish = useCallback(() => {
    const current = session.current;
    cancel();
    if (current && current.to !== current.from) onMove(current.id, current.to + 1);
  }, [cancel, onMove]);

  const isDragging = drag !== null;
  useEffect(() => {
    if (!isDragging) return;
    /** La molette fait défiler sans bouger la souris : la place visée est recalculée. */
    function followScroll() {
      const current = session.current;
      if (current) update(current.pointerY);
    }
    window.addEventListener("scroll", followScroll, { passive: true });
    // Doigt immobile près d'un bord : la page continue de défiler, image par image.
    let frame = requestAnimationFrame(function scrollNearEdge() {
      const current = session.current;
      if (current) {
        const step = edgeScrollStep(current.pointerY, current.startY, window.innerHeight);
        if (step !== 0) {
          window.scrollBy(0, step);
          update(current.pointerY);
        }
      }
      frame = requestAnimationFrame(scrollNearEdge);
    });
    return () => {
      window.removeEventListener("scroll", followScroll);
      cancelAnimationFrame(frame);
    };
  }, [isDragging, update]);

  return { listRef, drag, start, update, finish, cancel };
}
