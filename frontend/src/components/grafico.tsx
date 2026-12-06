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
            <span className="tabular absolute -top-2 right-full mr-2 whitespace-nowrap text-[11px] font-medium text-slate-400">{lempiras(max * l).replace(".00", "")}</span>
          </div>
        ))}
        <div className="absolute inset-0 flex items-end gap-[2px]">
          {datos.map((d, i) => (
            <div key={i} className="group relative flex h-full flex-1 items-end justify-center"
              onMouseEnter={() => setActivo(i)} onMouseLeave={() => setActivo(null)}>
              <div className={`w-full max-w-11 origin-bottom animate-crecer rounded-t-lg bg-gradient-to-t transition duration-200 ${
                  i === datos.length - 1 ? "from-acento-700 to-acento-400" : "from-marca-900 to-marca-500"} ${
                  activo === i ? "brightness-110 saturate-150" : activo !== null ? "opacity-60" : ""}`}
                style={{ height: `${(d.valor / max) * 100}%`, minHeight: d.valor > 0 ? 3 : 0, animationDelay: `${i * 50}ms` }} />
              {activo === i && (
                <div className="pointer-events-none absolute bottom-full z-10 mb-2 animate-emerger whitespace-nowrap rounded-xl bg-marca-950 px-3 py-2 text-xs text-white shadow-xl shadow-marca-950/30"
                  style={{ bottom: `${(d.valor / max) * 100}%` }}>
                  <p className="font-medium">{d.detalle ?? d.etiqueta}</p>
                  <p className="tabular font-semibold text-marca-200">{etiqueta}: {lempiras(d.valor)}</p>
                </div>
              )}
            </div>
          ))}
        </div>
      </div>
      <div className="mt-2 flex gap-[2px]">
        {datos.map((d, i) => (
          <span key={i} className={`flex-1 truncate text-center text-[11px] capitalize ${i === datos.length - 1 ? "font-bold text-acento-600" : "font-medium text-slate-500"}`}>{i % mostrarCada === 0 ? d.etiqueta : ""}</span>
        ))}
      </div>
    </div>
  );
}

/** Barras horizontales para rankings (productos más vendidos, formas de pago). */
export function BarrasHorizontales({ datos }: { datos: { etiqueta: string; valor: number; extra?: string }[] }) {
  const max = Math.max(...datos.map((d) => d.valor), 1);
  return (
    <ul className="space-y-3.5">
      {datos.map((d, i) => (
        <li key={d.etiqueta} className="flex items-center gap-3">
          <span className={`grid size-7 shrink-0 place-items-center rounded-lg text-xs font-extrabold ${i === 0 ? "bg-gradient-to-br from-acento-500 to-acento-700 text-white shadow-md shadow-acento-800/25" : "bg-marca-50 text-marca-700"}`}>{i + 1}</span>
          <div className="min-w-0 flex-1">
            <div className="mb-1.5 flex items-baseline justify-between gap-3 text-sm">
              <span className="truncate font-medium text-slate-700">{d.etiqueta}</span>
              <span className="tabular shrink-0 font-bold text-marca-950">{lempiras(d.valor)}{d.extra && <span className="ml-1.5 text-xs font-medium text-slate-400">{d.extra}</span>}</span>
            </div>
            <div className="h-2 overflow-hidden rounded-full bg-marca-50">
              <div className={`h-2 origin-left animate-llenar rounded-full bg-gradient-to-r ${i === 0 ? "from-acento-600 to-acento-400" : "from-marca-900 to-marca-500"}`}
                style={{ width: `${(d.valor / max) * 100}%`, animationDelay: `${i * 80}ms` }} />
            </div>
          </div>
        </li>
      ))}
    </ul>
  );
}
