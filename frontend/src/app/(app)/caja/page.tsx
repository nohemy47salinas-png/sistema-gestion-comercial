"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle, Banknote, CreditCard, FileText, Landmark, LockOpen, Printer, RefreshCw, Receipt, RotateCcw, Undo2, Wallet, XCircle,
} from "lucide-react";
import { api, enviar } from "@/lib/api";
import { usePerfil } from "@/lib/sesion";
import { fechaHora, hora, hoy, lempiras, NOMBRE_PAGO } from "@/lib/formato";
import { nombreCliente, type Cobro, type Pedido } from "@/lib/tipos";
import { FacturaParaImprimir } from "@/components/factura";
import { AvisoFacturacion, type EstadoFacturacion } from "@/components/avisos";
import {
  AreaTexto, Aviso, Boton, Buscador, Campo, Cargando, Confirmar, cx, Encabezado, Entrada, Etiqueta, Modal, Pestanas, Selector, Tabla,
  Tarjeta, Td, Vacio,
} from "@/components/ui";

const FORMAS = [
  { valor: "efectivo", etiqueta: "Efectivo", icono: Banknote },
  { valor: "tarjeta", etiqueta: "Tarjeta", icono: CreditCard },
  { valor: "transferencia", etiqueta: "Transferencia", icono: Landmark },
] as const;

interface EstadoCaja { turno: { id: number; fondo_inicial: number; abierto_en: string } | null; facturacion: EstadoFacturacion }
interface Turno { total: number; cobros: unknown[]; efectivo_esperado?: number }

export default function Caja() {
  const perfil = usePerfil();
  const [vista, setVista] = useState<"cobrar" | "facturas">("cobrar");
  const [estado, setEstado] = useState<EstadoCaja | null>(null);
  const [error, setError] = useState("");
  const [movimiento, setMovimiento] = useState(false);

  const cargarEstado = useCallback(async () => {
    try { setEstado(await api<EstadoCaja>("/caja/estado")); } catch (e) { setError((e as Error).message); }
  }, []);
  useEffect(() => { cargarEstado(); }, [cargarEstado]);

  if (!estado) return error ? <Aviso>{error}</Aviso> : <Cargando />;

  return (
    <>
      <Encabezado titulo="Caja" descripcion="Cobra los pedidos, entrega la factura y lleva el control de tu turno."
        acciones={estado.turno && <>
          <Boton variante="secundario" icono={<Undo2 className="size-4" />} onClick={() => setMovimiento(true)}>Retiro o gasto</Boton>
          <Link href="/caja/cierre"><Boton variante="secundario">Cierre de caja</Boton></Link>
        </>} />
      {error && <Aviso onCerrar={() => setError("")}>{error}</Aviso>}
      <AvisoFacturacion f={estado.facturacion} admin={perfil.rol === "administradora"} />

      {!estado.turno ? <AbrirCaja onAbierta={cargarEstado} /> : (
        <>
          <Pestanas valor={vista} onCambio={setVista} opciones={[
            { valor: "cobrar", etiqueta: "Cobrar pedidos" },
            { valor: "facturas", etiqueta: "Facturas emitidas" },
          ]} />
          {vista === "cobrar"
            ? <Cobrar puedeFacturar={estado.facturacion.puede_facturar} onCobro={cargarEstado} />
            : <Facturas />}
        </>
      )}
      <MovimientoCaja abierto={movimiento} onCerrar={() => setMovimiento(false)} />
    </>
  );
}

