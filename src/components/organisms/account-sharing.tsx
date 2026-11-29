import { Badge } from "@/components/atoms/badge";
import { CancelRequestButton } from "@/components/molecules/cancel-request-button";
import { EndSharingButton } from "@/components/molecules/end-sharing-button";
import { InfoList } from "@/components/molecules/info-list";
import { ShareAccountButton } from "@/components/organisms/share-account-button";
import { formatDate } from "@/lib/format";
import type { AccountSummary } from "@/lib/joint-accounts/queries";

/** État du partage d'un compte, et les actions permises à la personne connectée. */
export function AccountSharing({ account }: { account: AccountSummary }) {
  const { id, isOwner, isActive, joint, pendingRequest } = account;

  if (joint) {
    return (
      <>
        <InfoList
          items={[
            { term: "Partagé avec", value: joint.sharedWith },
            { term: "Référent des tags", value: joint.tagOwner },
          ]}
        />
        <EndSharingButton
          accountId={id}
          accountName={account.name}
          isOwner={isOwner}
          sharedWith={joint.sharedWith}
        />
      </>
    );
  }

  if (pendingRequest) {
    return (
      <>
        <Badge variant="outline">En attente de validation</Badge>
        <p className="text-muted-foreground">
          Demande envoyée à {pendingRequest.inviteeEmail}. Le compte ne sera partagé qu&apos;après sa
          validation. Elle expire le {formatDate(pendingRequest.expiresAt)}.
        </p>
        <CancelRequestButton
          requestId={pendingRequest.id}
          inviteeEmail={pendingRequest.inviteeEmail}
        />
      </>
    );
  }

  // Un compte archivé ne se partage pas.
  if (!isOwner || !isActive) return null;

  return <ShareAccountButton accountId={id} accountName={account.name} />;
}
