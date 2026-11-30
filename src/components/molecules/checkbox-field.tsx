import type { ComponentProps } from "react";
import { Checkbox } from "@/components/atoms/checkbox";

type CheckboxFieldProps = ComponentProps<typeof Checkbox> & {
  id: string;
  label: string;
  hint?: string;
};

/** Case à cocher accompagnée de son libellé et, au besoin, de son aide. */
export function CheckboxField({ id, label, hint, ...checkboxProps }: CheckboxFieldProps) {
  const hintId = hint ? `${id}-hint` : undefined;

  return (
    <div className="flex flex-col gap-1.5">
      <label className="flex items-start gap-2.5 text-sm font-medium">
        <Checkbox aria-describedby={hintId} className="mt-0.5" {...checkboxProps} />
        <span>{label}</span>
      </label>
      {hint ? (
        <p id={hintId} className="pl-6.5 text-xs text-muted-foreground">
          {hint}
        </p>
      ) : null}
    </div>
  );
}
