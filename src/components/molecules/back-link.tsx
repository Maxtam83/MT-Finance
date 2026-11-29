import { ArrowLeft } from "lucide-react";
import Link from "next/link";

/** Retour à l'écran précédent, en tête d'un écran ouvert depuis une liste. */
export function BackLink({ href, label }: { href: string; label: string }) {
  return (
    <Link href={href} className="mb-4 inline-flex items-center gap-2 py-2 text-sm font-medium text-brand">
      <ArrowLeft aria-hidden className="size-4" />
      {label}
    </Link>
  );
}
