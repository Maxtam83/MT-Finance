"use client";

import { ChevronRight, Trash2 } from "lucide-react";
import { useState } from "react";
import type { CSSProperties, ReactNode } from "react";
import { Button } from "@/components/atoms/button";
import { Dialog, DialogContent } from "@/components/atoms/dialog";
import { ConfirmForm } from "@/components/molecules/confirm-action";
import type { RemovalSettings } from "@/components/molecules/confirm-action";
import { DragHandle } from "@/components/molecules/drag-handle";
import type { RowReordering } from "@/hooks/use-drag-reorder";
import { useHistoryDialog } from "@/hooks/use-history-dialog";
import { useRowGestures } from "@/hooks/use-row-gestures";
import { cn } from "@/lib/utils";

interface GestureRowProps {
  /** Désignation courte : « la règle 2 », « le tag Courses ». */
  label: string;
  /** Rappel de l'élément visé, affiché en tête de ses écrans. */
  subject: string;
  editTitle: string;
  /** Formulaire de modification ; il reçoit de quoi refermer son écran. */
  editContent: (close: () => void) => ReactNode;
  /** Absent quand la ligne ne peut pas être supprimée : le glissement est alors inactif. */
  removal?: RemovalSettings;
  reordering?: RowReordering;
  /** Disposition du contenu de la ligne. */
  className: string;
  children: ReactNode;
}

/**
 * Ligne d'une liste. Sur mobile : la toucher ouvre sa modification, la glisser
 * vers la gauche découvre « Supprimer » et, si la liste s'ordonne, la maintenir
 * permet de la déplacer. À partir de 768 px, ces gestes disparaissent au profit
 * des boutons que le contenu affiche.
 */
export function GestureRow({
  label,
  subject,
  editTitle,
  editContent,
  removal,
  reordering,
  className,
  children,
}: GestureRowProps) {
  const screen = useHistoryDialog();
  // Un seul écran qui change de contenu : deux fenêtres empilées gêneraient « Retour ».
  const [view, setView] = useState<"edit" | "removal">("edit");
  const isMoving = reordering?.isActive ?? false;
  const shift = reordering?.shift ?? null;

  /** Ouvre l'écran de la ligne sur la vue demandée. */
  function openScreen(next: "edit" | "removal") {
    setView(next);
    screen.setOpen(true);
  }

  // Les refs sont sorties une à une : le reste se lit sans risque pendant le rendu.
  const { rowRef, surfaceRef, offset, isSwiping, close, surfaceHandlers } = useRowGestures({
    onTap: () => (isMoving ? reordering?.onSelect() : openScreen("edit")),
    holdDrag: reordering?.drag,
    canSwipe: !isMoving && removal !== undefined,
  });

  return (
    <li
      ref={rowRef}
      style={{ "--shift": `${shift ?? 0}px` } as CSSProperties}
      className={cn(
        "relative overflow-hidden",
        shift !== null && "max-md:translate-y-(--shift)",
        // Les voisines glissent pour céder la place ; la ligne tenue suit le doigt sans retard.
        shift !== null && !reordering?.isDragged && "max-md:transition-transform",
        // Le liseré distingue la ligne tenue, l'ombre se voyant peu en thème sombre.
        reordering?.isDragged &&
          "max-md:z-10 max-md:bg-popover max-md:shadow-card max-md:ring-2 max-md:ring-brand/50 max-md:ring-inset",
        isMoving && reordering?.isSelected && !reordering.isDragged && "max-md:bg-brand/10",
      )}
    >
      <div
        style={{ "--swipe": `${offset}px` } as CSSProperties}
        className={cn(
          "relative max-md:translate-x-(--swipe) max-md:pr-12 max-md:select-none",
          !isSwiping && "max-md:transition-transform",
          className,
        )}
      >
        {children}
        <button
          type="button"
          ref={surfaceRef}
          {...surfaceHandlers}
          aria-label={`${isMoving ? "Sélectionner" : "Ouvrir"} ${label}`}
          aria-pressed={isMoving ? reordering?.isSelected : undefined}
          // Le défilement vertical et le zoom restent au navigateur.
          className="absolute inset-0 z-[1] touch-pan-y touch-pinch-zoom outline-none select-none [-webkit-touch-callout:none] focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:ring-inset md:hidden"
        />
        {reordering && isMoving ? (
          <DragHandle drag={reordering.drag} />
        ) : (
          <ChevronRight
            aria-hidden
            className="pointer-events-none absolute top-1/2 right-3 size-5 -translate-y-1/2 text-muted-foreground md:hidden"
          />
        )}
      </div>
      {offset < 0 ? (
        <button
          type="button"
          onClick={() => {
            close();
            openScreen("removal");
          }}
          style={{ width: -offset }}
          // Rouge plein et texte blanc, lisibles dans les deux thèmes.
          className={cn(
            "absolute inset-y-0 right-0 flex flex-col items-center justify-center gap-1 overflow-hidden bg-red-700 text-xs font-semibold whitespace-nowrap text-white md:hidden",
            !isSwiping && "transition-[width]",
          )}
        >
          <Trash2 aria-hidden className="size-5 shrink-0" />
          Supprimer
        </button>
      ) : null}
      <Dialog open={screen.isOpen} onOpenChange={screen.setOpen}>
        <DialogContent
          title={view === "removal" && removal ? removal.title : editTitle}
          description={subject}
        >
          {view === "removal" && removal ? (
            <ConfirmForm {...removal} onDone={screen.close} />
          ) : (
            <>
              {editContent(screen.close)}
              {/* La suppression reste possible sans le geste, au clavier comme au lecteur d'écran. */}
              {removal ? (
                <Button
                  type="button"
                  variant="destructive"
                  size="lg"
                  className="w-full"
                  onClick={() => setView("removal")}
                >
                  <Trash2 aria-hidden />
                  {removal.title}
                </Button>
              ) : null}
            </>
          )}
        </DialogContent>
      </Dialog>
    </li>
  );
}
