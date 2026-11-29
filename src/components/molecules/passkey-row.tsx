import { RemovePasskeyButton } from "@/components/molecules/remove-passkey-button";
import type { PasskeySummary } from "@/lib/auth/passkeys";
import { formatDateTime } from "@/lib/format";

/** Ligne d'une passkey : de quoi la reconnaître avant de la supprimer. */
export function PasskeyRow({ id, name, createdAt, backedUp }: PasskeySummary) {
  const title = name?.trim() || "Passkey";
  const added = createdAt ? `Ajoutée le ${formatDateTime(createdAt)}` : "Date d'ajout inconnue";

  return (
    <li className="flex flex-wrap items-center gap-2 px-3 py-2">
      <div className="min-w-0 flex-1">
        <p className="truncate font-medium" title={title}>
          {title}
        </p>
        <p className="text-xs text-muted-foreground">{added}</p>
        <p className="text-xs text-muted-foreground">
          {backedUp ? "Synchronisée entre appareils" : "Non synchronisée"}
        </p>
      </div>
      {/* Le nom accessible précise la date : plusieurs passkeys peuvent porter le même nom. */}
      <RemovePasskeyButton id={id} label={`${title} (${added.toLocaleLowerCase("fr-FR")})`} />
    </li>
  );
}
