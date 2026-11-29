"use client";

import { Settings } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { buttonVariants } from "@/components/atoms/button";
import { isActivePath, SETTINGS_PATH } from "@/lib/navigation";
import { cn } from "@/lib/utils";

/** Roue crantée qui ouvre les paramètres du compte ; elle reste allumée sur cette page. */
export function SettingsLink() {
  const isActive = isActivePath(usePathname(), SETTINGS_PATH);

  return (
    <Link
      href={SETTINGS_PATH}
      aria-label="Paramètres"
      title="Paramètres"
      aria-current={isActive ? "page" : undefined}
      className={cn(
        buttonVariants({ variant: "ghost", size: "icon-lg" }),
        isActive && "border-brand/20 bg-brand/10 text-brand hover:text-brand",
      )}
    >
      <Settings aria-hidden />
    </Link>
  );
}
