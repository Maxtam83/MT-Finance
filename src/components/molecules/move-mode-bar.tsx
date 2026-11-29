import { ArrowDown, ArrowUp } from "lucide-react";
import { Button } from "@/components/atoms/button";

interface MoveModeBarProps {
  canMoveUp: boolean;
  canMoveDown: boolean;
  onUp: () => void;
  onDown: () => void;
  onDone: () => void;
}

/** Icône au-dessus du libellé, comme dans la navigation : le texte tient dès 320 px. */
const STEP_CLASSES = "h-12 min-w-0 flex-1 flex-col gap-0.5 rounded-2xl px-1 text-xs";

/**
 * Barre du mode déplacement, sur mobile. Elle prend la place de la navigation et
 * permet de déplacer la ligne sélectionnée sans avoir à la glisser.
 */
export function MoveModeBar({ canMoveUp, canMoveDown, onUp, onDown, onDone }: MoveModeBarProps) {
  return (
    <div
      role="group"
      data-slot="move-mode-bar"
      aria-label="Déplacement des règles"
      className="fixed inset-x-3 bottom-[calc(0.75rem+env(safe-area-inset-bottom))] z-30 flex gap-2 rounded-3xl border border-glass-border bg-popover p-2 shadow-card md:hidden"
    >
      <Button
        type="button"
        variant="outline"
        size="lg"
        className={STEP_CLASSES}
        disabled={!canMoveUp}
        onClick={onUp}
      >
        <ArrowUp aria-hidden />
        Monter
      </Button>
      <Button
        type="button"
        variant="outline"
        size="lg"
        className={STEP_CLASSES}
        disabled={!canMoveDown}
        onClick={onDown}
      >
        <ArrowDown aria-hidden />
        Descendre
      </Button>
      <Button type="button" size="lg" className="h-12 px-4" onClick={onDone}>
        Terminé
      </Button>
    </div>
  );
}
