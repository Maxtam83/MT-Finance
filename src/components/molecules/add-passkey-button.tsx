"use client";

import { KeyRound } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import type { FormEvent } from "react";
import type { ActionState } from "@/actions/action-state";
import { initialActionState } from "@/actions/action-state";
import { Button } from "@/components/atoms/button";
import { FormMessage } from "@/components/atoms/form-message";
import { FormField } from "@/components/molecules/form-field";
import { authClient } from "@/lib/auth/client";
import { getAuthErrorMessage } from "@/lib/auth/errors";
import { describeDevice } from "@/lib/passkeys/device-label";
import { PASSKEY_NAME_MAX_LENGTH } from "@/lib/validations/passkey";

/** Enregistre une passkey pour la personne connectée, avec un nom pour la reconnaître. */
export function AddPasskeyButton() {
  const router = useRouter();
  const [name, setName] = useState("");
  const [feedback, setFeedback] = useState<ActionState>(initialActionState);
  const [isPending, setIsPending] = useState(false);

  /** Lance l'enregistrement auprès du navigateur et affiche le résultat. */
  async function addPasskey(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setIsPending(true);
    setFeedback(initialActionState);
    // Sans saisie, le navigateur et le système utilisés servent de nom.
    const result = await authClient.passkey.addPasskey({
      name: name.trim() || (describeDevice(navigator.userAgent) ?? undefined),
    });
    setIsPending(false);

    if (result.error) {
      const code = "code" in result.error ? String(result.error.code) : undefined;
      setFeedback({ status: "error", message: getAuthErrorMessage(code) });
      return;
    }
    setName("");
    setFeedback({ status: "success", message: "Passkey ajoutée." });
    router.refresh();
  }

  return (
    // `method="post"` : avant l'hydratation, la saisie ne finit pas dans l'URL.
    <form method="post" onSubmit={addPasskey} className="flex flex-col gap-3">
      <FormField
        id="new-passkey-name"
        label="Nom de la nouvelle passkey (facultatif)"
        placeholder="Ex. : iPhone personnel"
        value={name}
        onChange={(event) => setName(event.target.value)}
        maxLength={PASSKEY_NAME_MAX_LENGTH}
      />
      <p className="text-xs text-muted-foreground">
        Sans nom, le navigateur et l&apos;appareil utilisés pour l&apos;ajout sont repris.
      </p>
      <Button type="submit" variant="outline" size="lg" disabled={isPending} className="self-start">
        <KeyRound />
        Ajouter une passkey
      </Button>
      <FormMessage state={feedback} />
    </form>
  );
}
