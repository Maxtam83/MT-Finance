"use client";

import { Plus } from "lucide-react";
import { useState } from "react";
import type { ReactNode } from "react";
import { Button } from "@/components/atoms/button";
import { Card, CardContent } from "@/components/atoms/card";
import { CardHeading } from "@/components/molecules/card-heading";

interface CreatePanelProps {
  buttonLabel: string;
  title: string;
  description: string;
  icon: ReactNode;
  /** Reçoit la fonction qui referme le panneau. */
  children: (close: () => void) => ReactNode;
}

/** Bouton de création qui déplie son formulaire à la demande. */
export function CreatePanel({ buttonLabel, title, description, icon, children }: CreatePanelProps) {
  const [isOpen, setIsOpen] = useState(false);

  if (!isOpen) {
    return (
      <Button size="lg" onClick={() => setIsOpen(true)}>
        <Plus />
        {buttonLabel}
      </Button>
    );
  }

  return (
    <Card className="w-full max-w-xl">
      <CardHeading icon={icon} title={title} description={description} />
      <CardContent>{children(() => setIsOpen(false))}</CardContent>
    </Card>
  );
}
