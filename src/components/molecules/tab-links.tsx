import Link from "next/link";
import { cn } from "@/lib/utils";

export interface TabLink {
  href: string;
  label: string;
  isActive: boolean;
}

/**
 * Onglets sous forme de liens : l'onglet affiché est dans l'adresse, qu'on peut
 * mettre en favori, et la page fonctionne sans script.
 */
export function TabLinks({ label, tabs }: { label: string; tabs: readonly TabLink[] }) {
  return (
    <nav aria-label={label} className="glass mb-6 flex w-full gap-1 rounded-full p-1 sm:w-fit">
      {tabs.map((tab) => (
        <Link
          key={tab.href}
          href={tab.href}
          aria-current={tab.isActive ? "page" : undefined}
          className={cn(
            "flex-1 rounded-full px-6 py-2 text-center text-sm font-medium transition-colors sm:flex-none",
            tab.isActive ? "bg-brand/10 text-brand" : "text-muted-foreground hover:text-foreground",
          )}
        >
          {tab.label}
        </Link>
      ))}
    </nav>
  );
}
