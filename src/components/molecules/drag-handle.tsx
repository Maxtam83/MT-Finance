"use client";

import { GripVertical } from "lucide-react";
import { useRef } from "react";
import type { PointerEvent } from "react";
import { isMainPress } from "@/hooks/use-row-gestures";
import type { DragHandlers } from "@/hooks/use-row-gestures";

/**
 * Poignée du mode déplacement : la ligne suit le doigt dès qu'il se pose. Elle
 * n'est qu'un repère tactile : au clavier et au lecteur d'écran, le même
 * déplacement se fait avec les boutons « Monter » et « Descendre ».
 */
export function DragHandle({ drag }: { drag: DragHandlers }) {
  const pointer = useRef<number | null>(null);

  /** Saisit la ligne. */
  function onPointerDown(event: PointerEvent<HTMLElement>) {
    if (!isMainPress(event)) return;
    event.currentTarget.setPointerCapture?.(event.pointerId);
    pointer.current = event.pointerId;
    drag.start(event.clientY);
  }

  /** Fait suivre le doigt qui tient la poignée. */
  function onPointerMove(event: PointerEvent<HTMLElement>) {
    if (pointer.current === event.pointerId) drag.move(event.clientY);
  }

  /** Lâche la ligne, si c'est bien ce doigt qui la tenait. */
  function release(event: PointerEvent<HTMLElement>, apply: () => void) {
    if (pointer.current !== event.pointerId) return;
    pointer.current = null;
    apply();
  }

  return (
    <span
      aria-hidden
      data-slot="drag-handle"
      // `touch-none` : sur la poignée, le doigt déplace la ligne au lieu de faire défiler.
      className="absolute inset-y-0 right-0 z-[2] flex w-14 cursor-grab touch-none items-center justify-center text-muted-foreground select-none md:hidden"
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={(event) => release(event, drag.end)}
      onPointerCancel={(event) => release(event, drag.cancel)}
    >
      <GripVertical className="size-5" />
    </span>
  );
}
