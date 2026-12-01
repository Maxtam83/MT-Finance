"use client";

import { useEffect } from "react";
import { restoreMobileViewport } from "@/lib/viewport";

/** Vérifie à chaque chargement qu'un téléphone affiche bien l'interface mobile. */
export function ViewportGuard() {
  useEffect(restoreMobileViewport, []);
  return null;
}
