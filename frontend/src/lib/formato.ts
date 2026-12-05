/** Formato de moneda en Lempiras: L 1,234.50 */
export function lempiras(n: number | string | null | undefined): string {
  const v = Number(n ?? 0);
  return `L\u00a0${v.toLocaleString("es-HN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

export function numero(n: number | string | null | undefined): string {
  return Number(n ?? 0).toLocaleString("es-HN");
}

const ZONA = "America/Tegucigalpa";

export function fecha(v: string | null | undefined): string {
  if (!v) return "—";
  const d = v.length === 10 ? new Date(`${v}T12:00:00`) : new Date(v);
  return d.toLocaleDateString("es-HN", { day: "2-digit", month: "short", year: "numeric", timeZone: v.length === 10 ? undefined : ZONA });
}

export function fechaHora(v: string | null | undefined, numerica = false): string {
  if (!v) return "—";
  if (numerica) {
    // Formato de factura: 05/12/2026 12:49
    return new Date(v).toLocaleString("es-HN", {
      day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit", hour12: false, timeZone: ZONA,
    }).replace(",", "");
  }
  return new Date(v).toLocaleString("es-HN", {
    day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit", timeZone: ZONA,
  });
}

/** RTN con guiones para leerlo mejor: 0801-1990-123456 */
export function rtnLegible(v: string | null | undefined): string {
  if (!v) return "";
  return v.length === 14 ? `${v.slice(0, 4)}-${v.slice(4, 8)}-${v.slice(8)}` : v;
}

export function hora(v: string | null | undefined): string {
  if (!v) return "—";
  return new Date(v).toLocaleTimeString("es-HN", { hour: "2-digit", minute: "2-digit", timeZone: ZONA });
}

/** Hoy en Honduras como AAAA-MM-DD */
export function hoy(): string {
  return new Date().toLocaleDateString("en-CA", { timeZone: ZONA });
}

export function sumarDias(dia: string, n: number): string {
  const d = new Date(`${dia}T12:00:00`);
  d.setDate(d.getDate() + n);
  return d.toISOString().slice(0, 10);
}

export const NOMBRE_ROL: Record<string, string> = {
  administradora: "Administradora",
  cajera: "Cajera",
  atencion_cliente: "Atención al cliente",
};

export const NOMBRE_PAGO: Record<string, string> = {
  efectivo: "Efectivo",
  transferencia: "Transferencia",
  tarjeta: "Tarjeta",
};

export function iniciales(nombre: string): string {
  return nombre.split(/\s+/).filter(Boolean).slice(0, 2).map((p) => p[0]?.toUpperCase()).join("");
}

/** Descarga una tabla como archivo CSV (se abre en Excel). */
export function descargarCSV(nombre: string, filas: (string | number | null | undefined)[][]) {
  const csv = filas
    .map((f) => f.map((c) => `"${String(c ?? "").replace(/"/g, '""')}"`).join(","))
    .join("\r\n");
  const blob = new Blob(["﻿" + csv], { type: "text/csv;charset=utf-8" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = `${nombre}.csv`;
  a.click();
  URL.revokeObjectURL(a.href);
}
