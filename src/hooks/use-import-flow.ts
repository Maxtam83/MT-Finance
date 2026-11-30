import { useState } from "react";
import { confirmImport, previewImport } from "@/actions/import";
import { useHistoryDialog } from "@/hooks/use-history-dialog";
import { readStatementFile } from "@/lib/import/parse-statement";
import type { ImportDecision, ImportPreview, ImportReport } from "@/lib/import/preview";
import type { ImportAccount } from "@/lib/import/queries";
import { StatementError } from "@/lib/import/types";
import type { ParsedStatement } from "@/lib/import/types";

export type ImportStep = "source" | "recap" | "conflicts" | "done";

export interface LoadedStatement {
  fileName: string;
  accountId: string;
  statement: ParsedStatement;
}

const READ_FAILED = "La lecture du relevé a échoué. Réessayez.";
const COMMIT_FAILED =
  "La validation n'a pas abouti. Réessayez : les lignes déjà enregistrées ne seront pas doublées.";

/** Choix de départ : rien n'est décidé, les fusions automatiques sont conservées. */
const NO_CHOICE: ReadonlyMap<number, ImportDecision> = new Map();

/** Ce que le serveur doit savoir du relevé lu dans le navigateur. */
function toRequest({ accountId, statement }: LoadedStatement) {
  return { accountId, source: statement.source, lines: statement.lines };
}

/**
 * Étapes d'un import : choix du compte et du fichier, récapitulatif, conflits,
 * bilan. Le fichier est lu ici, dans le navigateur ; rien n'est enregistré avant
 * la validation.
 */
export function useImportFlow(accounts: readonly ImportAccount[]) {
  const [accountId, setAccountId] = useState("");
  const [loaded, setLoaded] = useState<LoadedStatement | null>(null);
  const [preview, setPreview] = useState<ImportPreview | null>(null);
  const [choices, setChoices] = useState(NO_CHOICE);
  const [report, setReport] = useState<ImportReport | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [isBusy, setIsBusy] = useState(false);
  // Écran des conflits : le « retour » du téléphone ramène au récapitulatif.
  const conflicts = useHistoryDialog();

  /** Exécute une étape en bloquant les doubles envois et en affichant son échec. */
  async function run(fallback: string, step: () => Promise<void>) {
    setIsBusy(true);
    setError(null);
    try {
      await step();
    } catch (cause) {
      setError(cause instanceof StatementError ? cause.message : fallback);
    } finally {
      setIsBusy(false);
    }
  }

  /** Lit le fichier choisi puis demande ce que son import ferait. */
  async function selectFiles(files: readonly File[]) {
    const account = accounts.find((candidate) => candidate.id === accountId);
    const file = files[0];
    if (!account || !file) return;
    if (files.length > 1) {
      setError("Importez un seul fichier à la fois.");
      return;
    }
    await run(READ_FAILED, async () => {
      const statement = await readStatementFile(file, account.currency);
      const next = { fileName: file.name, accountId: account.id, statement };
      const result = await previewImport(toRequest(next));
      if (result.status === "error") {
        setError(result.message);
        return;
      }
      setLoaded(next);
      setPreview(result.preview);
      setChoices(NO_CHOICE);
    });
  }

  /** Enregistre le choix d'une ligne ; `null` l'efface. */
  function choose(index: number, decision: ImportDecision | null) {
    setChoices((current) => {
      const next = new Map(current);
      if (decision) next.set(index, decision);
      else next.delete(index);
      return next;
    });
  }

  /**
   * Envoie le relevé et les choix ; le serveur refait le calcul avant d'écrire.
   * Seuls le récapitulatif et les conflits le proposent : le relevé est alors lu.
   */
  async function validate() {
    await run(COMMIT_FAILED, async () => {
      const result = await confirmImport({
        ...toRequest(loaded!),
        digest: preview!.digest,
        decisions: [...choices.values()],
      });
      if (result.status === "error") {
        setError(result.message);
        return;
      }
      conflicts.close();
      if (result.status === "done") {
        setReport(result.report);
        return;
      }
      setPreview(result.preview);
      setChoices(NO_CHOICE);
      setError(result.message);
    });
  }

  /** Abandonne le relevé en cours, sans rien enregistrer. Le compte reste choisi. */
  function restart() {
    conflicts.close();
    setLoaded(null);
    setPreview(null);
    setChoices(NO_CHOICE);
    setReport(null);
    setError(null);
  }

  /** Écran à afficher. */
  function currentStep(): ImportStep {
    if (report) return "done";
    if (!preview) return "source";
    return conflicts.isOpen ? "conflicts" : "recap";
  }

  return {
    step: currentStep(),
    accountId,
    setAccountId(id: string) {
      setAccountId(id);
      setError(null);
    },
    loaded,
    preview,
    choices,
    report,
    error,
    isBusy,
    selectFiles,
    choose,
    openConflicts: () => conflicts.setOpen(true),
    closeConflicts: conflicts.close,
    validate,
    restart,
  };
}
