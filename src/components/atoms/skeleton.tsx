import { cn } from "cn";
import type { ComponentProps } from "react";

/** Forme grise qui tient la place d'un contenu en cours de chargement. */
export function Skeleton({ className, ...props }: ComponentProps<"div">) {
  return (
    <div
      data-slot="skeleton"
      className={cn("animate-pulse rounded-xl bg-muted motion-reduce:animate-none", className)}
      {...props}
    />
  );
}