/* ====================== Apertura ====================== */
function AbrirCaja({ onAbierta }: { onAbierta: () => void }) {
  const [fondo, setFondo] = useState("");
  const [error, setError] = useState("");
  const [cargando, setCargando] = useState(false);
  async function abrir(e: React.FormEvent) {
    e.preventDefault(); setError(""); setCargando(true);
    try { await enviar("/caja/apertura", { fondo_inicial: fondo }); onAbierta(); }
    catch (er) { setError((er as Error).message); } finally { setCargando(false); }
  }
  return (
    <Tarjeta className="mx-auto max-w-md">
      <form onSubmit={abrir} className="space-y-4 text-center">
        <LockOpen className="mx-auto size-10 text-marca-600" />
        <div>
          <h2 className="text-lg font-semibold">Abrir caja</h2>
          <p className="mt-1 text-sm text-slate-500">Cuenta el dinero con el que empiezas (fondo o sencillo) y escríbelo. Al cerrar, el sistema lo tomará en cuenta.</p>
        </div>
        <Campo etiqueta="Fondo inicial (L)" className="text-left">
          <Entrada type="number" step="0.01" min="0" required autoFocus inputMode="decimal" value={fondo} onChange={(e) => setFondo(e.target.value)}
            placeholder="0.00" className="tabular text-center text-lg" />
        </Campo>
        {error && <Aviso>{error}</Aviso>}
        <Boton type="submit" tamano="lg" className="w-full" cargando={cargando}>Abrir caja</Boton>
      </form>
    </Tarjeta>
  );
}

/* ====================== Retiros, gastos e ingresos ====================== */
function MovimientoCaja({ abierto, onCerrar }: { abierto: boolean; onCerrar: () => void }) {
  const [f, setF] = useState({ tipo: "retiro", monto: "", motivo: "" });
  const [error, setError] = useState("");
  const [hecho, setHecho] = useState("");
  useEffect(() => { if (abierto) { setF({ tipo: "retiro", monto: "", motivo: "" }); setError(""); setHecho(""); } }, [abierto]);
  async function guardar(e: React.FormEvent) {
    e.preventDefault(); setError("");
    try { await enviar("/caja/movimientos", f); setHecho(`Registrado: ${f.tipo} de ${lempiras(f.monto)}`); setF({ ...f, monto: "", motivo: "" }); }
    catch (er) { setError((er as Error).message); }
  }
  return (
    <Modal abierto={abierto} titulo="Retiro, gasto o ingreso de efectivo" descripcion="Todo dinero que sale o entra a la gaveta (fuera de las ventas) se anota aquí para que el cierre cuadre." onCerrar={onCerrar}>
      <form onSubmit={guardar} className="space-y-4">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Campo etiqueta="Tipo">
            <Selector value={f.tipo} onChange={(e) => setF({ ...f, tipo: e.target.value })}>
              <option value="retiro">Retiro (depósito, entrega a la administradora)</option>
              <option value="gasto">Gasto pagado de la caja</option>
              <option value="ingreso">Ingreso de efectivo (más sencillo)</option>
            </Selector>
          </Campo>
          <Campo etiqueta="Monto (L)"><Entrada type="number" step="0.01" min="0.01" required inputMode="decimal" value={f.monto} onChange={(e) => setF({ ...f, monto: e.target.value })} className="tabular" /></Campo>
        </div>
        <Campo etiqueta="Motivo"><AreaTexto required value={f.motivo} onChange={(e) => setF({ ...f, motivo: e.target.value })} placeholder="Ej. Pago de agua purificada, depósito en Banco Atlántida" /></Campo>
        {hecho && <Aviso tipo="exito">{hecho}</Aviso>}
        {error && <Aviso>{error}</Aviso>}
        <div className="flex justify-end gap-2"><Boton type="button" variante="secundario" onClick={onCerrar}>Cerrar</Boton><Boton type="submit">Registrar</Boton></div>
      </form>
    </Modal>
  );
}

/** Pitido corto cuando llega un pedido nuevo. */
function pitido() {
  try {
    const ctx = new AudioContext();
    const o = ctx.createOscillator(); const g = ctx.createGain();
    o.frequency.value = 880; g.gain.value = 0.08;
    o.connect(g); g.connect(ctx.destination); o.start(); o.stop(ctx.currentTime + 0.15);
  } catch { /* sin sonido */ }
}

