"use client";

import { Store } from "lucide-react";
import { fechaHora, lempiras, NOMBRE_PAGO } from "@/lib/formato";
import type { Cobro } from "@/lib/tipos";

/** 5.4 Factura de venta (vista para imprimir). */
export function Factura({ cobro }: { cobro: Cobro }) {
  const p = cobro.pedidos;
  return (
    <div className="imprimible mx-auto max-w-sm rounded-lg border border-dashed border-slate-300 bg-white p-6 font-mono text-[13px] text-slate-800">
      <div className="text-center">
        <Store className="mx-auto size-6 text-emerald-600" />
        <p className="mt-1 font-sans text-base font-semibold">Bodega Rivera</p>
        <p className="text-xs text-slate-500">Factura de venta</p>
        <p className="mt-2 text-lg font-semibold">N.º {String(cobro.numero_factura).padStart(6, "0")}</p>
        <p className="text-xs text-slate-500">{fechaHora(cobro.cobrado_en)}</p>
      </div>
      <div className="my-3 border-t border-dashed border-slate-300" />
      <p>Cliente: {p.clientes?.nombre ?? p.cliente_nombre ?? "Consumidor final"}</p>
      {p.clientes?.rtn && <p>RTN: {p.clientes.rtn}</p>}
      <p>Pedido: #{p.numero}</p>
      <div className="my-3 border-t border-dashed border-slate-300" />
      <table className="w-full">
        <tbody>
          {p.pedido_detalle.map((l) => (
            <tr key={l.id} className="align-top">
              <td className="py-0.5 pr-2">
                {l.productos?.nombre}
                <div className="text-xs text-slate-500">{l.cantidad} × {lempiras(l.precio_unitario)}{l.tipo_precio === "mayor" ? " (mayor)" : ""}</div>
              </td>
              <td className="whitespace-nowrap text-right">{lempiras(l.subtotal)}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <div className="my-3 border-t border-dashed border-slate-300" />
      <div className="flex justify-between text-base font-semibold"><span>TOTAL</span><span>{lempiras(cobro.total)}</span></div>
      <div className="mt-1 flex justify-between"><span>{NOMBRE_PAGO[cobro.forma_pago]}</span><span>{lempiras(cobro.monto_recibido)}</span></div>
      {cobro.referencia && <div className="flex justify-between text-xs"><span>Referencia</span><span>{cobro.referencia}</span></div>}
      <div className="flex justify-between"><span>Cambio</span><span>{lempiras(cobro.cambio)}</span></div>
      <div className="my-3 border-t border-dashed border-slate-300" />
      <p className="text-center text-xs text-slate-500">Atendió: {cobro.personal?.nombre ?? "Caja"}</p>
      <p className="mt-1 text-center text-xs text-slate-500">¡Gracias por su compra!</p>
    </div>
  );
}
