import { formatDate } from "@/lib/format";
import type { AccountSummary } from "@/lib/joint-accounts/queries";

/** Avec qui un compte est partagé, ou à qui une demande a été envoyée. */
export function AccountSharingInfo({ account }: { account: AccountSummary }) {
  const { isOwner, joint, pendingRequest } = account;

  if (joint) {
    return (
      <p className="text-sm wrap-anywhere text-muted-foreground">
        Compte joint avec {joint.sharedWith}. Vous en êtes {isOwner ? "propriétaire" : "membre"}.
        Référent des tags : {joint.tagOwner}.
      </p>
    );
  }
  if (!pendingRequest) return null;

  return (
    <p className="text-sm wrap-anywhere text-muted-foreground">
      Demande de partage envoyée à {pendingRequest.inviteeEmail}, en attente de sa validation jusqu&apos;au{" "}
      {formatDate(pendingRequest.expiresAt)}.
    </p>
  );
}
