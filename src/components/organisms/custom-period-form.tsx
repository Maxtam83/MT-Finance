"use client";

import { useState } from "react";
import type { FormEvent } from "react";
import { initialActionState } from "@/actions/action-state";
import { Button } from "@/components/atoms/button";
import { FormMessage } from "@/components/atoms/form-message";
import { FormField } from "@/components/molecules/form-field";
import { MIN_START_DATE } from "@/lib/accounts/constants";
import { checkCustomPeriod } from "@/lib/dashboard/period";
import type { Period } from "@/lib/dashboard/period";
import { failure } from "@/lib/results";

interface CustomPeriodFormProps {
  /** Dates préremplies. */
  initial: Period;
  today: string;
  onApply: (period: Period) => void;
  onClose: () => void;
}

/** Dates de début et de fin, avec le calendrier du navigateur. */
export function CustomPeriodForm({ initial, today, onApply, onClose }: CustomPeriodFormProps) {
  const [refusal, setRefusal] = useState<string | null>(null);

  /** Vérifie les dates puis les applique, sans envoyer le formulaire. */
  function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const fields = new FormData(event.currentTarget);
    const period = { from: String(fields.get("from")), to: String(fields.get("to")) };
    const message = checkCustomPeriod(period, today);
    setRefusal(message);
    if (message !== null) return;
    onApply(period);
    onClose();
  }

  return (
    // La vérification de l'application donne un message plus précis que le navigateur.
    <form noValidate onSubmit={onSubmit} className="flex w-full flex-col gap-4">
      <FormField
        id="period-from"
        name="from"
        type="date"
        label="Date de début"
        defaultValue={initial.from}
        min={MIN_START_DATE}
        max={today}
      />
      <FormField
        id="period-to"
        name="to"
        type="date"
        label="Date de fin"
        defaultValue={initial.to}
        min={MIN_START_DATE}
        max={today}
      />
      <FormMessage state={refusal === null ? initialActionState : failure(refusal)} />
      <Button type="submit" size="lg">
        Appliquer
      </Button>
    </form>
  );
}
