import { CopyButton } from "@/components/molecules/copy-button";

/** Identifiant unique d'un compte, avec sa copie en un clic. Il n'est pas secret. */
export function AccountIdField({ accountId, accountName }: { accountId: string; accountName: string }) {
  return (
    <div className="w-full">
      <p className="text-xs text-muted-foreground">Identifiant du compte</p>
      <div className="flex flex-wrap items-center gap-1">
        <code className="min-w-0 rounded-lg bg-field px-2 py-1 text-xs break-all select-all">
          {accountId}
        </code>
        <CopyButton value={accountId} label={`Copier l'identifiant de ${accountName}`} />
      </div>
    </div>
  );
}
