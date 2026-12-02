import type { ComponentProps } from "react";
import { Label } from "@/components/atoms/label";
import { Textarea } from "@/components/atoms/textarea";

type TextareaFieldProps = ComponentProps<"textarea"> & {
  id: string;
  label: string;
  hint: string;
};

/** Zone de saisie accompagnée de son libellé et de son aide. */
export function TextareaField({ id, label, hint, ...textareaProps }: TextareaFieldProps) {
  const hintId = `${id}-hint`;

  return (
    <div className="flex flex-col gap-2">
      <Label htmlFor={id}>{label}</Label>
      <Textarea id={id} autoComplete="off" aria-describedby={hintId} {...textareaProps} />
      <p id={hintId} className="text-xs text-muted-foreground">
        {hint}
      </p>
    </div>
  );
}
