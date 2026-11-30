"use client";

import { FileDropzone } from "@/components/molecules/file-dropzone";
import { SelectField } from "@/components/molecules/select-field";
import { getAccountTypeLabel } from "@/lib/accounts/labels";
import { ACCEPTED_EXTENSIONS } from "@/lib/import/constants";
import type { ImportAccount } from "@/lib/import/queries";

interface ImportSourceProps {
  accounts: readonly ImportAccount[];
  accountId: string;
  isBusy: boolean;
  onAccountChange: (accountId: string) => void;
  onSelect: (files: File[]) => void;
}

/** Texte de la zone de dépôt selon ce qui reste à faire. */
function describeDrop(accountId: string, isBusy: boolean) {
  if (isBusy) return { label: "Lecture du relevé…", hint: "Quelques instants." };
  return {
    label: "Glissez votre relevé ici",
    hint: accountId
      ? "ou touchez pour le choisir : CSV, OFX ou QFX"
      : "Choisissez d'abord le compte.",
  };
}

/** Première étape : le compte qui reçoit le relevé, puis le fichier. */
export function ImportSource({
  accounts,
  accountId,
  isBusy,
  onAccountChange,
  onSelect,
}: ImportSourceProps) {
  return (
    <section aria-label="Source de l'import" className="flex max-w-xl flex-col gap-5">
      <SelectField
        id="import-account"
        label="Compte qui reçoit le relevé"
        // Aucun compte d'avance : le choix doit être voulu.
        options={[
          { value: "", label: "Choisissez un compte" },
          ...accounts.map(({ id, name, type, isShared }) => ({
            value: id,
            label: `${name} · ${getAccountTypeLabel(type)}${isShared ? " · joint" : ""}`,
          })),
        ]}
        value={accountId}
        disabled={isBusy}
        onChange={(event) => onAccountChange(event.target.value)}
        hint="PEA, PEE et cryptoactifs se tiennent à la main."
      />
      <FileDropzone
        id="import-file"
        accept={ACCEPTED_EXTENSIONS.join(",")}
        {...describeDrop(accountId, isBusy)}
        disabled={!accountId || isBusy}
        onSelect={onSelect}
      />
      <ul className="flex list-disc flex-col gap-1.5 pl-5 text-sm text-muted-foreground">
        <li>
          Le fichier est lu sur votre appareil et n&apos;est pas envoyé : seules ses opérations le
          sont. Rien n&apos;est enregistré avant votre validation.
        </li>
        <li>
          CSV de BoursoBank, La Banque Postale, Revolut et Société Générale, ou fichiers OFX et QFX.
        </li>
        <li>
          Gardez le même format pour un même compte et exportez des journées entières : c&apos;est
          ce qui évite les doublons d&apos;un import à l&apos;autre.
        </li>
      </ul>
    </section>
  );
}
