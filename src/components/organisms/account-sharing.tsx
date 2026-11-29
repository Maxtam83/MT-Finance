import { Badge } from "@/components/atoms/badge";
import { CancelRequestButton } from "@/components/molecules/cancel-request-button";
import { EndSharingButton } from "@/components/molecules/end-sharing-button";
import { InfoList } from "@/components/molecules/info-list";
import { ShareAccountForm } from "@/components/organisms/share-account-form";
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
        <EndSharingButton accountId={id} isOwner={isOwner} sharedWith={joint.sharedWith} />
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
        <CancelRequestButton requestId={pendingRequest.id} />
      </>
    );
  }

  // Un compte archivé ne se partage pas.
  if (!isOwner || !isActive) return null;

  return (
    <details className="w-full">
      <summary className="cursor-pointer font-medium text-brand">Transformer en compte joint</summary>
      <div className="mt-4">
        <ShareAccountForm accountId={id} />
      </div>
    </details>
  );
}
