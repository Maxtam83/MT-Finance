"use client";

import { CircleCheck } from "lucide-react";
import Link from "next/link";
import { Button, buttonVariants } from "@/components/atoms/button";
import { quote } from "@/lib/format";
import type { ImportReport as Report } from "@/lib/import/preview";

interface ImportReportProps {
  report: Report;
  account: { id: string; name: string };
  onRestart: () => void;
}

/** Nombre suivi de la forme accordée : le singulier jusqu'à un. */
function agree(count: number, singular: string, plural: string): string {
  return `${count} ${count > 1 ? plural : singular}`;
}

/** Bilan d'un import enregistré. */
export function ImportReport({ report, account, onRestart }: ImportReportProps) {
  const { added, merged, duplicates } = report;

  return (
    <div className="glass flex max-w-xl flex-col gap-4 rounded-3xl p-6">
      <div className="flex items-center gap-2">
        <CircleCheck aria-hidden className="size-6 text-success" />
        <h2 className="text-2xl font-bold tracking-tight">Import terminé</h2>
      </div>
      <p className="text-sm text-muted-foreground">Sur le compte {quote(account.name)} :</p>
      <ul aria-label="Bilan" className="flex flex-col gap-1.5 text-base font-medium">
        <li>{agree(added, "nouvelle transaction ajoutée", "nouvelles transactions ajoutées")}</li>
        <li>
          {agree(
            merged,
            "saisie manuelle confirmée et fusionnée",
            "saisies manuelles confirmées et fusionnées",
          )}
        </li>
        <li>{agree(duplicates, "doublon de relevé ignoré", "doublons de relevé ignorés")}</li>
      </ul>
      <div className="flex flex-wrap gap-2">
        <Link href={`/comptes/${account.id}`} className={buttonVariants({ size: "lg" })}>
          Voir les opérations
        </Link>
        <Button type="button" size="lg" variant="ghost" onClick={onRestart}>
          Importer un autre relevé
        </Button>
      </div>
    </div>
  );
}
