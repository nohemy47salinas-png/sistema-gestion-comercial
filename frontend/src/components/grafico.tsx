"use client";

import { useState } from "react";
import { lempiras } from "@/lib/formato";

/** Gráfico de barras de una sola serie, con detalle al pasar el mouse. */
export function GraficoBarras({ datos, alto = 200, etiqueta = "Ventas" }: {
  datos: { etiqueta: string; valor: number; detalle?: string }[]; alto?: number; etiqueta?: string;
}) {
  const [activo, setActivo] = useState<number | null>(null);
  const max = Math.max(...datos.map((d) => d.valor), 1);
  const lineas = [0, 0.5, 1];
  const mostrarCada = Math.ceil(datos.length / 12);
  return (
    <div className="pl-16">
      <div className="relative" style={{ height: alto }}>
        {lineas.map((l) => (
          <div key={l} className="absolute inset-x-0 border-t border-dashed border-slate-200" style={{ bottom: `${l * 100}%` }}>
            <span className="tabular absolute -top-2 right-full mr-2 whitespace-nowrap text-[11px] text-slate-400">{lempiras(max * l).replace(".00", "")}</span>
          </div>
        ))}
        <div className="absolute inset-0 flex items-end gap-[2px]">
          {datos.map((d, i) => (
            <div key={i} className="group relative flex h-full flex-1 items-end justify-center"
              onMouseEnter={() => setActivo(i)} onMouseLeave={() => setActivo(null)}>
              <div className={`w-full max-w-10 rounded-t-[4px] transition ${activo === i ? "bg-emerald-700" : "bg-emerald-500"}`}
                style={{ height: `${(d.valor / max) * 100}%`, minHeight: d.valor > 0 ? 3 : 0 }} />
              {activo === i && (
                <div className="pointer-events-none absolute bottom-full z-10 mb-2 whitespace-nowrap rounded-lg bg-slate-900 px-3 py-2 text-xs text-white shadow-lg"
                  style={{ bottom: `${(d.valor / max) * 100}%` }}>
                  <p className="font-medium">{d.detalle ?? d.etiqueta}</p>
                  <p className="tabular text-slate-300">{etiqueta}: {lempiras(d.valor)}</p>
                </div>
              )}
            </div>
          ))}
        </div>
      </div>
      <div className="mt-2 flex gap-[2px]">
        {datos.map((d, i) => (
          <span key={i} className="flex-1 truncate text-center text-[11px] text-slate-500">{i % mostrarCada === 0 ? d.etiqueta : ""}</span>
        ))}
      </div>
    </div>
  );
}

/** Barras horizontales para rankings (productos más vendidos, formas de pago). */
export function BarrasHorizontales({ datos }: { datos: { etiqueta: string; valor: number; extra?: string }[] }) {
  const max = Math.max(...datos.map((d) => d.valor), 1);
  return (
    <ul className="space-y-3">
      {datos.map((d) => (
        <li key={d.etiqueta}>
          <div className="mb-1 flex items-baseline justify-between gap-3 text-sm">
            <span className="truncate text-slate-700">{d.etiqueta}</span>
            <span className="tabular shrink-0 font-medium text-slate-900">{lempiras(d.valor)}{d.extra && <span className="ml-1.5 text-xs font-normal text-slate-500">{d.extra}</span>}</span>
          </div>
          <div className="h-2 rounded-full bg-slate-100">
            <div className="h-2 rounded-full bg-emerald-500" style={{ width: `${(d.valor / max) * 100}%` }} />
          </div>
        </li>
      ))}
    </ul>
  );
}
