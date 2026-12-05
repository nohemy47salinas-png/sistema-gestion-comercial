"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { CheckCircle2, Lock, Printer } from "lucide-react";
import { api, enviar } from "@/lib/api";
import { usePerfil } from "@/lib/sesion";
import { fecha, fechaHora, hora, lempiras, NOMBRE_PAGO } from "@/lib/formato";
import {
  AreaTexto, Aviso, Boton, Campo, Cargando, Confirmar, cx, Encabezado, Entrada, ESTADO_CIERRE, Etiqueta, Modal, Pestanas, Selector,
  Tabla, Tarjeta, Td, Vacio,
} from "@/components/ui";

interface CobroTurno { id: number; factura: string; total: number; forma_pago: string; referencia?: string | null; estado: string; cobrado_en: string; pedidos: { numero: number } | null }
interface MovCaja { id: number; tipo: string; monto: number; motivo: string; creado_en: string }
interface DevCaja { id: number; total: number; forma_pago: string; motivo: string; creado_en: string; cobros: { factura: string } | null }
interface Turno {
  abierto: { id: number; fondo_inicial: number; abierto_en: string } | null;
  cobros: CobroTurno[]; movimientos: MovCaja[]; devoluciones: DevCaja[];
  efectivo: number; tarjeta: number; transferencia: number; total: number;
  retiros?: number; gastos?: number; ingresos?: number; efectivo_esperado?: number;
}
interface Cierre {
  id: number; fecha: string; abierto_en: string | null; cerrado_en: string | null; creado_en: string; estado: string; observaciones: string | null;
  fondo_inicial: number; total_efectivo: number; total_transferencia: number; total_tarjeta: number; total: number;
  total_retiros: number; total_gastos: number; total_ingresos: number; total_devoluciones: number; total_anulado: number;
  efectivo_esperado: number; diferencia: number;
  efectivo_contado: number | null; transferencia_contado: number | null; tarjeta_contado: number | null;
  cajera: { nombre: string } | null; revisor: { nombre: string } | null; revisado_en: string | null;
  cobros?: CobroTurno[]; movimientos?: MovCaja[]; devoluciones?: DevCaja[];
}

const BILLETES = [500, 200, 100, 50, 20, 10, 5, 2, 1];
const NOMBRE_MOV: Record<string, string> = { retiro: "Retiro", gasto: "Gasto", ingreso: "Ingreso" };

function Diferencia({ valor }: { valor: number }) {
  const v = Math.round(valor * 100) / 100;
  if (v === 0) return <Etiqueta tono="verde">Cuadra exacto</Etiqueta>;
  return <Etiqueta tono={v < 0 ? "rojo" : "ambar"}>{v < 0 ? "Faltan " : "Sobran "}{lempiras(Math.abs(v))}</Etiqueta>;
}

