"use client";

import { usePathname } from "next/navigation";
import { AccountIdentity } from "@/components/molecules/account-identity";
import { Brand } from "@/components/molecules/brand";
import { SettingsLink } from "@/components/molecules/settings-link";
import { SidebarLink } from "@/components/molecules/sidebar-link";
import { SignOutButton } from "@/components/molecules/sign-out-button";
import { ThemeToggle } from "@/components/molecules/theme-toggle";
import { getNavBadgeCount, getNavItems, isActivePath } from "@/lib/navigation";

interface AppSidebarProps {
  isAdmin: boolean;
  email: string;
  pendingRequestCount: number;
}

/** Navigation latérale en panneau flottant, à partir de 768 px. */
export function AppSidebar({ isAdmin, email, pendingRequestCount }: AppSidebarProps) {
  const pathname = usePathname();

  return (
    <aside className="sticky top-0 hidden h-dvh w-72 shrink-0 p-4 md:flex">
      <div className="glass flex min-w-0 flex-1 flex-col rounded-3xl p-4">
        <div className="px-2 py-2">
          <Brand />
        </div>

        <nav aria-label="Navigation principale" className="mt-6 flex flex-1 flex-col gap-1">
          {getNavItems(isAdmin).map((item) => (
            <SidebarLink
              key={item.href}
              item={item}
              isActive={isActivePath(pathname, item.href)}
              badgeCount={getNavBadgeCount(item.href, pendingRequestCount)}
            />
          ))}
        </nav>

        <div className="border-t border-glass-border pt-3">
          <AccountIdentity
            email={email}
            role={isAdmin ? "ADMIN" : "USER"}
            className="justify-between px-0.5 text-xs text-muted-foreground"
          />
          <div className="mt-2 flex items-center justify-between">
            <SignOutButton showLabel />
            {/* Les réglages restent près du compte, à part des rubriques de l'application. */}
            <div className="flex items-center *:size-9">
              <SettingsLink />
              <ThemeToggle />
            </div>
          </div>
        </div>
      </div>
    </aside>
  );
}
