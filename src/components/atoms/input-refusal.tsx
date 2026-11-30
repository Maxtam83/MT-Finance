/**
 * Explique, sous un champ, pourquoi une saisie n'a pas été écrite. La région
 * reste dans la page pour que les lecteurs d'écran annoncent le message.
 */
export function InputRefusal({ id, message }: { id: string; message: string | null }) {
  return (
    <p id={id} aria-live="polite" className="text-sm text-destructive empty:sr-only">
      {message}
    </p>
  );
}
