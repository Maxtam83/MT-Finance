import { ArrowLeftRight } from "lucide-react";
import type { ReactNode } from "react";
import { Badge } from "@/components/atoms/badge";
import { ColorDot } from "@/components/atoms/color-dot";
import { formatDay } from "@/lib/format";
import { formatCents } from "@/lib/money";
import { cn } from "@/lib/utils";

interface StatementLineProps {
  title: string;
  /** Au format AAAA-MM-JJ ; absente si le relevé ne la donne pas. */
  date: string | null;
  /** En centimes, signé ; absent si le relevé ne le donne pas. */
  amount: number | null;
  tag?: { name: string; color: string } | null;
  isTransfer?: boolean;
  /** Précisions affichées sous la ligne. */
  children?: ReactNode;
}

/** Une opération d'un relevé ou d'une saisie : titre, montant, puis ses détails. */
export function StatementLine({
  title,
  date,
  amount,
  tag,
  isTransfer,
  children,
}: StatementLineProps) {
  return (
    <div className="grid min-w-0 grid-cols-[1fr_auto] items-start gap-x-3 gap-y-1">
      <p className="min-w-0 text-base font-semibold wrap-anywhere">{title}</p>
      {amount === null ? null : (
        <p
          className={cn(
            "col-start-2 row-start-1 justify-self-end text-base font-semibold whitespace-nowrap tabular-nums",
            amount > 0 && !isTransfer && "text-success",
          )}
        >
          {amount > 0 ? "+" : ""}
          {formatCents(amount)}
        </p>
      )}
      <div className="col-span-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-muted-foreground">
        {date === null ? null : <span>{formatDay(date)}</span>}
        {tag ? (
          <span className="inline-flex min-w-0 items-center gap-1.5">
            <ColorDot color={tag.color} />
            <span className="sr-only">Tag : </span>
            <span className="wrap-anywhere">{tag.name}</span>
          </span>
        ) : null}
        {isTransfer ? (
          <Badge variant="outline">
            <ArrowLeftRight aria-hidden />
            Virement interne
          </Badge>
        ) : null}
      </div>
      {children ? <div className="col-span-2 flex flex-col gap-2">{children}</div> : null}
    </div>
  );
}