export default function CierreCaja() {
  const perfil = usePerfil();
  const admin = perfil.rol === "administradora";
  const [vista, setVista] = useState<"turno" | "historial">("turno");
  const [turno, setTurno] = useState<Turno | null>(null);
  const [cierres, setCierres] = useState<Cierre[] | null>(null);
  const [filtro, setFiltro] = useState("");
  const [error, setError] = useState("");
  const [detalle, setDetalle] = useState<Cierre | null>(null);

  const cargar = useCallback(async () => {
    try {
      const [t, c] = await Promise.all([api<Turno>("/caja/turno"), api<Cierre[]>(`/caja/cierres${filtro ? `?estado=${filtro}` : ""}`)]);
      setTurno(t); setCierres(c);
    } catch (e) { setError((e as Error).message); }
  }, [filtro]);
  useEffect(() => { cargar(); }, [cargar]);

  async function abrir(c: Cierre) {
    try { setDetalle(await api<Cierre>(`/caja/cierres/${c.id}`)); } catch (e) { setError((e as Error).message); }
  }

  const pendientesRevision = cierres?.filter((c) => c.estado === "pendiente_revision").length;

  return (
    <>
      <Encabezado titulo="Cierre de caja" descripcion={admin ? "Cierra tu turno y revisa los cierres de caja del personal." : "Cuenta el dinero, compáralo con lo esperado y entrega el cierre."} />
      <Pestanas valor={vista} onCambio={setVista} opciones={[
        { valor: "turno", etiqueta: "Turno actual" },
        { valor: "historial", etiqueta: admin ? "Cierres y revisión" : "Mis cierres", contador: pendientesRevision || undefined },
      ]} />
      {error && <Aviso onCerrar={() => setError("")}>{error}</Aviso>}

      {vista === "turno" && (!turno ? <Cargando /> : !turno.abierto ? (
        <Tarjeta className="mx-auto max-w-md text-center">
          <p className="font-medium">No tienes una caja abierta.</p>
          <p className="mt-1 text-sm text-slate-500">Abre la caja con el fondo inicial antes de cobrar.</p>
          <Link href="/caja" className="mt-4 inline-block"><Boton>Ir a abrir caja</Boton></Link>
        </Tarjeta>
      ) : <TurnoActual turno={turno} onCerrado={(c) => { setDetalle(c); cargar(); }} />)}

      {vista === "historial" && (
        <Tarjeta sinPadding>
          <div className="border-b border-slate-100 p-4">
            <Selector value={filtro} onChange={(e) => setFiltro(e.target.value)} className="max-w-60" aria-label="Filtrar por estado">
              <option value="">Todos los estados</option>
              <option value="pendiente_revision">Pendientes de revisión</option>
              <option value="revisado">Revisados</option>
              <option value="con_observaciones">Con observaciones</option>
            </Selector>
          </div>
          {!cierres ? <Cargando /> : (
            <Tabla columnas={["Cierre", "Cerrado", "Cajera", "Ventas", "Cuadre", "Revisión", ""]}
              vacio={cierres.length === 0 && <Vacio titulo="Aún no hay cierres de caja" />}>
              {cierres.map((c) => (
                <tr key={c.id} className="hover:bg-slate-50">
                  <Td className="font-medium">#{c.id}</Td>
                  <Td className="whitespace-nowrap text-slate-600">{fechaHora(c.cerrado_en ?? c.creado_en)}</Td>
                  <Td>{c.cajera?.nombre ?? "—"}</Td>
                  <Td className="tabular font-medium">{lempiras(c.total)}</Td>
                  <Td><Diferencia valor={Number(c.diferencia)} /></Td>
                  <Td><Etiqueta tono={ESTADO_CIERRE[c.estado][1]}>{ESTADO_CIERRE[c.estado][0]}</Etiqueta></Td>
                  <Td><Boton tamano="sm" variante="fantasma" onClick={() => abrir(c)}>{admin && c.estado === "pendiente_revision" ? "Revisar" : "Ver"}</Boton></Td>
                </tr>
              ))}
            </Tabla>
          )}
        </Tarjeta>
      )}

      <DetalleCierre cierre={detalle} admin={admin} onCerrar={() => setDetalle(null)} onRevisado={(c) => { setDetalle(c); cargar(); }} />
    </>
  );
}

