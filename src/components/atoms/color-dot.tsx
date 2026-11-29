/** Pastille de la couleur d'un tag. Décorative : le nom du tag l'accompagne toujours. */
export function ColorDot({ color }: { color: string }) {
  return (
    <span
      aria-hidden
      data-slot="color-dot"
      className="inline-block size-3 shrink-0 rounded-full border border-foreground/20"
      // La couleur est choisie par la personne : elle ne peut pas être une classe.
      style={{ backgroundColor: color }}
    />
  );
}
