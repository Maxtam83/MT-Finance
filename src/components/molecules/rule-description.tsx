import { ArrowLeftRight, CaseSensitive, Info, Wallet } from "lucide-react";
import type { ReactNode } from "react";
import { ColorDot } from "@/components/atoms/color-dot";
import { splitPatterns } from "@/lib/rules/patterns";
import type { RuleStatus, RuleSummary } from "@/lib/rules/queries";

/** Explication affichée quand une règle n'agit pas. */
const STATUS_NOTES: Record<Exclude<RuleStatus, "active">, string> = {
  inactive: "Inactive : sur ce compte joint, seules les règles du référent s'appliquent.",
  empty: "Sans effet : ajoutez un tag, un libellé ou le virement interne, ou supprimez cette règle.",
  unreadable: "Illisible : ses mots-clés ne peuvent plus être déchiffrés.",
};

/** Un élément de la ligne de détail : son repère visuel, puis sa valeur. */
function RuleDetail({
  icon,
  label,
  children,
}: {
  icon: ReactNode;
  /** Nature de la valeur, annoncée aux lecteurs d'écran à la place du repère. */
  label: string;
  children: ReactNode;
}) {
  return (
    <span className="inline-flex min-w-0 items-start gap-1.5">
      {/* Haut d'une ligne de texte : le repère reste sur la première, même si la valeur en prend deux. */}
      <span className="flex h-5 shrink-0 items-center">{icon}</span>
      <span className="min-w-0 wrap-anywhere">
        <span className="sr-only">{label} : </span>
        {children}
      </span>
    </span>
  );
}

/**
 * Une règle en deux niveaux : le mot-clé en titre, puis ce qu'elle fait, dans un
 * seul style. Le compte n'est indiqué que si la règle en vise un.
 */
export function RuleDescription({ rule }: { rule: RuleSummary }) {
  const { pattern, replacementLabel, accountId, accountName, tag, isTransfer, status } = rule;
  const keywords = pattern === null ? [] : splitPatterns(pattern);
  const hasDetails = tag !== null || replacementLabel !== null || isTransfer || accountId !== null;

  return (
    <div className="flex min-w-0 flex-col gap-1">
      <p className="text-base font-semibold wrap-anywhere">
        {pattern === null ? (
          "Règle illisible"
        ) : (
          <>
            <span className="sr-only">{keywords.length > 1 ? "Mots-clés" : "Mot-clé"} : </span>
            {keywords.join(" · ")}
          </>
        )}
      </p>
      {hasDetails ? (
        <p className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-muted-foreground">
          {tag ? (
            <RuleDetail icon={<ColorDot color={tag.color} />} label="Tag">
              {tag.name}
            </RuleDetail>
          ) : null}
          {replacementLabel === null ? null : (
            <RuleDetail
              icon={<CaseSensitive aria-hidden className="size-4 shrink-0" />}
              label="Nouveau libellé"
            >
              {replacementLabel}
            </RuleDetail>
          )}
          {isTransfer ? (
            <RuleDetail
              icon={<ArrowLeftRight aria-hidden className="size-3.5 shrink-0" />}
              label="Type"
            >
              Virement interne
            </RuleDetail>
          ) : null}
          {accountId === null ? null : (
            <RuleDetail icon={<Wallet aria-hidden className="size-3.5 shrink-0" />} label="Compte">
              {accountName ?? "Compte non accessible"}
            </RuleDetail>
          )}
        </p>
      ) : null}
      {status === "active" ? null : (
        <p className="flex items-start gap-1.5 text-sm text-muted-foreground">
          <Info aria-hidden className="mt-0.5 size-3.5 shrink-0" />
          {STATUS_NOTES[status]}
        </p>
      )}
    </div>
  );
}