/* ====================== Turno actual: conteo y cierre ====================== */
function TurnoActual({ turno, onCerrado }: { turno: Turno; onCerrado: (c: Cierre) => void }) {
  const [billetes, setBilletes] = useState<Record<number, string>>({});
  const [efectivoDirecto, setEfectivoDirecto] = useState("");
  const [porBilletes, setPorBilletes] = useState(true);
  const [tarjeta, setTarjeta] = useState("");
  const [transferencia, setTransferencia] = useState("");
  const [obs, setObs] = useState("");
  const [confirmar, setConfirmar] = useState(false);

  const sumaBilletes = BILLETES.reduce((s, b) => s + b * Number(billetes[b] || 0), 0);
  const efectivo = porBilletes ? (Object.values(billetes).some((v) => v !== "") ? String(sumaBilletes) : "") : efectivoDirecto;
  const esperado = turno.efectivo_esperado ?? 0;
  const completo = efectivo !== "" && tarjeta !== "" && transferencia !== "";
  const dif = completo ? Number(efectivo) - esperado + Number(tarjeta) - turno.tarjeta + Number(transferencia) - turno.transferencia : 0;

  async function cerrar() {
    const c = await enviar<Cierre>("/caja/cierres", {
      efectivo_contado: efectivo, tarjeta_contado: tarjeta, transferencia_contado: transferencia, observaciones: obs,
    });
    onCerrado(c);
  }

  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,1fr)_360px] xl:gap-6">
      <div className="space-y-4">
        <Tarjeta titulo="1. Cuenta el efectivo de la gaveta" accion={
          <button className="text-xs font-medium text-emerald-700 hover:underline" onClick={() => setPorBilletes(!porBilletes)}>
            {porBilletes ? "Escribir el total directo" : "Contar por billetes"}
          </button>}>
          {porBilletes ? (
            <div className="grid grid-cols-3 gap-3 sm:grid-cols-5">
              {BILLETES.map((b) => (
                <Campo key={b} etiqueta={`L ${b}`}>
                  <Entrada type="number" min="0" step="1" inputMode="numeric" value={billetes[b] ?? ""} placeholder="0"
                    onChange={(e) => setBilletes({ ...billetes, [b]: e.target.value })} className="tabular" />
                </Campo>
              ))}
              <div className="col-span-full flex justify-between rounded-lg bg-slate-50 px-4 py-2 text-sm">
                <span>Total contado</span><span className="tabular font-semibold">{lempiras(sumaBilletes)}</span>
              </div>
            </div>
          ) : (
            <Campo etiqueta="Efectivo contado (L)">
              <Entrada type="number" min="0" step="0.01" inputMode="decimal" value={efectivoDirecto} onChange={(e) => setEfectivoDirecto(e.target.value)} className="tabular max-w-48" />
            </Campo>
          )}
          <p className="mt-3 text-xs text-slate-500">Cuenta todo el dinero de la gaveta, incluido el fondo inicial.</p>
        </Tarjeta>

        <Tarjeta titulo="2. Suma los vouchers de tarjeta y las transferencias">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Campo etiqueta="Total de vouchers de tarjeta (L)" ayuda={`El sistema registra ${lempiras(turno.tarjeta)}`}>
              <Entrada type="number" min="0" step="0.01" inputMode="decimal" value={tarjeta} onChange={(e) => setTarjeta(e.target.value)} className="tabular" />
            </Campo>
            <Campo etiqueta="Total de transferencias recibidas (L)" ayuda={`El sistema registra ${lempiras(turno.transferencia)}`}>
              <Entrada type="number" min="0" step="0.01" inputMode="decimal" value={transferencia} onChange={(e) => setTransferencia(e.target.value)} className="tabular" />
            </Campo>
          </div>
        </Tarjeta>

        <Tarjeta titulo={`Movimientos del turno (${turno.cobros.length} facturas)`} sinPadding>
          <ul className="max-h-72 divide-y divide-slate-100 overflow-y-auto px-5 text-sm">
            {turno.cobros.map((c) => (
              <li key={`c${c.id}`} className="flex justify-between gap-3 py-2">
                <span>{c.factura} · <span className="text-slate-500">{NOMBRE_PAGO[c.forma_pago]} {hora(c.cobrado_en)}</span> {c.estado === "anulada" && <Etiqueta tono="rojo">Anulada</Etiqueta>}</span>
                <span className={cx("tabular font-medium", c.estado === "anulada" && "text-slate-400 line-through")}>{lempiras(c.total)}</span>
              </li>
            ))}
            {turno.devoluciones.map((d) => (
              <li key={`d${d.id}`} className="flex justify-between gap-3 py-2 text-amber-800">
                <span>Devolución {d.cobros?.factura} · {d.motivo}</span><span className="tabular">−{lempiras(d.total)}</span>
              </li>
            ))}
            {turno.movimientos.map((m) => (
              <li key={`m${m.id}`} className="flex justify-between gap-3 py-2 text-slate-700">
                <span>{NOMBRE_MOV[m.tipo]} · {m.motivo}</span><span className="tabular">{m.tipo === "ingreso" ? "+" : "−"}{lempiras(m.monto)}</span>
              </li>
            ))}
            {turno.cobros.length + turno.movimientos.length === 0 && <li className="py-3 text-slate-500">Todavía no hay movimientos.</li>}
          </ul>
        </Tarjeta>
      </div>

      <Tarjeta titulo="3. Cerrar caja" className="lg:sticky lg:top-6 lg:self-start">
        <dl className="space-y-1.5 text-sm">
          <div className="flex justify-between"><dt className="text-slate-600">Fondo inicial</dt><dd className="tabular">{lempiras(turno.abierto!.fondo_inicial)}</dd></div>
          <div className="flex justify-between"><dt className="text-slate-600">+ Ventas en efectivo</dt><dd className="tabular">{lempiras(turno.efectivo)}</dd></div>
          {!!turno.ingresos && <div className="flex justify-between"><dt className="text-slate-600">+ Ingresos</dt><dd className="tabular">{lempiras(turno.ingresos)}</dd></div>}
          {!!turno.retiros && <div className="flex justify-between"><dt className="text-slate-600">− Retiros</dt><dd className="tabular">{lempiras(turno.retiros)}</dd></div>}
          {!!turno.gastos && <div className="flex justify-between"><dt className="text-slate-600">− Gastos</dt><dd className="tabular">{lempiras(turno.gastos)}</dd></div>}
          <div className="flex justify-between border-t border-slate-100 pt-1.5 font-semibold"><dt>Efectivo esperado</dt><dd className="tabular">{lempiras(esperado)}</dd></div>
          <div className="flex justify-between"><dt className="text-slate-600">Efectivo contado</dt><dd className="tabular">{efectivo === "" ? "—" : lempiras(efectivo)}</dd></div>
        </dl>
        <div className="my-4 flex items-center justify-between rounded-lg bg-slate-50 px-4 py-3" aria-live="polite">
          <span className="text-sm font-medium">Resultado</span>
          {completo ? <Diferencia valor={dif} /> : <span className="text-sm text-slate-500">Completa el conteo</span>}
        </div>
        <Campo etiqueta={dif !== 0 && completo ? "Explica la diferencia" : "Observaciones (opcional)"}>
          <AreaTexto value={obs} onChange={(e) => setObs(e.target.value)} required={completo && Math.abs(dif) >= 0.01} />
        </Campo>
        <Boton tamano="lg" className="mt-4 w-full" icono={<Lock className="size-4" />} disabled={!completo || (Math.abs(dif) >= 0.01 && !obs.trim())}
          onClick={() => setConfirmar(true)}>Cerrar caja</Boton>
        {!completo && <p className="mt-2 text-center text-xs text-slate-500">Escribe lo contado en las tres formas de pago (aunque sea 0).</p>}
      </Tarjeta>

      <Confirmar abierto={confirmar} titulo="¿Cerrar la caja?" boton="Sí, cerrar caja" onCerrar={() => setConfirmar(false)} onConfirmar={cerrar}
        texto={<>Se entregará el cierre a la administradora para revisión. Después de cerrar ya no puedes cobrar en este turno; para seguir vendiendo, abre una caja nueva.</>} />
    </div>
  );
}

