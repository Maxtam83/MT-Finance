"use client";

import { Dialog as DialogPrimitive } from "@base-ui/react/dialog";
import { ArrowLeft, X } from "lucide-react";
import type { ReactNode } from "react";
import { Button } from "@/components/atoms/button";

/** Fenêtre modale : le reste de la page est inactif tant qu'elle est ouverte. */
export const Dialog = DialogPrimitive.Root;
export const DialogTrigger = DialogPrimitive.Trigger;
export const DialogClose = DialogPrimitive.Close;

interface DialogContentProps {
  title: string;
  /** Précise sur quoi porte la fenêtre : la liste n'est plus visible derrière. */
  description?: string;
  children: ReactNode;
}

/**
 * Contenu de la fenêtre. Sur mobile, il occupe tout l'écran comme une nouvelle
 * page, avec « Retour » en tête. À partir de 768 px, c'est une fenêtre centrée,
 * fermable par sa croix, la touche Échap ou un clic à côté.
 */
export function DialogContent({ title, description, children }: DialogContentProps) {
  return (
    <DialogPrimitive.Portal>
      <DialogPrimitive.Backdrop className="fixed inset-0 z-40 bg-black/60 backdrop-blur-sm transition-opacity duration-200 data-ending-style:opacity-0 data-starting-style:opacity-0" />
      {/* Fond opaque : le texte de la page ne doit pas transparaître derrière un formulaire. */}
      <DialogPrimitive.Popup className="fixed inset-0 z-50 overflow-y-auto overscroll-contain bg-background pt-[env(safe-area-inset-top)] pb-[env(safe-area-inset-bottom)] text-foreground transition duration-200 outline-none data-ending-style:opacity-0 data-starting-style:opacity-0 md:inset-auto md:top-1/2 md:left-1/2 md:max-h-[calc(100dvh-3rem)] md:w-[calc(100%-2rem)] md:max-w-lg md:-translate-x-1/2 md:-translate-y-1/2 md:rounded-3xl md:border md:border-glass-border md:bg-popover md:py-0 md:text-popover-foreground md:shadow-card md:data-ending-style:scale-95 md:data-starting-style:scale-95">
        <div className="mx-auto flex w-full max-w-lg flex-col gap-5 px-4 pt-3 pb-8 md:p-6">
          <DialogPrimitive.Close
            render={<Button type="button" variant="ghost" size="lg" />}
            className="-ml-3 self-start px-3 text-brand md:hidden"
          >
            <ArrowLeft aria-hidden />
            Retour
          </DialogPrimitive.Close>
          <div className="flex items-start gap-3">
            <div className="min-w-0 flex-1">
              <DialogPrimitive.Title className="text-2xl font-extrabold tracking-tight md:text-xl md:font-semibold">
                {title}
              </DialogPrimitive.Title>
              {description ? (
                <DialogPrimitive.Description className="mt-2 text-sm wrap-anywhere text-muted-foreground md:mt-1">
                  {description}
                </DialogPrimitive.Description>
              ) : null}
            </div>
            <DialogPrimitive.Close
              render={<Button type="button" variant="ghost" size="icon-lg" aria-label="Fermer" />}
              className="hidden md:inline-flex"
            >
              <X />
            </DialogPrimitive.Close>
          </div>
          {children}
        </div>
      </DialogPrimitive.Popup>
    </DialogPrimitive.Portal>
  );
}
