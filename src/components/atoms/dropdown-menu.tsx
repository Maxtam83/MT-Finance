"use client";

import { Menu as MenuPrimitive } from "@base-ui/react/menu";
import { Check } from "lucide-react";
import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

/** Menu contextuel : navigable au clavier, fermé par Échap ou un clic à côté. */
export const DropdownMenu = MenuPrimitive.Root;
export const DropdownMenuTrigger = MenuPrimitive.Trigger;

/** Panneau du menu, aligné sur le bord droit de son bouton, sauf demande contraire. */
export function DropdownMenuContent({
  children,
  align = "end",
}: {
  children: ReactNode;
  align?: "start" | "end";
}) {
  return (
    <MenuPrimitive.Portal>
      <MenuPrimitive.Positioner className="z-40 outline-none" align={align} sideOffset={6}>
        <MenuPrimitive.Popup className="max-h-(--available-height) max-w-[calc(100vw-2rem)] min-w-60 overflow-y-auto rounded-2xl border border-glass-border bg-popover p-1.5 text-popover-foreground shadow-card transition duration-150 outline-none data-ending-style:scale-95 data-ending-style:opacity-0 data-starting-style:scale-95 data-starting-style:opacity-0">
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

/** Case à cocher du menu ; le menu reste ouvert pour en cocher plusieurs. */
export function DropdownMenuCheckboxItem({
  children,
  ...props
}: MenuPrimitive.CheckboxItem.Props) {
  return (
    <MenuPrimitive.CheckboxItem
      className="flex min-h-10 cursor-pointer items-center gap-3 rounded-xl px-3 py-2 text-sm outline-none select-none data-highlighted:bg-muted"
      {...props}
    >
      {/* La case reste visible décochée, pour qu'on voie qu'elle se coche. */}
      <span className="grid size-4 shrink-0 place-content-center rounded-[4px] border border-input in-data-checked:border-primary in-data-checked:bg-primary in-data-checked:text-primary-foreground">
        <MenuPrimitive.CheckboxItemIndicator>
          <Check aria-hidden className="size-3.5" />
        </MenuPrimitive.CheckboxItemIndicator>
      </span>
      {children}
    </MenuPrimitive.CheckboxItem>
  );
}

/** Trait qui sépare les actions sensibles des autres. */
export function DropdownMenuSeparator() {
  return <MenuPrimitive.Separator className="my-1.5 h-px bg-glass-border" />;
}
