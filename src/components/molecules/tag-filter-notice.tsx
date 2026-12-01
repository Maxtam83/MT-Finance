import { Info } from "lucide-react";
import { Button } from "@/components/atoms/button";

/** Rappelle qu'un filtre de tags est actif, et ce qu'il ne change pas. */
export function TagFilterNotice({ onReset }: { onReset: () => void }) {
  return (
    <div
      role="status"
      className="flex flex-wrap items-center gap-x-3 gap-y-1 rounded-2xl border border-brand/30 bg-brand/5 px-4 py-2 text-sm"
    >
      <Info aria-hidden className="size-4 shrink-0 text-brand" />
      <p className="min-w-0 flex-1 basis-60">
        Filtre de tags actif : les montants et les graphiques de flux ne comptent que les tags
        cochés. La courbe et le solde ne changent pas.
      </p>
      <Button type="button" variant="ghost" size="sm" className="text-brand" onClick={onReset}>
        Tous les tags
      </Button>
    </div>
  );
}
