"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { Banknote, CreditCard, Landmark, Printer, RefreshCw, Receipt, Wallet } from "lucide-react";
import { api, enviar } from "@/lib/api";
import { hora, lempiras } from "@/lib/formato";
import { nombreCliente, type Cobro, type Pedido } from "@/lib/tipos";
import { Factura } from "@/components/factura";
import { Aviso, Boton, Buscador, Campo, Cargando, cx, Encabezado, Entrada, Etiqueta, Modal, Tarjeta, Vacio } from "@/components/ui";

const FORMAS = [
  { valor: "efectivo", etiqueta: "Efectivo", icono: Banknote },
  { valor: "tarjeta", etiqueta: "Tarjeta", icono: CreditCard },
  { valor: "transferencia", etiqueta: "Transferencia", icono: Landmark },
] as const;

interface Turno { total: number; cobros: unknown[] }

export default function Caja() {
  const [pedidos, setPedidos] = useState<Pedido[] | null>(null);
  const [turno, setTurno] = useState<Turno | null>(null);
  const [sel, setSel] = useState<Pedido | null>(null);
  const [busqueda, setBusqueda] = useState("");
  const [forma, setForma] = useState<string>("efectivo");
  const [monto, setMonto] = useState("");
  const [referencia, setReferencia] = useState("");
  const [error, setError] = useState("");
  const [cobrando, setCobrando] = useState(false);
  const [factura, setFactura] = useState<Cobro | null>(null);

  const cargar = useCallback(async () => {
    try {
      const [p, t] = await Promise.all([api<Pedido[]>("/pedidos?estado=pendiente"), api<Turno>("/caja/turno")]);
      setPedidos(p.reverse()); setTurno(t);
      setSel((s) => (s ? p.find((x) => x.id === s.id) ?? null : null));
    } catch (e) { setError((e as Error).message); }
  }, []);

  useEffect(() => {
    cargar();
    const t = setInterval(cargar, 20000); // 5.1 revisa pedidos nuevos cada 20 segundos
    return () => clearInterval(t);
  }, [cargar]);

  function elegir(p: Pedido) {
    // En celular el detalle queda abajo: se desplaza hasta él.
    if (window.innerWidth < 768) setTimeout(() => document.getElementById("detalle-cobro")?.scrollIntoView({ behavior: "smooth" }), 50);
    setSel(p); setForma("efectivo"); setMonto(""); setReferencia(""); setError("");
  }

  const total = Number(sel?.total ?? 0);
  const recibido = forma === "efectivo" ? Number(monto || 0) : total;
  const cambio = recibido - total;
  const rapidos = useMemo(() => {
    const base = [50, 100, 200, 500, 1000].map((b) => Math.ceil(total / b) * b);
    return [...new Set([total, ...base])].filter((v) => v >= total).slice(0, 5);
  }, [total]);

  async function cobrar() {
    if (!sel) return;
    setError(""); setCobrando(true);
    try {
      const c = await enviar<Cobro>("/caja/cobros", {
        pedido_id: sel.id, forma_pago: forma, monto_recibido: recibido, referencia,
      });
      setFactura(c); setSel(null); cargar();
    } catch (e) { setError((e as Error).message); } finally { setCobrando(false); }
  }

  const lista = (pedidos ?? []).filter((p) => !busqueda || String(p.numero).includes(busqueda.replace("#", "")) || nombreCliente(p).toLowerCase().includes(busqueda.toLowerCase()));

  return (
    <>
      <Encabezado titulo="Cobrar" descripcion="Elige un pedido pendiente, registra el pago y entrega la factura."
        acciones={
          <>
            {turno && (
              <div className="rounded-lg bg-white px-4 py-2 text-sm ring-1 ring-slate-200">
                <span className="text-slate-500">Mi turno: </span>
                <span className="tabular font-semibold">{lempiras(turno.total)}</span>
                <span className="text-slate-500"> · {turno.cobros.length} cobros</span>
              </div>
            )}
            <Link href="/caja/cierre"><Boton variante="secundario">Cierre de caja</Boton></Link>
          </>
        } />

      <div className="grid grid-cols-1 gap-4 md:grid-cols-[280px_minmax(0,1fr)] lg:grid-cols-[340px_minmax(0,1fr)] xl:gap-6">
        <Tarjeta sinPadding className="min-w-0 md:sticky md:top-[4.5rem] md:self-start xl:top-6">
          <div className="flex items-center gap-2 border-b border-slate-100 p-4">
            <Buscador valor={busqueda} onCambio={setBusqueda} placeholder="N.º de pedido o cliente" className="flex-1" />
            <Boton variante="secundario" onClick={cargar} title="Actualizar" icono={<RefreshCw className="size-4" />} />
          </div>
          {!pedidos ? <Cargando /> : lista.length === 0 ? (
            <Vacio icono={<Receipt />} titulo="No hay pedidos por cobrar" texto="Los pedidos nuevos aparecen aquí automáticamente." />
          ) : (
            <ul className="max-h-[40vh] divide-y md:max-h-[calc(100dvh-14rem)] divide-slate-100 overflow-y-auto">
              {lista.map((p) => (
                <li key={p.id}>
                  <button onClick={() => elegir(p)}
                    className={cx("flex w-full items-center justify-between gap-3 px-4 py-3.5 text-left transition",
                      sel?.id === p.id ? "bg-emerald-50" : "hover:bg-slate-50")}>
                    <div>
                      <p className="text-sm font-semibold">#{p.numero}</p>
                      <p className="text-xs text-slate-500">{nombreCliente(p)} · {hora(p.creado_en)} · {p.pedido_detalle.length} productos</p>
                    </div>
                    <span className="tabular text-sm font-semibold">{lempiras(p.total)}</span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </Tarjeta>

        {!sel ? (
          <Tarjeta><Vacio icono={<Wallet />} titulo="Selecciona un pedido" texto="El detalle y el total a cobrar aparecerán aquí." /></Tarjeta>
        ) : (
          <div id="detalle-cobro" className="grid min-w-0 scroll-mt-16 grid-cols-1 gap-4 xl:gap-6 2xl:grid-cols-2">
            <Tarjeta titulo={`Pedido #${sel.numero}`} accion={<Etiqueta tono="ambar">Pendiente de cobro</Etiqueta>} sinPadding>
              <div className="px-5 pt-3 text-sm text-slate-500">{nombreCliente(sel)}{sel.clientes?.rtn && ` · RTN ${sel.clientes.rtn}`} · Atendió {sel.personal?.nombre ?? "—"}</div>
              <ul className="divide-y divide-slate-100 px-5">
                {sel.pedido_detalle.map((l) => (
                  <li key={l.id} className="flex justify-between gap-3 py-2.5 text-sm">
                    <span>{l.productos?.nombre} <span className="text-slate-500">× {l.cantidad}</span> {l.tipo_precio === "mayor" && <Etiqueta tono="azul">Mayor</Etiqueta>}</span>
                    <span className="tabular font-medium">{lempiras(l.subtotal)}</span>
                  </li>
                ))}
              </ul>
              <div className="mt-2 flex items-baseline justify-between border-t border-slate-100 bg-slate-50/60 px-5 py-4">
                <span className="font-semibold">Total a cobrar</span>
                <span className="tabular text-3xl font-semibold text-emerald-700">{lempiras(total)}</span>
              </div>
            </Tarjeta>

            <Tarjeta titulo="Forma de pago">
              <div className="grid grid-cols-3 gap-2 sm:gap-3">
                {FORMAS.map((f) => (
                  <button key={f.valor} onClick={() => setForma(f.valor)}
                    className={cx("flex flex-col items-center gap-2 rounded-xl border-2 px-2 py-4 text-sm font-medium transition",
                      forma === f.valor ? "border-emerald-600 bg-emerald-50 text-emerald-800" : "border-slate-200 text-slate-600 hover:border-slate-300")}>
                    <f.icono className="size-6" /> {f.etiqueta}
                  </button>
                ))}
              </div>

              <div className="mt-5 space-y-4">
                {forma === "efectivo" ? (
                  <>
                    <Campo etiqueta="Monto recibido">
                      <Entrada type="number" step="0.01" min={total} value={monto} onChange={(e) => setMonto(e.target.value)} placeholder={total.toFixed(2)} className="tabular text-lg" autoFocus />
                    </Campo>
                    <div className="flex flex-wrap gap-2">
                      {rapidos.map((v) => (
                        <button key={v} onClick={() => setMonto(String(v))} className="tabular rounded-lg bg-slate-100 px-3.5 py-2.5 text-sm font-medium text-slate-700 hover:bg-slate-200 sm:py-1.5">
                          {v === total ? "Exacto" : lempiras(v)}
                        </button>
                      ))}
                    </div>
                    <div className={cx("flex items-baseline justify-between rounded-lg px-4 py-3", cambio >= 0 && monto ? "bg-sky-50 text-sky-900" : "bg-slate-50 text-slate-500")}>
                      <span className="text-sm font-medium">Cambio a entregar</span>
                      <span className="tabular text-xl font-semibold">{monto ? (cambio >= 0 ? lempiras(cambio) : "Falta dinero") : "—"}</span>
                    </div>
                  </>
                ) : (
                  <Campo etiqueta={forma === "tarjeta" ? "Número de voucher / autorización" : "Referencia de la transferencia"}>
                    <Entrada value={referencia} onChange={(e) => setReferencia(e.target.value)} autoFocus />
                  </Campo>
                )}
                {error && <Aviso onCerrar={() => setError("")}>{error}</Aviso>}
                <Boton tamano="lg" className="w-full" cargando={cobrando}
                  disabled={forma === "efectivo" ? !monto || cambio < 0 : !referencia.trim()} onClick={cobrar}>
                  Confirmar cobro de {lempiras(total)}
                </Boton>
              </div>
            </Tarjeta>
          </div>
        )}
      </div>

      <Modal abierto={!!factura} titulo="Cobro confirmado" descripcion="La venta quedó registrada y el inventario se descontó." onCerrar={() => setFactura(null)}
        pie={<><Boton variante="secundario" onClick={() => setFactura(null)}>Cerrar</Boton><Boton icono={<Printer className="size-4" />} onClick={() => window.print()}>Imprimir factura</Boton></>}>
        {factura && <Factura cobro={factura} />}
      </Modal>
    </>
  );
}
