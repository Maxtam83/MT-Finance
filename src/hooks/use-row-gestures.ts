"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { MouseEvent, PointerEvent } from "react";

/** Durée à partir de laquelle un appui immobile compte comme maintenu. */
export const HOLD_DELAY_MS = 450;
/** Mouvement toléré pendant un toucher ; au-delà, c'est un glissement. */
export const MOVE_TOLERANCE_PX = 8;
/** Largeur du bouton découvert par un glissement vers la gauche. */
export const REVEAL_WIDTH_PX = 96;
/** Brève vibration qui signale la prise en compte de l'appui maintenu. */
const HOLD_VIBRATION_MS = 30;

/** Suivi du doigt pendant le déplacement vertical d'une ligne. */
export interface DragHandlers {
  start: (pointerY: number) => void;
  move: (pointerY: number) => void;
  end: () => void;
  cancel: () => void;
}

/** Appui en cours : il reste « indécis » tant qu'il n'a ni bougé ni duré. */
interface Press {
  pointerId: number;
  startX: number;
  startY: number;
  startOffset: number;
  kind: "pending" | "swipe" | "hold" | "scroll";
  timer?: ReturnType<typeof setTimeout>;
}

/** Décalage du contenu, entre sa place et le bouton entièrement découvert. */
function swipeOffset({ startOffset, startX }: Press, pointerX: number): number {
  return Math.min(0, Math.max(-REVEAL_WIDTH_PX, startOffset + pointerX - startX));
}

/** Indique si un appui du bouton principal commence, sans second doigt. */
export function isMainPress({ isPrimary, button }: PointerEvent): boolean {
  return isPrimary && button === 0;
}

interface RowGestureOptions {
  /** Toucher simple. */
  onTap: () => void;
  /** Appui maintenu : la ligne est saisie et suit le doigt. */
  holdDrag?: DragHandlers;
  /** Faux quand le glissement vers la gauche n'a pas de sens. */
  canSwipe: boolean;
}

/**
 * Gestes d'une ligne tactile : toucher, appui maintenu et glissement vers la
 * gauche. Le défilement vertical reste au navigateur (`touch-action: pan-y`).
 */
export function useRowGestures({ onTap, holdDrag, canSwipe }: RowGestureOptions) {
  const rowRef = useRef<HTMLLIElement>(null);
  const press = useRef<Press | null>(null);
  const ignoresClick = useRef(false);
  const [swipe, setSwipe] = useState(0);
  const [isSwiping, setSwiping] = useState(false);
  const offset = canSwipe ? swipe : 0;
  const isRevealed = offset !== 0 && !isSwiping;

  /** Remet le contenu à sa place. */
  const close = useCallback(() => setSwipe(0), []);

  useEffect(() => {
    if (!isRevealed) return;
    /** Toucher ailleurs referme la ligne : une seule reste ouverte à la fois. */
    function closeFromOutside(event: Event) {
      if (!rowRef.current!.contains(event.target as Node)) close();
    }
    document.addEventListener("pointerdown", closeFromOutside);
    return () => document.removeEventListener("pointerdown", closeFromOutside);
  }, [isRevealed, close]);

  useEffect(() => () => clearTimeout(press.current?.timer), []);

  /** Empêche la page de défiler pendant qu'un geste est suivi. */
  const surfaceRef = useCallback((node: HTMLButtonElement | null) => {
    // Une ref qui rend son nettoyage n'est jamais rappelée avec `null`.
    const surface = node!;
    /** Annule le défilement ; l'écouteur de React, passif, ne le permet pas. */
    function blockScroll(event: Event) {
      const kind = press.current?.kind;
      if (kind === "hold" || kind === "swipe") event.preventDefault();
    }
    // Posé avant tout toucher : Safari ignore un écouteur ajouté en cours de geste.
    surface.addEventListener("touchmove", blockScroll, { passive: false });
    return () => surface.removeEventListener("touchmove", blockScroll);
  }, []);

  /** Clôt l'appui suivi par ce doigt et le renvoie. */
  function takePress(pointerId: number): Press | null {
    const current = press.current;
    if (current?.pointerId !== pointerId) return null;
    clearTimeout(current.timer);
    press.current = null;
    setSwiping(false);
    return current;
  }

  /** Début d'un appui : le délai de l'appui maintenu démarre. */
  function onPointerDown(event: PointerEvent<HTMLElement>) {
    if (!isMainPress(event)) return;
    const { pointerId, clientX, clientY } = event;
    // La souris aussi doit rester suivie hors de la ligne.
    event.currentTarget.setPointerCapture?.(pointerId);
    clearTimeout(press.current?.timer);
    ignoresClick.current = false;

    const current: Press = {
      pointerId,
      startX: clientX,
      startY: clientY,
      startOffset: offset,
      kind: "pending",
    };
    if (holdDrag) {
      current.timer = setTimeout(() => {
        current.kind = "hold";
        ignoresClick.current = true;
        close();
        navigator.vibrate?.(HOLD_VIBRATION_MS);
        holdDrag.start(current.startY);
      }, HOLD_DELAY_MS);
    }
    press.current = current;
  }

  /** Mouvement du doigt : il décide de la nature du geste, puis le suit. */
  function onPointerMove(event: PointerEvent<HTMLElement>) {
    const current = press.current;
    if (current?.pointerId !== event.pointerId) return;
    if (current.kind === "hold") {
      holdDrag?.move(event.clientY);
      return;
    }
    if (current.kind === "pending") {
      const x = Math.abs(event.clientX - current.startX);
      const y = Math.abs(event.clientY - current.startY);
      if (Math.max(x, y) <= MOVE_TOLERANCE_PX) return;
      clearTimeout(current.timer);
      ignoresClick.current = true;
      current.kind = canSwipe && x > y ? "swipe" : "scroll";
      setSwiping(current.kind === "swipe");
    }
    if (current.kind === "swipe") setSwipe(swipeOffset(current, event.clientX));
  }

  /** Doigt levé : pose la ligne saisie, ou ouvre à moitié passée la ligne glissée. */
  function onPointerUp(event: PointerEvent<HTMLElement>) {
    const current = takePress(event.pointerId);
    if (current?.kind === "hold") holdDrag?.end();
    if (current?.kind === "swipe") {
      const isHalfway = swipeOffset(current, event.clientX) <= -REVEAL_WIDTH_PX / 2;
      setSwipe(isHalfway ? -REVEAL_WIDTH_PX : 0);
    }
  }

  /** Geste repris par le navigateur ou le système : rien n'est appliqué. */
  function onPointerCancel(event: PointerEvent<HTMLElement>) {
    const current = takePress(event.pointerId);
    if (current?.kind === "hold") holdDrag?.cancel();
    if (current?.kind === "swipe") setSwipe(current.startOffset);
  }

  /** Toucher simple, sauf s'il conclut un autre geste ou referme la ligne. */
  function onClick(event: MouseEvent) {
    // Le clavier (`detail` nul) n'est jamais pris pour la fin d'un geste.
    if (ignoresClick.current && event.detail > 0) return;
    if (offset !== 0) close();
    else onTap();
  }

  /** L'appui maintenu ne doit pas ouvrir le menu du navigateur. */
  function onContextMenu(event: MouseEvent) {
    event.preventDefault();
  }

  return {
    rowRef,
    surfaceRef,
    offset,
    isSwiping,
    close,
    surfaceHandlers: {
      onPointerDown,
      onPointerMove,
      onPointerUp,
      onPointerCancel,
      onClick,
      onContextMenu,
    },
  };
}
