import { CircleCheck, X } from "lucide-react";
import { Button } from "@/components/atoms/button";

/**
 * Confirmation flottante. La région reste dans la page pour que les lecteurs
 * d'écran annoncent chaque nouveau message.
 */
export function ToastMessage({
  message,
  onClose,
}: {
  message: string | null;
  onClose: () => void;
}) {
  return (
    // Sur mobile, le message se place au-dessus de la navigation et du bouton « + ».
    <div
      role="status"
      className="pointer-events-none fixed inset-x-3 bottom-[calc(10rem+env(safe-area-inset-bottom))] z-30 flex justify-center md:inset-x-auto md:right-6 md:bottom-6 md:[body:has([data-slot=move-mode-bar])_&]:bottom-28"
    >
      {message ? (
        <div className="glass pointer-events-auto flex max-w-md items-center gap-3 rounded-2xl py-2 pr-2 pl-4 text-sm shadow-card">
          <CircleCheck aria-hidden className="size-5 shrink-0 text-success" />
          <span>{message}</span>
          <Button variant="ghost" size="icon-lg" aria-label="Fermer le message" onClick={onClose}>
            <X />
          </Button>
        </div>
      ) : null}
    </div>
  );
}
