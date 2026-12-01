import type { ComponentProps } from "react";
import { cn } from "@/lib/utils";

/** Rangée de boutons en pilule dont un seul est actif à la fois. */
export function SegmentGroup({
  label,
  className,
  ...props
}: ComponentProps<"div"> & { label: string }) {
  return (
    <div
      role="group"
      aria-label={label}
      className={cn("flex w-full gap-1 rounded-full bg-segment-track p-1 md:w-fit", className)}
      {...props}
    />
  );
}

/** Une position de la rangée ; l'état actif est aussi annoncé aux lecteurs d'écran. */
export function SegmentButton({
  isActive,
  className,
  ...props
}: ComponentProps<"button"> & { isActive: boolean }) {
  return (
    <button
      type="button"
      aria-pressed={isActive}
      className={cn(
        // Marges réduites sur les petits écrans : cinq périodes doivent y tenir.
        "min-h-9 flex-1 rounded-full px-1.5 py-1.5 text-sm font-medium whitespace-nowrap transition-colors outline-none focus-visible:ring-3 focus-visible:ring-ring/50 sm:px-3 md:flex-none md:px-3.5",
        // La position choisie ressort par sa pastille, sans couleur d'accent.
        isActive
          ? "bg-segment-active text-foreground shadow-sm"
          : "text-muted-foreground hover:text-foreground",
        className,
      )}
      {...props}
    />
  );
}
