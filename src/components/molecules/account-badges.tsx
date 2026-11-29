import { Badge } from "@/components/atoms/badge";
import { getAccountScopeLabel } from "@/lib/accounts/labels";

interface AccountBadgesProps {
  scope: string;
  isActive: boolean;
  isShared: boolean;
  /** Rôle de la personne connectée sur ce compte. */
  isOwner: boolean;
}

/** Périmètre, partage et archivage d'un compte. */
export function AccountBadges({ scope, isActive, isShared, isOwner }: AccountBadgesProps) {
  return (
    <div className="flex flex-wrap gap-2">
      <Badge variant="secondary">{getAccountScopeLabel(scope)}</Badge>
      {isShared ? <Badge>Compte joint · {isOwner ? "Propriétaire" : "Membre"}</Badge> : null}
      {isActive ? null : <Badge variant="outline">Archivé</Badge>}
    </div>
  );
}
