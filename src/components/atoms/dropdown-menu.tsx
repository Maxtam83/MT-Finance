"use client";

import { Menu as MenuPrimitive } from "@base-ui/react/menu";
import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

/** Menu contextuel : navigable au clavier, fermé par Échap ou un clic à côté. */
export const DropdownMenu = MenuPrimitive.Root;
export const DropdownMenuTrigger = MenuPrimitive.Trigger;

/** Panneau du menu, aligné sur le bord droit de son bouton. */
export function DropdownMenuContent({ children }: { children: ReactNode }) {
  return (
    <MenuPrimitive.Portal>
      <MenuPrimitive.Positioner className="z-40 outline-none" align="end" sideOffset={6}>
        <MenuPrimitive.Popup className="max-w-[calc(100vw-2rem)] min-w-60 rounded-2xl border border-glass-border bg-popover p-1.5 text-popover-foreground shadow-card transition duration-150 outline-none data-ending-style:scale-95 data-ending-style:opacity-0 data-starting-style:scale-95 data-starting-style:opacity-0">
          {children}
        </MenuPrimitive.Popup>
      </MenuPrimitive.Positioner>
    </MenuPrimitive.Portal>
  );
}

/** Une action du menu, assez haute pour le doigt. */
export function DropdownMenuItem({
  className,
  isDestructive = false,
  ...props
}: MenuPrimitive.Item.Props & { isDestructive?: boolean }) {
  return (
    <MenuPrimitive.Item
      className={cn(
        "flex min-h-11 cursor-pointer items-center gap-3 rounded-xl px-3 py-2 text-sm outline-none select-none data-disabled:cursor-default data-disabled:opacity-50 data-highlighted:bg-muted [&_svg]:size-4 [&_svg]:shrink-0",
        isDestructive && "text-destructive data-highlighted:bg-destructive/10",
        className,
      )}
      {...props}
    />
  );
}

/** Trait qui sépare les actions sensibles des autres. */
export function DropdownMenuSeparator() {
  return <MenuPrimitive.Separator className="my-1.5 h-px bg-glass-border" />;
}
