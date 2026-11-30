"use client";

import { FileUp } from "lucide-react";
import { useState } from "react";
import type { DragEvent } from "react";
import { cn } from "@/lib/utils";

interface FileDropzoneProps {
  id: string;
  /** Extensions proposées par le sélecteur de fichiers. */
  accept: string;
  label: string;
  hint: string;
  disabled?: boolean;
  /** Reçoit les fichiers déposés ou choisis. */
  onSelect: (files: File[]) => void;
}

/** Zone où déposer un fichier, ou à toucher pour le choisir. */
export function FileDropzone({ id, accept, label, hint, disabled, onSelect }: FileDropzoneProps) {
  const [isOver, setIsOver] = useState(false);

  /**
   * Sans cela, un fichier lâché sur la page serait ouvert par le navigateur, qui
   * quitterait l'application, même quand la zone est désactivée.
   */
  function onDragOver(event: DragEvent) {
    event.preventDefault();
    setIsOver(!disabled);
  }

  /** Transmet les fichiers lâchés sur la zone. */
  function onDrop(event: DragEvent) {
    event.preventDefault();
    setIsOver(false);
    if (!disabled) onSelect([...event.dataTransfer.files]);
  }

  return (
    <label
      htmlFor={id}
      data-over={isOver || undefined}
      onDragOver={onDragOver}
      onDragLeave={() => setIsOver(false)}
      onDrop={onDrop}
      className={cn(
        "flex flex-col items-center gap-2 rounded-3xl border-2 border-dashed border-input px-6 py-12 text-center transition-colors has-focus-visible:border-ring has-focus-visible:ring-3 has-focus-visible:ring-ring/50",
        disabled ? "cursor-not-allowed opacity-50" : "cursor-pointer hover:border-brand/60",
        isOver && "border-brand bg-brand/10",
      )}
    >
      <FileUp aria-hidden className="size-8 text-brand" />
      <span className="text-base font-semibold">{label}</span>
      <span id={`${id}-hint`} className="text-sm text-muted-foreground">
        {hint}
      </span>
      <input
        id={id}
        type="file"
        accept={accept}
        disabled={disabled}
        aria-describedby={`${id}-hint`}
        className="sr-only"
        onChange={(event) => {
          const files = [...(event.target.files ?? [])];
          // Remise à zéro : le même fichier, corrigé, peut être choisi de nouveau.
          event.target.value = "";
          if (files.length > 0) onSelect(files);
        }}
      />
    </label>
  );
}
