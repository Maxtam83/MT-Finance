import { KeyRound } from "lucide-react";
import { Card, CardContent } from "@/components/atoms/card";
import { AddPasskeyButton } from "@/components/molecules/add-passkey-button";
import { CardHeading } from "@/components/molecules/card-heading";
import { PasskeyRow } from "@/components/molecules/passkey-row";
import type { PasskeySummary } from "@/lib/auth/passkeys";

/** Passkeys de la personne connectée : liste, suppression et ajout. */
export function PasskeyCard({ passkeys }: { passkeys: readonly PasskeySummary[] }) {
  return (
    <Card>
      <CardHeading
        icon={<KeyRound />}
        title="Passkeys"
        description={
          passkeys.length === 0
            ? "Aucune passkey enregistrée. Ajoutez-en une pour vous connecter sans OAuth."
            : `Passkeys enregistrées : ${passkeys.length}.`
        }
      />
      <CardContent className="flex flex-col gap-4">
        {passkeys.length > 0 ? (
          <ul className="divide-y divide-glass-border overflow-hidden rounded-2xl border border-glass-border bg-field">
            {passkeys.map((passkey) => (
              <PasskeyRow key={passkey.id} {...passkey} />
            ))}
          </ul>
        ) : null}
        <AddPasskeyButton />
      </CardContent>
    </Card>
  );
}