/* ====================== Detalle e impresión del cierre ====================== */
function DetalleCierre({ cierre, admin, onCerrar, onRevisado }: { cierre: Cierre | null; admin: boolean; onCerrar: () => void; onRevisado: (c: Cierre) => void }) {
  const [obs, setObs] = useState("");
  const [error, setError] = useState("");
  const [guardando, setGuardando] = useState(false);
  useEffect(() => { setObs(cierre?.observaciones ?? ""); setError(""); }, [cierre]);
  if (!cierre) return null;

  async function revisar(estado: string) {
    setError(""); setGuardando(true);
    try { onRevisado(await enviar<Cierre>(`/caja/cierres/${cierre!.id}/revision`, { estado, observaciones: obs }, "PATCH")); }
    catch (e) { setError((e as Error).message); } finally { setGuardando(false); }
  }

  const filas: [string, number | null, number][] = [
    ["Efectivo", cierre.efectivo_contado, cierre.efectivo_esperado],
    ["Tarjeta", cierre.tarjeta_contado, cierre.total_tarjeta],
    ["Transferencia", cierre.transferencia_contado, cierre.total_transferencia],
  ];

  return (
    <Modal abierto titulo={`Cierre de caja #${cierre.id}`} onCerrar={onCerrar} ancho="max-w-2xl"
      pie={
        <>
          {admin && cierre.estado === "pendiente_revision" && (
            <>
              <Boton variante="peligro" cargando={guardando} onClick={() => revisar("con_observaciones")}>Marcar con observaciones</Boton>
              <Boton cargando={guardando} icono={<CheckCircle2 className="size-4" />} onClick={() => revisar("revisado")}>Marcar revisado</Boton>
            </>
          )}
          <Boton variante="secundario" icono={<Printer className="size-4" />} onClick={() => window.print()}>Imprimir cierre</Boton>
        </>
      }>
      <div className="imprimible space-y-5">
        <div>
          <p className="text-lg font-semibold">Cierre #{cierre.id} · {fecha(cierre.fecha)}</p>
          <p className="text-sm text-slate-600">{cierre.cajera?.nombre ?? "—"} · Abrió {fechaHora(cierre.abierto_en)} · Cerró {fechaHora(cierre.cerrado_en)}</p>
          <div className="mt-2"><Etiqueta tono={ESTADO_CIERRE[cierre.estado][1]}>{ESTADO_CIERRE[cierre.estado][0]}</Etiqueta>
            {cierre.revisor && <span className="ml-2 text-xs text-slate-500">por {cierre.revisor.nombre} · {fechaHora(cierre.revisado_en)}</span>}</div>
        </div>
        <dl className="divide-y divide-slate-100 rounded-lg border border-slate-200 text-sm">
          {([
            ["Fondo inicial", cierre.fondo_inicial], ["Ventas en efectivo", cierre.total_efectivo], ["Ingresos", cierre.total_ingresos],
            ["Retiros", -cierre.total_retiros], ["Gastos", -cierre.total_gastos], ["Devoluciones (todas las formas)", -cierre.total_devoluciones],
            ["Facturas anuladas (no suman)", cierre.total_anulado],
          ] as [string, number][]).map(([k, v]) => (
            <div key={k} className="flex justify-between px-4 py-2"><dt>{k}</dt><dd className="tabular">{lempiras(v)}</dd></div>
          ))}
        </dl>
        <table className="w-full text-sm">
          <thead><tr className="border-b text-right text-slate-500"><th className="py-2 text-left font-medium" /><th className="font-medium">Contado</th><th className="font-medium">Esperado</th><th className="font-medium">Diferencia</th></tr></thead>
          <tbody className="divide-y divide-slate-100">
            {filas.map(([k, cont, esp]) => (
              <tr key={k} className="text-right">
                <td className="py-3 text-left font-medium">{k}</td>
                <td className="tabular">{lempiras(cont)}</td>
                <td className="tabular">{lempiras(esp)}</td>
                <td><Diferencia valor={Number(cont ?? 0) - Number(esp)} /></td>
              </tr>
            ))}
            <tr className="text-right font-semibold"><td className="py-3 text-left">Total</td><td /><td /><td><Diferencia valor={Number(cierre.diferencia)} /></td></tr>
          </tbody>
        </table>
        {(cierre.cobros?.length ?? 0) > 0 && (
          <details className="rounded-lg border border-slate-200 px-4 py-2 text-sm">
            <summary className="cursor-pointer font-medium">Ver {cierre.cobros!.length} facturas</summary>
            <ul className="mt-2 divide-y divide-slate-100">
              {cierre.cobros!.map((c) => (
                <li key={c.id} className="flex justify-between py-1.5">
                  <span>{c.factura} · {NOMBRE_PAGO[c.forma_pago]}{c.referencia ? ` (${c.referencia})` : ""} {c.estado === "anulada" && "· ANULADA"}</span>
                  <span className="tabular">{lempiras(c.total)}</span>
                </li>
              ))}
            </ul>
          </details>
        )}
        {(cierre.movimientos?.length ?? 0) > 0 && (
          <ul className="rounded-lg border border-slate-200 px-4 py-2 text-sm">
            {cierre.movimientos!.map((m) => <li key={m.id} className="flex justify-between py-1"><span>{NOMBRE_MOV[m.tipo]}: {m.motivo}</span><span className="tabular">{lempiras(m.monto)}</span></li>)}
          </ul>
        )}
        {admin && cierre.estado === "pendiente_revision" ? (
          <Campo etiqueta="Observaciones de la revisión"><AreaTexto value={obs} onChange={(e) => setObs(e.target.value)} placeholder="Obligatorio si marcas con observaciones" /></Campo>
        ) : cierre.observaciones && (
          <div className={cx("rounded-lg px-4 py-3 text-sm", cierre.estado === "con_observaciones" ? "bg-red-50 text-red-800" : "bg-slate-50 text-slate-700")}>
            <p className="font-medium">Observaciones</p><p>{cierre.observaciones}</p>
          </div>
        )}
        <div className="hidden grid-cols-2 gap-8 pt-10 text-center text-xs print:grid">
          <p className="border-t border-black pt-1">Entregó: {cierre.cajera?.nombre}</p>
          <p className="border-t border-black pt-1">Recibió</p>
        </div>
        {error && <Aviso>{error}</Aviso>}
      </div>
    </Modal>
  );
}
