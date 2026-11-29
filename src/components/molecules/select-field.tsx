import type { ComponentProps } from "react";
import { Label } from "@/components/atoms/label";
import { Select } from "@/components/atoms/select";

export interface SelectOption {
  value: string;
  label: string;
}

type SelectFieldProps = ComponentProps<"select"> & {
  id: string;
  label: string;
  options: readonly SelectOption[];
  hint?: string;
};

/** Liste déroulante accompagnée de son libellé et de son aide. */
export function SelectField({ id, label, options, hint, ...selectProps }: SelectFieldProps) {
  const hintId = hint ? `${id}-hint` : undefined;

  return (
    <div className="flex flex-col gap-2">
      <Label htmlFor={id}>{label}</Label>
      <Select id={id} aria-describedby={hintId} {...selectProps}>
        {options.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </Select>
      {hint ? (
        <p id={hintId} className="text-xs text-muted-foreground">
          {hint}
        </p>
      ) : null}
    </div>
  );
}
