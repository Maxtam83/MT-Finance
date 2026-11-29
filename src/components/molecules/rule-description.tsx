import { Badge } from "@/components/atoms/badge";
import { TagChip } from "@/components/molecules/tag-chip";
import type { RuleStatus, RuleSummary } from "@/lib/rules/queries";

/** Explication affichée quand une règle n'agit pas. */
const STATUS_NOTES: Record<Exclude<RuleStatus, "active">, { badge: string; detail: string }> = {
  inactive: {
    badge: "Inactive",
    detail: "Compte joint : seules les règles du référent s'y appliquent.",
  },
  empty: { badge: "Sans effet", detail: "Choisissez un tag ou un libellé, ou supprimez-la." },
  unreadable: { badge: "Illisible", detail: "Son mot-clé ne peut plus être déchiffré." },
};

/** Ce qu'une règle reconnaît, où elle agit et ce qu'elle fait. */
export function RuleDescription({ rule }: { rule: RuleSummary }) {
  const { pattern, replacementLabel, accountId, accountName, tag, status } = rule;
  const note = status === "active" ? null : STATUS_NOTES[status];

  return (
    <div className="flex min-w-0 flex-col items-start gap-1">
      <p className="font-medium break-words">
        {pattern === null ? "Règle illisible" : `Contient « ${pattern} »`}
      </p>
      <p className="text-xs text-muted-foreground">
        {accountId === null ? "Tous les comptes" : (accountName ?? "Compte non accessible")}
      </p>
      {tag ? <TagChip name={tag.name} color={tag.color} /> : null}
      {replacementLabel === null ? null : (
        <p className="text-xs break-words">Libellé remplacé par « {replacementLabel} »</p>
      )}
      {note ? (
        <p className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
          <Badge variant="outline">{note.badge}</Badge>
          {note.detail}
        </p>
      ) : null}
    </div>
  );
}
