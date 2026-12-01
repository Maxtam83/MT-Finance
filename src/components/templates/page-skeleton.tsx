import { Skeleton } from "@/components/atoms/skeleton";

/** Silhouette d'une page (titre, phrase puis blocs), affichée pendant son chargement. */
export function PageSkeleton() {
  return (
    <div role="status">
      <span className="sr-only">Chargement de la page…</span>
      <div aria-hidden>
        <div className="mb-8 flex flex-col gap-3 md:mb-10">
          <Skeleton className="h-9 w-48 md:h-10" />
          <Skeleton className="h-5 w-full max-w-md" />
        </div>
        <div className="flex flex-col gap-4">
          <Skeleton className="h-28 rounded-3xl" />
          <Skeleton className="h-64 rounded-3xl" />
        </div>
      </div>
    </div>
  );
}
