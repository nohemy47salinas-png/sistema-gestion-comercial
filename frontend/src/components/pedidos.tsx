"use client";

import { useEffect, useState } from "react";
import { enviar } from "@/lib/api";
import { hora, lempiras } from "@/lib/formato";
import type { Cliente, Pedido } from "@/lib/tipos";
import { Aviso, Boton, Campo, Entrada, ESTADO_PEDIDO, Etiqueta, Modal } from "@/components/ui";

/** Registrar un cliente nuevo o, con `cliente`, editar uno existente. */
export function NuevoCliente({ abierto, cliente, onCerrar, onCreado }: {
  abierto: boolean; cliente?: Cliente | null; onCerrar: () => void; onCreado: (c: Cliente) => void;
}) {
  const [f, setF] = useState({ nombre: "", telefono: "", rtn: "" });
  const [error, setError] = useState("");
  const [guardando, setGuardando] = useState(false);
  useEffect(() => {
    if (abierto) { setError(""); setF({ nombre: cliente?.nombre ?? "", telefono: cliente?.telefono ?? "", rtn: cliente?.rtn ?? "" }); }
  }, [abierto, cliente]);
  async function guardar(e: React.FormEvent) {
    e.preventDefault(); setError(""); setGuardando(true);
    try {
      onCreado(cliente ? await enviar<Cliente>(`/clientes/${cliente.id}`, f, "PATCH") : await enviar<Cliente>("/clientes", f));
      onCerrar();
    } catch (er) { setError((er as Error).message); } finally { setGuardando(false); }
  }
  return (
    <Modal abierto={abierto} titulo={cliente ? "Editar cliente" : "Registrar cliente"} onCerrar={onCerrar}>
      <form onSubmit={guardar} className="space-y-4">
        <Campo etiqueta="Nombre"><Entrada required value={f.nombre} onChange={(e) => setF({ ...f, nombre: e.target.value })} /></Campo>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Campo etiqueta="Teléfono" ayuda="8 números"><Entrada type="tel" inputMode="tel" value={f.telefono} onChange={(e) => setF({ ...f, telefono: e.target.value })} placeholder="9999-9999" /></Campo>
          <Campo etiqueta="RTN" ayuda="14 números, para factura con RTN"><Entrada inputMode="numeric" value={f.rtn} onChange={(e) => setF({ ...f, rtn: e.target.value })} placeholder="0801-1990-123456" /></Campo>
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
        {cobro && <span className="text-xs text-slate-500">Factura {cobro.factura} · {hora(cobro.cobrado_en)}</span>}
      </div>
      <table className="w-full text-sm">
        <thead><tr className="border-b text-left text-xs uppercase text-slate-500"><th className="py-2">Producto</th><th className="text-right">Cant.</th><th className="text-right">Precio</th><th className="text-right">Subtotal</th></tr></thead>
        <tbody className="divide-y divide-slate-100">
          {pedido.pedido_detalle.map((l) => (
            <tr key={l.id}>
              <td className="py-2">{l.productos?.nombre} {l.tipo_precio === "mayor" && <Etiqueta tono="azul">Mayor</Etiqueta>}
                {l.tipo_precio === "oferta" && <Etiqueta tono="violeta">Oferta</Etiqueta>}
                {l.cantidad_devuelta > 0 && <Etiqueta tono="ambar">{l.cantidad_devuelta} devueltos</Etiqueta>}</td>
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

