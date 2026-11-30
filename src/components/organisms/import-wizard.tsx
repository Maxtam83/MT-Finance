"use client";

import { useEffect, useRef } from "react";
import { ErrorAlert } from "@/components/molecules/error-alert";
import { ImportConflicts } from "@/components/organisms/import-conflicts";
import { ImportRecap } from "@/components/organisms/import-recap";
import { ImportReport } from "@/components/organisms/import-report";
import { ImportSource } from "@/components/organisms/import-source";
import { useImportFlow } from "@/hooks/use-import-flow";
import type { ImportStep } from "@/hooks/use-import-flow";
import type { ImportAccount } from "@/lib/import/queries";

/**
 * Reprend en haut de page à chaque nouvel écran, et à chaque nouvel échec : son
 * message, placé en haut, resterait sinon hors de vue du bouton touché.
 */
function useStepFocus(step: ImportStep, error: string | null) {
  const ref = useRef<HTMLDivElement>(null);
  const shown = useRef(step);

  useEffect(() => {
    const isNewStep = shown.current !== step;
    shown.current = step;
    if (!isNewStep && error === null) return;
    // Le focus seul ne fait pas défiler un écran déjà en partie visible : on
    // arriverait au milieu du suivant.
    ref.current?.focus({ preventScroll: true });
    ref.current?.scrollIntoView?.({ block: "start" });
  }, [step, error]);

  return ref;
}

/** Import d'un relevé, écran par écran. */
export function ImportWizard({ accounts }: { accounts: readonly ImportAccount[] }) {
  const flow = useImportFlow(accounts);
  const topRef = useStepFocus(flow.step, flow.error);
  const { step, loaded, preview, report, choices, isBusy } = flow;
  // Le compte du relevé lu, et non celui de la liste, désigne la destination.
  const target = accounts.find((account) => account.id === loaded?.accountId);

  /** L'écran de l'étape en cours. */
  function renderStep() {
    if (step === "source" || !loaded || !preview || !target) {
      return (
        <ImportSource
          accounts={accounts}
          accountId={flow.accountId}
          isBusy={isBusy}
          onAccountChange={flow.setAccountId}
          onSelect={flow.selectFiles}
        />
      );
    }
    if (report) {
      return <ImportReport report={report} account={target} onRestart={flow.restart} />;
    }
    if (step === "conflicts") {
      return (
        <ImportConflicts
          preview={preview}
          choices={choices}
          isBusy={isBusy}
          onChoose={flow.choose}
          onBack={flow.closeConflicts}
          onValidate={flow.validate}
        />
      );
    }
    return (
      <ImportRecap
        // Un nouveau récapitulatif repart du début de ses listes.
        key={preview.digest}
        account={target}
        loaded={loaded}
        preview={preview}
        choices={choices}
        isBusy={isBusy}
        onChoose={flow.choose}
        onResolve={flow.openConflicts}
        onValidate={flow.validate}
        onCancel={flow.restart}
      />
    );
  }

  return (
    <div ref={topRef} tabIndex={-1} className="flex scroll-mt-24 flex-col gap-5 outline-none">
      {flow.error ? <ErrorAlert message={flow.error} /> : null}
      {renderStep()}
    </div>
  );
}
