"use client";

import { useState } from "react";
import { enviar } from "@/lib/api";
import { hora, lempiras } from "@/lib/formato";
import type { Cliente, Pedido } from "@/lib/tipos";
import { Aviso, Boton, Campo, Entrada, ESTADO_PEDIDO, Etiqueta, Modal } from "@/components/ui";

export function NuevoCliente({ abierto, onCerrar, onCreado }: { abierto: boolean; onCerrar: () => void; onCreado: (c: Cliente) => void }) {
  const [f, setF] = useState({ nombre: "", telefono: "", rtn: "" });
  const [error, setError] = useState("");
  const [guardando, setGuardando] = useState(false);
  async function guardar(e: React.FormEvent) {
    e.preventDefault(); setError(""); setGuardando(true);
    try {
      onCreado(await enviar<Cliente>("/clientes", f));
      setF({ nombre: "", telefono: "", rtn: "" }); onCerrar();
    } catch (er) { setError((er as Error).message); } finally { setGuardando(false); }
  }
  return (
    <Modal abierto={abierto} titulo="Registrar cliente" onCerrar={onCerrar}>
      <form onSubmit={guardar} className="space-y-4">
        <Campo etiqueta="Nombre"><Entrada required value={f.nombre} onChange={(e) => setF({ ...f, nombre: e.target.value })} /></Campo>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Campo etiqueta="Teléfono"><Entrada value={f.telefono} onChange={(e) => setF({ ...f, telefono: e.target.value })} /></Campo>
          <Campo etiqueta="RTN" ayuda="Para factura con RTN"><Entrada value={f.rtn} onChange={(e) => setF({ ...f, rtn: e.target.value })} /></Campo>
        </div>
        {error && <Aviso>{error}</Aviso>}
        <div className="flex justify-end gap-2">
          <Boton type="button" variante="secundario" onClick={onCerrar}>Cancelar</Boton>
          <Boton type="submit" cargando={guardando}>Guardar cliente</Boton>
        </div>
      </form>
    </Modal>
  );
}

export function DetallePedido({ pedido }: { pedido: Pedido }) {
  const cobro = Array.isArray(pedido.cobros) ? pedido.cobros[0] : pedido.cobros;
  return (
    <div>
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <Etiqueta tono={ESTADO_PEDIDO[pedido.estado][1]}>{ESTADO_PEDIDO[pedido.estado][0]}</Etiqueta>
        {cobro && <span className="text-xs text-slate-500">Factura #{cobro.numero_factura} · {hora(cobro.cobrado_en)}</span>}
      </div>
      <table className="w-full text-sm">
        <thead><tr className="border-b text-left text-xs uppercase text-slate-500"><th className="py-2">Producto</th><th className="text-right">Cant.</th><th className="text-right">Precio</th><th className="text-right">Subtotal</th></tr></thead>
        <tbody className="divide-y divide-slate-100">
          {pedido.pedido_detalle.map((l) => (
            <tr key={l.id}>
              <td className="py-2">{l.productos?.nombre} {l.tipo_precio === "mayor" && <Etiqueta tono="azul">Mayor</Etiqueta>}</td>
              <td className="tabular text-right">{l.cantidad}</td>
              <td className="tabular text-right">{lempiras(l.precio_unitario)}</td>
              <td className="tabular text-right font-medium">{lempiras(l.subtotal)}</td>
            </tr>
          ))}
        </tbody>
        <tfoot><tr className="border-t"><td colSpan={3} className="py-2 font-semibold">Total</td><td className="tabular text-right text-base font-semibold">{lempiras(pedido.total)}</td></tr></tfoot>
      </table>
    </div>
  );
}

