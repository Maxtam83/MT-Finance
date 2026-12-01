import { PageSkeleton } from "@/components/templates/page-skeleton";

/**
 * Affiché dès le clic vers une autre page protégée, pendant que le serveur la
 * prépare. La navigation reste en place.
 */
export default function Loading() {
  return <PageSkeleton />;
}
