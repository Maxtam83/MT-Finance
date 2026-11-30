"use client";

import { createContext, useCallback, useContext, useEffect, useState } from "react";
import type { ReactNode } from "react";
import type { ActionState } from "@/actions/action-state";
import { ToastMessage } from "@/components/molecules/toast-message";

export const FEEDBACK_DURATION_MS = 8000;

/** Sans fournisseur, annoncer un message est sans effet. */
const NotifyContext = createContext<(message: string) => void>(() => {});

/**
 * Affiche les confirmations au niveau de la page : elles restent visibles même
 * quand le formulaire ou la ligne qui les a produites disparaît.
 */
export function FeedbackProvider({ children }: Readonly<{ children: ReactNode }>) {
  // L'identifiant relance le délai quand le même message revient.
  const [toast, setToast] = useState<{ id: number; message: string } | null>(null);

  const notify = useCallback((message: string) => {
    setToast((previous) => ({ id: (previous?.id ?? 0) + 1, message }));
  }, []);

  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(null), FEEDBACK_DURATION_MS);
    return () => clearTimeout(timer);
  }, [toast]);

  return (
    <NotifyContext value={notify}>
      {children}
      <ToastMessage message={toast?.message ?? null} onClose={() => setToast(null)} />
    </NotifyContext>
  );
}

/** Affiche une confirmation au niveau de la page, hors de toute action de formulaire. */
export function useNotify(): (message: string) => void {
  return useContext(NotifyContext);
}

export type FormServerAction = (previous: ActionState, formData: FormData) => Promise<ActionState>;

/**
 * Enveloppe une action : sa réussite est annoncée au niveau de la page, puis
 * `onSuccess` est appelé. Un échec reste affiché près du formulaire.
 */
export function useNotifyingAction(
  action: FormServerAction,
  onSuccess?: () => void,
): FormServerAction {
  const notify = useContext(NotifyContext);

  return async (previous, formData) => {
    const result = await action(previous, formData);
    if (result.status === "success") {
      notify(result.message);
      onSuccess?.();
    }
    return result;
  };
}
