"use client";

import Link from "next/link";
import { Aviso } from "@/components/ui";

export interface EstadoFacturacion {
  datos_completos: boolean; tiene_rango: boolean; cai: string | null; siguiente: string | null; restantes: number;
  fecha_limite: string | null; dias_restantes: number | null; puede_facturar: boolean;
}
/** Avisos de facturación (CAI por vencer, sin rango, sin datos fiscales). */
export function AvisoFacturacion({ f, admin }: { f: EstadoFacturacion; admin: boolean }) {
  const enlace = admin
    ? <Link href="/configuracion" className="font-semibold underline">Ir a Configuración</Link>
    : <span className="font-semibold">Avísale a la administradora.</span>;
  if (!f.datos_completos) return <Aviso>Faltan los datos fiscales de la bodega (RTN y dirección). No se puede facturar. {enlace}</Aviso>;
  if (!f.tiene_rango) return <Aviso>No hay un rango de facturación (CAI) registrado. No se puede facturar. {enlace}</Aviso>;
  if (!f.puede_facturar) return <Aviso>El CAI venció o se terminaron los números autorizados. Registra el nuevo rango del SAR. {enlace}</Aviso>;
  if ((f.dias_restantes ?? 99) <= 30 || f.restantes <= 100)
    return <Aviso tipo="info">Atención: al CAI le quedan {f.restantes} facturas y vence en {f.dias_restantes} días. Pide el nuevo rango al SAR a tiempo. {enlace}</Aviso>;
  return null;
}

