import { RemovePasskeyButton } from "@/components/molecules/remove-passkey-button";
import { RenamePasskeyForm } from "@/components/molecules/rename-passkey-form";
import type { PasskeySummary } from "@/lib/auth/passkeys";
import { formatDateTime } from "@/lib/format";

/** Ligne d'une passkey : de quoi la reconnaître avant de la supprimer. */
export function PasskeyRow({ id, name, provider, createdAt, backedUp }: PasskeySummary) {
  // Sans nom, le gestionnaire reconnu distingue déjà la passkey.
  const title = name?.trim() || provider || "Passkey";
  const added = createdAt ? `Ajoutée le ${formatDateTime(createdAt)}` : "Date d'ajout inconnue";
  // Le nom accessible précise la date : plusieurs passkeys peuvent porter le même nom.
  const label = `${title} (${added.toLocaleLowerCase("fr-FR")})`;

  return (
    <li className="flex flex-wrap items-center gap-2 px-3 py-2">
      {/* La largeur minimale renvoie les boutons à la ligne plutôt que d'écraser le texte. */}
      <div className="min-w-40 flex-1">
        <p className="font-medium break-words">{title}</p>
        {provider && provider !== title ? (
          <p className="text-xs text-muted-foreground">Gestionnaire : {provider}</p>
        ) : null}
        <p className="text-xs text-muted-foreground">{added}</p>
        <p className="text-xs text-muted-foreground">
          {backedUp ? "Synchronisée entre appareils" : "Non synchronisée"}
        </p>
      </div>
      <div className="ml-auto flex max-w-full flex-wrap items-center justify-end has-[form]:w-full">
        <RenamePasskeyForm id={id} currentName={title} label={label} />
        <RemovePasskeyButton id={id} label={label} />
      </div>
    </li>
  );
}