/* ====================== Cobrar ====================== */
function Cobrar({ puedeFacturar, onCobro }: { puedeFacturar: boolean; onCobro: () => void }) {
  const [pedidos, setPedidos] = useState<Pedido[] | null>(null);
  const [turno, setTurno] = useState<Turno | null>(null);
  const [sel, setSel] = useState<Pedido | null>(null);
  const [busqueda, setBusqueda] = useState("");
  const [forma, setForma] = useState<string>("efectivo");
  const [monto, setMonto] = useState("");
  const [referencia, setReferencia] = useState("");
  const [cliente, setCliente] = useState({ cliente_rtn: "", cliente_nombre: "", orden_compra_exenta: "", registro_exonerado: "", registro_sag: "" });
  const [error, setError] = useState("");
  const [cobrando, setCobrando] = useState(false);
  const [factura, setFactura] = useState<Cobro | null>(null);
  const cuantos = useRef<number | null>(null);

  const cargar = useCallback(async () => {
    try {
      const [p, t] = await Promise.all([api<Pedido[]>("/pedidos?estado=pendiente"), api<Turno>("/caja/turno")]);
      if (cuantos.current !== null && p.length > cuantos.current) pitido();
      cuantos.current = p.length;
      setPedidos(p.reverse()); setTurno(t);
      setSel((s) => (s ? p.find((x) => x.id === s.id) ?? null : null));
    } catch (e) { setError((e as Error).message); }
  }, []);

  useEffect(() => {
    cargar();
    const t = setInterval(cargar, 15000); // 5.1 revisa pedidos nuevos cada 15 segundos
    return () => clearInterval(t);
  }, [cargar]);

  function elegir(p: Pedido) {
    if (window.innerWidth < 768) setTimeout(() => document.getElementById("detalle-cobro")?.scrollIntoView({ behavior: "smooth" }), 50);
    setSel(p); setForma("efectivo"); setMonto(""); setReferencia(""); setError("");
    setCliente({ cliente_rtn: p.clientes?.rtn ?? "", cliente_nombre: p.clientes?.nombre ?? p.cliente_nombre ?? "", orden_compra_exenta: "", registro_exonerado: "", registro_sag: "" });
  }

  // Si el cliente presenta registro de exonerado, paga sin ISV.
  const isvPedido = (sel?.pedido_detalle ?? []).reduce((s, l) => s + Number(l.isv ?? 0), 0);
  const total = Math.round((Number(sel?.total ?? 0) - (cliente.registro_exonerado.trim() ? isvPedido : 0)) * 100) / 100;
  const recibido = forma === "efectivo" ? Number(monto || 0) : total;
  const cambio = Math.round((recibido - total) * 100) / 100;
  const rapidos = useMemo(() => {
    const base = [50, 100, 200, 500, 1000].map((b) => Math.ceil(total / b) * b);
    return [...new Set([total, ...base])].filter((v) => v >= total).slice(0, 5);
  }, [total]);
  const rtnLimpio = cliente.cliente_rtn.replace(/\D/g, "");
  const rtnMal = rtnLimpio.length > 0 && rtnLimpio.length !== 14;
  const deshabilitado = !puedeFacturar || rtnMal || (forma === "efectivo" ? !monto || cambio < 0 : !referencia.trim());

  async function cobrar(e?: React.FormEvent) {
    e?.preventDefault();
    if (!sel || deshabilitado) return;
    setError(""); setCobrando(true);
    try {
      const c = await enviar<Cobro>("/caja/cobros", { pedido_id: sel.id, forma_pago: forma, monto_recibido: recibido, referencia, ...cliente });
      setFactura(c); setSel(null); cargar(); onCobro();
    } catch (er) { setError((er as Error).message); } finally { setCobrando(false); }
  }

  const lista = (pedidos ?? []).filter((p) => !busqueda || String(p.numero).includes(busqueda.replace("#", "")) || nombreCliente(p).toLowerCase().includes(busqueda.toLowerCase()));

  return (
    <>
      {turno && (
        <div className="mb-4 flex flex-wrap gap-2 text-sm">
          <span className="inline-flex items-center gap-2 rounded-full bg-white px-3.5 py-1.5 text-slate-600 shadow-suave ring-1 ring-slate-200/70">
            <span className="size-2 animate-pulse rounded-full bg-emerald-500" /> Mi turno: <b className="tabular text-marca-950">{lempiras(turno.total)}</b> en {turno.cobros.length} facturas
          </span>
          {turno.efectivo_esperado !== undefined && (
            <span className="inline-flex items-center gap-2 rounded-full bg-white px-3.5 py-1.5 text-slate-600 shadow-suave ring-1 ring-slate-200/70">
              <Banknote className="size-4 text-marca-600" /> Efectivo en la gaveta: <b className="tabular text-marca-950">{lempiras(turno.efectivo_esperado)}</b>
            </span>
          )}
        </div>
      )}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-[280px_minmax(0,1fr)] lg:grid-cols-[340px_minmax(0,1fr)] xl:gap-6">
        <Tarjeta sinPadding className="min-w-0 md:sticky md:top-[4.5rem] md:self-start xl:top-[5.75rem]">
          <div className="flex items-center gap-2 border-b border-slate-100 p-4">
            <Buscador valor={busqueda} onCambio={setBusqueda} placeholder="N.º de pedido o cliente" className="flex-1" />
            <Boton variante="secundario" onClick={cargar} title="Actualizar" aria-label="Actualizar pedidos" icono={<RefreshCw className="size-4" />} />
          </div>
          {!pedidos ? <Cargando /> : lista.length === 0 ? (
            <Vacio icono={<Receipt />} titulo="No hay pedidos por cobrar" texto="Los pedidos nuevos aparecen aquí solos, con un aviso de sonido." />
          ) : (
            <ul className="max-h-[40vh] divide-y divide-slate-100 overflow-y-auto md:max-h-[calc(100dvh-16rem)]">
              {lista.map((p) => (
                <li key={p.id}>
                  <button onClick={() => elegir(p)} aria-pressed={sel?.id === p.id}
                    className={cx("flex w-full items-center justify-between gap-3 px-4 py-3.5 text-left transition",
                      sel?.id === p.id ? "bg-marca-50 shadow-[inset_4px_0_0_var(--color-acento-600)]" : "hover:bg-slate-50")}>
                    <span className={cx("grid size-10 shrink-0 place-items-center rounded-xl text-xs font-extrabold transition", sel?.id === p.id ? "bg-gradient-to-br from-marca-700 to-marca-950 text-white shadow-md shadow-marca-900/25" : "bg-marca-50 text-marca-700")}><Receipt className="size-[18px]" /></span>
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-bold text-marca-950">Pedido #{p.numero}</p>
                      <p className="truncate text-xs text-slate-500">{nombreCliente(p)} · {hora(p.creado_en)} · {p.pedido_detalle.length} productos</p>
                    </div>
                    <span className="tabular text-sm font-bold text-marca-950">{lempiras(p.total)}</span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </Tarjeta>

        {!sel ? (
          <Tarjeta><Vacio icono={<Wallet />} titulo="Selecciona un pedido" texto="El detalle y el total a cobrar aparecerán aquí." /></Tarjeta>
        ) : (
          <form id="detalle-cobro" onSubmit={cobrar} className="grid min-w-0 scroll-mt-16 grid-cols-1 gap-4 xl:gap-6 2xl:grid-cols-2">
            <Tarjeta titulo={`Pedido #${sel.numero}`} accion={<Etiqueta tono="ambar">Pendiente de cobro</Etiqueta>} sinPadding>
              <div className="px-5 pt-3 text-sm text-slate-600">{nombreCliente(sel)} · Atendió {sel.personal?.nombre ?? "—"}</div>
              <ul className="divide-y divide-slate-100 px-5">
                {sel.pedido_detalle.map((l) => (
                  <li key={l.id} className="flex justify-between gap-3 py-2.5 text-sm">
                    <span>{l.productos?.nombre} <span className="text-slate-500">× {l.cantidad}</span>
                      {l.tipo_precio === "mayor" && <> <Etiqueta tono="azul">Mayor</Etiqueta></>}
                      {l.tipo_precio === "oferta" && <> <Etiqueta tono="violeta">Oferta</Etiqueta></>}</span>
                    <span className="tabular font-medium">{lempiras(l.subtotal)}</span>
                  </li>
                ))}
              </ul>
              <div className="mt-2 flex items-baseline justify-between border-t border-slate-100 bg-gradient-to-r from-marca-50/40 to-marca-50 px-5 py-4">
                <span className="font-bold text-marca-950">Total a cobrar{cliente.registro_exonerado.trim() && " (exonerado, sin ISV)"}</span>
                <span className="tabular text-3xl font-extrabold tracking-tight text-marca-900">{lempiras(total)}</span>
              </div>
            </Tarjeta>

            <Tarjeta titulo="Pago y factura">
              <div className="grid grid-cols-3 gap-2 sm:gap-3" role="radiogroup" aria-label="Forma de pago">
                {FORMAS.map((f) => (
                  <button type="button" key={f.valor} role="radio" aria-checked={forma === f.valor} onClick={() => setForma(f.valor)}
                    className={cx("flex flex-col items-center gap-2 rounded-2xl border-2 px-2 py-4 text-sm font-semibold transition active:scale-95",
                      forma === f.valor ? "border-marca-700 bg-marca-50 text-marca-900 shadow-md shadow-marca-900/10" : "border-slate-200 text-slate-600 hover:border-marca-300 hover:bg-marca-50/40")}>
                    <f.icono className="size-6" /> {f.etiqueta}
                  </button>
                ))}
              </div>

              <div className="mt-5 space-y-4">
                {forma === "efectivo" ? (
                  <>
                    <Campo etiqueta="Monto recibido">
                      <Entrada type="number" step="0.01" min={total} inputMode="decimal" value={monto} onChange={(e) => setMonto(e.target.value)} placeholder={total.toFixed(2)} className="tabular text-lg" autoFocus />
                    </Campo>
                    <div className="flex flex-wrap gap-2">
                      {rapidos.map((v) => (
                        <button type="button" key={v} onClick={() => setMonto(String(v))} className={cx("tabular rounded-xl px-3.5 py-2.5 text-sm font-semibold transition active:scale-95 sm:py-1.5", Number(monto) === v ? "bg-marca-900 text-white shadow-md shadow-marca-900/25" : "bg-marca-50 text-marca-800 ring-1 ring-inset ring-marca-100 hover:bg-marca-100")}>
                          {v === total ? "Exacto" : lempiras(v)}
                        </button>
                      ))}
                    </div>
                    <div aria-live="polite" className={cx("flex items-baseline justify-between rounded-xl px-4 py-3 transition", cambio >= 0 && monto ? "bg-gradient-to-r from-emerald-50 to-emerald-100/60 text-emerald-900 ring-1 ring-emerald-200" : "bg-slate-50 text-slate-600")}>
                      <span className="text-sm font-medium">Cambio a entregar</span>
                      <span className="tabular text-2xl font-extrabold">{monto ? (cambio >= 0 ? lempiras(cambio) : "Falta dinero") : "—"}</span>
                    </div>
                  </>
                ) : (
                  <Campo etiqueta={forma === "tarjeta" ? "Número de voucher / autorización" : "Referencia de la transferencia"}>
                    <Entrada value={referencia} onChange={(e) => setReferencia(e.target.value)} autoFocus />
                  </Campo>
                )}

                <details className="rounded-xl border border-slate-200 px-4 py-3" open={!!cliente.cliente_rtn}>
                  <summary className="cursor-pointer text-sm font-medium text-slate-700">Datos del cliente en la factura</summary>
                  <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <Campo etiqueta="RTN del cliente" ayuda={rtnMal ? "Debe tener 14 números" : "Vacío = consumidor final"}>
                      <Entrada inputMode="numeric" value={cliente.cliente_rtn} onChange={(e) => setCliente({ ...cliente, cliente_rtn: e.target.value })}
                        aria-invalid={rtnMal} className={rtnMal ? "ring-red-400" : ""} />
                    </Campo>
                    <Campo etiqueta="Nombre o razón social"><Entrada value={cliente.cliente_nombre} onChange={(e) => setCliente({ ...cliente, cliente_nombre: e.target.value })} placeholder="CONSUMIDOR FINAL" /></Campo>
                    <Campo etiqueta="Orden de compra exenta"><Entrada value={cliente.orden_compra_exenta} onChange={(e) => setCliente({ ...cliente, orden_compra_exenta: e.target.value })} /></Campo>
                    <Campo etiqueta="Registro de exonerado" ayuda="Si lo llenas, se cobra sin ISV"><Entrada value={cliente.registro_exonerado} onChange={(e) => setCliente({ ...cliente, registro_exonerado: e.target.value })} /></Campo>
                    <Campo etiqueta="Registro SAG"><Entrada value={cliente.registro_sag} onChange={(e) => setCliente({ ...cliente, registro_sag: e.target.value })} /></Campo>
                  </div>
                </details>

                {error && <Aviso onCerrar={() => setError("")}>{error}</Aviso>}
                <Boton type="submit" tamano="lg" variante="acento" className="w-full" cargando={cobrando} disabled={deshabilitado}>
                  Confirmar cobro de {lempiras(total)}
                </Boton>
                <p className="text-center text-xs text-slate-500">Presiona Enter para confirmar</p>
              </div>
            </Tarjeta>
          </form>
        )}
      </div>

      <Modal abierto={!!factura} titulo="Cobro confirmado" descripcion="La venta quedó registrada y el inventario se descontó." onCerrar={() => setFactura(null)}
        pie={<><Boton variante="secundario" onClick={() => setFactura(null)}>Cerrar</Boton><Boton icono={<Printer className="size-4" />} onClick={() => window.print()} autoFocus>Imprimir factura</Boton></>}>
        {factura && <FacturaParaImprimir cobro={factura} />}
      </Modal>
    </>
  );
}

/* ====================== Facturas emitidas: reimprimir, anular, devolver ====================== */
interface FacturaCorta {
  id: number; factura: string; total: number; forma_pago: string; estado: string; cobrado_en: string;
  cliente_nombre: string | null; cliente_rtn: string | null; personal: { nombre: string } | null; pedidos: { numero: number } | null;
  devoluciones: { total: number }[];
}

function Facturas() {
  const [lista, setLista] = useState<FacturaCorta[] | null>(null);
  const [q, setQ] = useState("");
  const [dia, setDia] = useState(hoy());
  const [error, setError] = useState("");
  const [abierta, setAbierta] = useState<Cobro | null>(null);
  const [anular, setAnular] = useState(false);
  const [devolver, setDevolver] = useState(false);

  const cargar = useCallback(async () => {
    try {
      const p = new URLSearchParams();
      if (q) p.set("q", q); if (dia) p.set("dia", dia);
      setLista(await api<FacturaCorta[]>(`/caja/cobros?${p}`));
    } catch (e) { setError((e as Error).message); }
  }, [q, dia]);
  useEffect(() => { const t = setTimeout(cargar, 250); return () => clearTimeout(t); }, [cargar]);

  async function abrir(id: number) {
    try { setAbierta(await api<Cobro>(`/caja/cobros/${id}`)); } catch (e) { setError((e as Error).message); }
  }

  return (
    <Tarjeta sinPadding>
      <div className="flex flex-wrap items-center gap-3 border-b border-slate-100 p-4">
        <Buscador valor={q} onCambio={setQ} placeholder="N.º de factura, cliente o RTN" className="w-full max-w-sm" />
        <Entrada type="date" value={dia} onChange={(e) => setDia(e.target.value)} max={hoy()} className="max-w-44" aria-label="Día" />
        {dia && <Boton variante="fantasma" tamano="sm" onClick={() => setDia("")}>Todos los días</Boton>}
      </div>
      {error && <div className="p-4 pb-0"><Aviso onCerrar={() => setError("")}>{error}</Aviso></div>}
      {!lista ? <Cargando /> : (
        <Tabla columnas={["Factura", "Fecha", "Cliente", "Forma de pago", "Total", "Estado", ""]}
          vacio={lista.length === 0 && <Vacio icono={<FileText />} titulo="No hay facturas" texto="Prueba con otro día o búsqueda." />}>
          {lista.map((f) => (
            <tr key={f.id} className="hover:bg-slate-50">
              <Td className="font-mono text-xs font-medium">{f.factura}</Td>
              <Td className="whitespace-nowrap text-slate-600">{fechaHora(f.cobrado_en)}</Td>
              <Td>{f.cliente_nombre}{f.cliente_rtn && <span className="block text-xs text-slate-500">RTN {f.cliente_rtn}</span>}</Td>
              <Td>{NOMBRE_PAGO[f.forma_pago]}</Td>
              <Td className="tabular font-medium">{lempiras(f.total)}</Td>
              <Td>
                {f.estado === "anulada" ? <Etiqueta tono="rojo">Anulada</Etiqueta>
                  : f.devoluciones.length ? <Etiqueta tono="ambar">Con devolución</Etiqueta> : <Etiqueta tono="verde">Vigente</Etiqueta>}
              </Td>
              <Td><Boton tamano="sm" variante="fantasma" onClick={() => abrir(f.id)}>Ver</Boton></Td>
            </tr>
          ))}
        </Tabla>
      )}

      <Modal abierto={!!abierta && !anular && !devolver} titulo={`Factura ${abierta?.factura ?? ""}`} onCerrar={() => setAbierta(null)}
        pie={abierta && <>
          {abierta.estado === "vigente" && abierta.devoluciones.length === 0 &&
            <Boton variante="peligro" icono={<XCircle className="size-4" />} onClick={() => setAnular(true)}>Anular</Boton>}
          {abierta.estado === "vigente" &&
            <Boton variante="secundario" icono={<RotateCcw className="size-4" />} onClick={() => setDevolver(true)}>Devolución</Boton>}
          <Boton icono={<Printer className="size-4" />} onClick={() => window.print()}>Reimprimir</Boton>
        </>}>
        {abierta && <>
          {abierta.devoluciones.length > 0 && (
            <Aviso tipo="info">Devoluciones: {abierta.devoluciones.map((d) => `${lempiras(d.total)} (${d.motivo})`).join(" · ")}</Aviso>
          )}
          <FacturaParaImprimir cobro={abierta} />
        </>}
      </Modal>

      <Confirmar abierto={anular} titulo={`Anular factura ${abierta?.factura ?? ""}`} peligro pedirMotivo boton="Anular factura"
        texto={<p className="flex gap-2"><AlertTriangle className="size-5 shrink-0 text-amber-500" />La factura queda registrada como anulada (no se borra), los productos regresan al inventario y se descuenta del cierre de caja. Devuelve el dinero al cliente.</p>}
        onCerrar={() => setAnular(false)}
        onConfirmar={async (motivo) => { const c = await enviar<Cobro>(`/caja/cobros/${abierta!.id}/anular`, { motivo }); setAbierta(c); cargar(); }} />

      <Devolucion cobro={devolver ? abierta : null} onCerrar={() => setDevolver(false)} onHecha={(c) => { setAbierta(c); setDevolver(false); cargar(); }} />
    </Tarjeta>
  );
}

function Devolucion({ cobro, onCerrar, onHecha }: { cobro: Cobro | null; onCerrar: () => void; onHecha: (c: Cobro) => void }) {
  const [cant, setCant] = useState<Record<number, string>>({});
  const [motivo, setMotivo] = useState("");
  const [reingresa, setReingresa] = useState(true);
  const [error, setError] = useState("");
  const [cargando, setCargando] = useState(false);
  useEffect(() => { setCant({}); setMotivo(""); setReingresa(true); setError(""); }, [cobro]);
  if (!cobro) return null;
  const lineas = cobro.pedidos.pedido_detalle;
  const factor = Number(cobro.total) / lineas.reduce((s, l) => s + Number(l.subtotal), 0 || 1);
  const total = lineas.reduce((s, l) => s + Number(cant[l.id] || 0) * Number(l.precio_unitario) * factor, 0);

  async function guardar(e: React.FormEvent) {
    e.preventDefault(); setError(""); setCargando(true);
    try {
      onHecha(await enviar<Cobro>(`/caja/cobros/${cobro!.id}/devolucion`, {
        motivo, reingresa, lineas: lineas.map((l) => ({ detalle_id: l.id, cantidad: Number(cant[l.id] || 0) })).filter((l) => l.cantidad > 0),
      }));
    } catch (er) { setError((er as Error).message); } finally { setCargando(false); }
  }
  return (
    <Modal abierto titulo={`Devolución de la factura ${cobro.factura}`} descripcion="Escribe cuántas unidades devuelve el cliente de cada producto." onCerrar={onCerrar} ancho="max-w-xl">
      <form onSubmit={guardar} className="space-y-4">
        <table className="w-full text-sm">
          <thead><tr className="border-b text-left text-xs uppercase text-slate-500"><th className="py-2">Producto</th><th className="text-right">Vendidos</th><th className="text-right">A devolver</th></tr></thead>
          <tbody className="divide-y divide-slate-100">
            {lineas.map((l) => {
              const max = l.cantidad - l.cantidad_devuelta;
              return (
                <tr key={l.id}>
                  <td className="py-2">{l.productos?.nombre}<span className="block text-xs text-slate-500">{lempiras(l.precio_unitario)} c/u{l.cantidad_devuelta ? ` · ya devolvió ${l.cantidad_devuelta}` : ""}</span></td>
                  <td className="tabular text-right">{l.cantidad}</td>
                  <td className="py-2 text-right"><Entrada type="number" min="0" max={max} step="1" disabled={max === 0} value={cant[l.id] ?? ""}
                    onChange={(e) => setCant({ ...cant, [l.id]: e.target.value })} className="tabular ml-auto w-20 text-right" aria-label={`Cantidad a devolver de ${l.productos?.nombre}`} /></td>
                </tr>
              );
            })}
          </tbody>
        </table>
        <Campo etiqueta="Motivo"><AreaTexto required value={motivo} onChange={(e) => setMotivo(e.target.value)} placeholder="Ej. Producto vencido, empaque dañado" /></Campo>
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" className="accent-marca-700" checked={reingresa} onChange={(e) => setReingresa(e.target.checked)} />
          El producto está en buen estado y regresa al inventario
        </label>
        <div className="flex items-baseline justify-between rounded-lg bg-amber-50 px-4 py-3 text-amber-900">
          <span className="text-sm font-medium">Devolver al cliente ({NOMBRE_PAGO[cobro.forma_pago].toLowerCase()})</span>
          <span className="tabular text-xl font-semibold">{lempiras(total)}</span>
        </div>
        {error && <Aviso>{error}</Aviso>}
        <div className="flex justify-end gap-2"><Boton type="button" variante="secundario" onClick={onCerrar}>Volver</Boton><Boton type="submit" cargando={cargando} disabled={total <= 0}>Registrar devolución</Boton></div>
      </form>
    </Modal>
  );
}
