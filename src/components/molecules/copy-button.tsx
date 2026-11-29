"use client";

import { Check, Copy } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/atoms/button";

const STATUS_MESSAGES = {
  idle: "",
  copied: "Copié",
  failed: "Copie impossible : sélectionnez le texte.",
} as const;

/** Copie une valeur dans le presse-papiers et le confirme. */
export function CopyButton({ value, label }: { value: string; label: string }) {
  const [status, setStatus] = useState<keyof typeof STATUS_MESSAGES>("idle");

  /** Écrit dans le presse-papiers, que le navigateur peut refuser. */
  async function copy() {
    try {
      await navigator.clipboard.writeText(value);
      setStatus("copied");
    } catch {
      setStatus("failed");
    }
  }

  return (
    <span className="flex items-center gap-1">
      <Button type="button" variant="ghost" size="icon-lg" aria-label={label} onClick={copy}>
        {status === "copied" ? <Check /> : <Copy />}
      </Button>
      <span aria-live="polite" className="text-xs text-muted-foreground empty:hidden">
        {STATUS_MESSAGES[status]}
      </span>
    </span>
  );
}
