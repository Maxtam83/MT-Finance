import { useCallback, useEffect, useRef, useState } from "react";

/**
 * En quittant notre entrée, le navigateur reviendrait au défilement mémorisé à
 * l'ouverture : après un long déplacement, la page repartirait d'où l'on venait.
 * Le réglage vaut pour les deux entrées, et il est rétabli au retour.
 */
function keepScrollOnReturn(): void {
  window.history.scrollRestoration = "manual";
  window.addEventListener(
    "popstate",
    () => {
      window.history.scrollRestoration = "auto";
    },
    { once: true },
  );
}

/**
 * Ouverture d'une fenêtre reliée à l'historique : à l'ouverture, une entrée est
 * ajoutée sans changer d'adresse. Le bouton ou le geste « retour » referme alors
 * la fenêtre, au lieu de quitter la page.
 */
export function useHistoryDialog() {
  const [isOpen, setIsOpen] = useState(false);
  /** Adresse à l'ouverture tant que notre entrée est à retirer ; sinon `null`. */
  const openedAt = useRef<string | null>(null);

  /** Retire notre entrée, une seule fois, quelle que soit la façon de fermer. */
  const removeEntry = useCallback(() => {
    const address = openedAt.current;
    openedAt.current = null;
    // Si l'adresse a changé, une navigation a eu lieu : reculer l'annulerait.
    if (address === window.location.href) window.history.back();
  }, []);

  const setOpen = useCallback(
    (open: boolean) => {
      if (open) {
        // Avant l'ajout : l'entrée que l'on quitte doit porter le réglage.
        keepScrollOnReturn();
        // L'état courant est recopié : Next.js y garde de quoi restaurer la page.
        window.history.pushState({ ...window.history.state }, "");
        openedAt.current = window.location.href;
      } else {
        removeEntry();
      }
      setIsOpen(open);
    },
    [removeEntry],
  );

  const close = useCallback(() => setOpen(false), [setOpen]);

  useEffect(() => {
    /** Un retour arrière a quitté notre entrée : la fenêtre se ferme avec elle. */
    function onPopState() {
      if (openedAt.current === null) return;
      openedAt.current = null;
      setIsOpen(false);
    }

    window.addEventListener("popstate", onPopState);
    return () => {
      window.removeEventListener("popstate", onPopState);
      // L'élément qui portait la fenêtre peut disparaître, par exemple supprimé.
      removeEntry();
    };
  }, [removeEntry]);

  return { isOpen, setOpen, close };
}
