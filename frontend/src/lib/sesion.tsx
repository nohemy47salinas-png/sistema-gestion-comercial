"use client";

import { createContext, useContext } from "react";

export type Rol = "administradora" | "cajera" | "atencion_cliente";
export interface Perfil { id: string; nombre: string; rol: Rol; correo?: string }

export const SesionContext = createContext<Perfil | null>(null);

export function usePerfil(): Perfil {
  const p = useContext(SesionContext);
  if (!p) throw new Error("usePerfil fuera de la sesión");
  return p;
}
