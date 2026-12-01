/** Largeur à partir de laquelle l'interface d'ordinateur s'affiche (`md`). */
const DESKTOP_MIN_WIDTH = 768;
const RELOAD_FLAG = "mt-finance:viewport-reload";

/**
 * Sur un téléphone, la page doit avoir la largeur de l'écran. Au retour d'un site
 * externe (choix du compte Google dans la PWA), Chrome sur Android peut garder une
 * mise en page d'ordinateur jusqu'au rechargement : la page est alors rechargée.
 * Une seule tentative, pour ne pas boucler quand la version pour ordinateur est
 * demandée volontairement.
 */
export function restoreMobileViewport(): void {
  const isPhone = window.screen.width < DESKTOP_MIN_WIDTH;
  if (!isPhone || window.innerWidth < DESKTOP_MIN_WIDTH) {
    window.sessionStorage.removeItem(RELOAD_FLAG);
    return;
  }
  if (window.sessionStorage.getItem(RELOAD_FLAG)) return;
  window.sessionStorage.setItem(RELOAD_FLAG, "1");
  window.location.reload();
}
