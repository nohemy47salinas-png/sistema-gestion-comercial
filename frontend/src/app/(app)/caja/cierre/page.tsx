"use client";

import { useCallback, useEffect, useState } from "react";
import { CheckCircle2, Lock, Printer } from "lucide-react";
import { api, enviar } from "@/lib/api";
import { usePerfil } from "@/lib/sesion";
import { fecha, fechaHora, hora, lempiras, NOMBRE_PAGO } from "@/lib/formato";
import {
  AreaTexto, Aviso, Boton, Campo, Cargando, cx, Encabezado, Entrada, ESTADO_CIERRE, Etiqueta, Modal, Pestanas, Selector, Tabla, Tarjeta, Td, Vacio,
} from "@/components/ui";

interface Turno {
  cobros: { id: number; numero_factura: number; total: number; forma_pago: string; cobrado_en: string; pedidos: { numero: number } }[];
  efectivo: number; transferencia: number; tarjeta: number; total: number;
}
interface Cierre {
  id: number; fecha: string; creado_en: string; estado: string; observaciones: string | null;
  total_efectivo: number; total_transferencia: number; total_tarjeta: number; total: number;
  efectivo_contado: number | null; transferencia_contado: number | null; tarjeta_contado: number | null; fondo_inicial: number;
  cajera: { nombre: string } | null; revisor: { nombre: string } | null; revisado_en: string | null;
  cobros?: (CobroCierre | { count: number })[];
}

interface CobroCierre { id: number; numero_factura: number; total: number; forma_pago: string; referencia: string | null; cobrado_en: string; pedidos: { numero: number } }

const FORMAS = ["efectivo", "tarjeta", "transferencia"] as const;
type Forma = (typeof FORMAS)[number];

const esperado = (c: Cierre, f: Forma) => Number(c[`total_${f}`]);
const contado = (c: Cierre, f: Forma) => Number(c[`${f}_contado`] ?? c[`total_${f}`]);
const diferenciaTotal = (c: Cierre) => FORMAS.reduce((s, f) => s + contado(c, f) - esperado(c, f), 0);

function Diferencia({ valor }: { valor: number }) {
  const v = Math.round(valor * 100) / 100;
  if (v === 0) return <Etiqueta tono="verde">Sin diferencia</Etiqueta>;
  return <Etiqueta tono={v < 0 ? "rojo" : "ambar"}>{v > 0 ? "+" : ""}{lempiras(v)}</Etiqueta>;
}
function EstadoCuadre({ valor }: { valor: number }) {
  const v = Math.round(valor * 100) / 100;
  return v === 0 ? <Etiqueta tono="verde">Exacto</Etiqueta> : v < 0 ? <Etiqueta tono="rojo">Con faltante</Etiqueta> : <Etiqueta tono="ambar">Con sobrante</Etiqueta>;
}

export default function CierreCaja() {
  const perfil = usePerfil();
  const admin = perfil.rol === "administradora";
  const [vista, setVista] = useState<"turno" | "historial">("turno");
  const [turno, setTurno] = useState<Turno | null>(null);
  const [cierres, setCierres] = useState<Cierre[] | null>(null);
  const [contados, setContados] = useState<Record<Forma, string>>({ efectivo: "", tarjeta: "", transferencia: "" });
  const [fondo, setFondo] = useState("");
  const [obs, setObs] = useState("");
  const [filtro, setFiltro] = useState("");
  const [error, setError] = useState("");
  const [cerrando, setCerrando] = useState(false);
  const [detalle, setDetalle] = useState<Cierre | null>(null);

  const cargar = useCallback(async () => {
    try {
      const [t, c] = await Promise.all([api<Turno>("/caja/turno"), api<Cierre[]>(`/caja/cierres${filtro ? `?estado=${filtro}` : ""}`)]);
      setTurno(t); setCierres(c);
    } catch (e) { setError((e as Error).message); }
  }, [filtro]);
  useEffect(() => { cargar(); }, [cargar]);

  async function cerrar() {
    if (!window.confirm("¿Confirmas el cierre de caja? Los cobros de tu turno quedarán cerrados.")) return;
    setError(""); setCerrando(true);
    try {
      const c = await enviar<Cierre>("/caja/cierres", {
        efectivo_contado: contados.efectivo, tarjeta_contado: contados.tarjeta, transferencia_contado: contados.transferencia,
        fondo_inicial: fondo, observaciones: obs,
      });
      setContados({ efectivo: "", tarjeta: "", transferencia: "" }); setFondo(""); setObs("");
      setDetalle(c); cargar();
    } catch (e) { setError((e as Error).message); } finally { setCerrando(false); }
  }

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

      {vista === "turno" && (!turno ? <Cargando /> : (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,1fr)_340px] xl:gap-6">
          <Tarjeta titulo="Conteo del turno" sinPadding
            accion={<span className="text-xs text-slate-500">{turno.cobros.length} cobros sin cerrar</span>}>
            <Tabla columnas={["Forma de pago", "Contado", "Monto esperado", "Diferencia"]}>
              {FORMAS.map((f) => {
                const esp = turno[f];
                const cont = contados[f] === "" ? null : Number(contados[f]);
                return (
                  <tr key={f}>
                    <Td className="font-medium">{NOMBRE_PAGO[f]}</Td>
                    <Td><Entrada type="number" step="0.01" min="0" className="tabular max-w-36" placeholder={esp.toFixed(2)}
                      value={contados[f]} onChange={(e) => setContados({ ...contados, [f]: e.target.value })} /></Td>
                    <Td className="tabular">{lempiras(esp)}</Td>
                    <Td>{cont === null ? <span className="text-slate-400">—</span> : <Diferencia valor={cont - esp} />}</Td>
                  </tr>
                );
              })}
              <tr className="bg-slate-50/60 font-semibold">
                <Td>Total</Td>
                <Td className="tabular">{lempiras(FORMAS.reduce((s, f) => s + (contados[f] === "" ? turno[f] : Number(contados[f])), 0))}</Td>
                <Td className="tabular">{lempiras(turno.total)}</Td>
                <Td><Diferencia valor={FORMAS.reduce((s, f) => s + (contados[f] === "" ? 0 : Number(contados[f]) - turno[f]), 0)} /></Td>
              </tr>
            </Tabla>
            <div className="border-t border-slate-100 p-5">
              <p className="mb-2 text-sm font-medium text-slate-700">Cobros del turno</p>
              {turno.cobros.length === 0 ? <p className="text-sm text-slate-500">No hay cobros pendientes de cierre.</p> : (
                <ul className="max-h-60 divide-y divide-slate-100 overflow-y-auto text-sm">
                  {turno.cobros.map((c) => (
                    <li key={c.id} className="flex justify-between py-2">
                      <span>Factura #{c.numero_factura} · Pedido #{c.pedidos?.numero} · <span className="text-slate-500">{NOMBRE_PAGO[c.forma_pago]} {hora(c.cobrado_en)}</span></span>
                      <span className="tabular font-medium">{lempiras(c.total)}</span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </Tarjeta>

          <Tarjeta titulo="Cerrar caja">
            <div className="space-y-4">
              <Campo etiqueta="Fondo de caja inicial" ayuda="El dinero con el que empezó la caja (no se suma a las ventas).">
                <Entrada type="number" step="0.01" min="0" value={fondo} onChange={(e) => setFondo(e.target.value)} placeholder="0.00" className="tabular" />
              </Campo>
              <Campo etiqueta="Observaciones (opcional)"><AreaTexto value={obs} onChange={(e) => setObs(e.target.value)} /></Campo>
              <p className="rounded-lg bg-slate-50 px-3 py-2 text-xs text-slate-600">Si dejas un monto contado vacío se toma igual al esperado.</p>
              <Boton tamano="lg" className="w-full" icono={<Lock className="size-4" />} cargando={cerrando}
                disabled={turno.cobros.length === 0} onClick={cerrar}>Cerrar caja · {lempiras(turno.total)}</Boton>
            </div>
          </Tarjeta>
        </div>
      ))}

      {vista === "historial" && (
        <Tarjeta sinPadding>
          <div className="border-b border-slate-100 p-4">
            <Selector value={filtro} onChange={(e) => setFiltro(e.target.value)} className="max-w-60">
              <option value="">Todos los estados</option>
              <option value="pendiente_revision">Pendientes de revisión</option>
              <option value="revisado">Revisados</option>
              <option value="con_observaciones">Con observaciones</option>
            </Selector>
          </div>
          {!cierres ? <Cargando /> : (
            <Tabla columnas={["Corte", "Fecha", "Caja", "Total", "Cuadre", "Revisión", ""]}
              vacio={cierres.length === 0 && <Vacio titulo="Aún no hay cierres de caja" />}>
              {cierres.map((c) => (
                <tr key={c.id} className="hover:bg-slate-50">
                  <Td className="font-medium">#{c.id}</Td>
                  <Td className="whitespace-nowrap text-slate-600">{fechaHora(c.creado_en)}</Td>
                  <Td>{c.cajera?.nombre ?? "—"}</Td>
                  <Td className="tabular font-medium">{lempiras(c.total)}</Td>
                  <Td><EstadoCuadre valor={diferenciaTotal(c)} /></Td>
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

  const cobros = (cierre.cobros ?? []).filter((c): c is CobroCierre => "numero_factura" in c);

  return (
    <Modal abierto titulo={`Corte #${cierre.id}`} onCerrar={onCerrar} ancho="max-w-2xl"
      pie={
        <>
          {admin && cierre.estado === "pendiente_revision" && (
            <>
              <Boton variante="peligro" cargando={guardando} onClick={() => revisar("con_observaciones")}>Marcar con observaciones</Boton>
              <Boton cargando={guardando} icono={<CheckCircle2 className="size-4" />} onClick={() => revisar("revisado")}>Marcar revisado</Boton>
            </>
          )}
          <Boton variante="secundario" icono={<Printer className="size-4" />} onClick={() => window.print()}>Imprimir corte de caja</Boton>
        </>
      }>
      <div className="imprimible space-y-5">
        <div>
          <p className="text-sm text-slate-500">{fechaHora(cierre.creado_en)}</p>
          <p className="text-lg font-semibold">Corte #{cierre.id} · {fecha(cierre.fecha)}</p>
          <p className="text-sm text-slate-600">Realizado por {cierre.cajera?.nombre ?? "—"}</p>
          <div className="mt-2"><Etiqueta tono={ESTADO_CIERRE[cierre.estado][1]}>{ESTADO_CIERRE[cierre.estado][0]}</Etiqueta>
            {cierre.revisor && <span className="ml-2 text-xs text-slate-500">por {cierre.revisor.nombre} · {fechaHora(cierre.revisado_en)}</span>}</div>
        </div>
        <div className="divide-y divide-slate-100 rounded-lg border border-slate-200 text-sm">
          <div className="flex justify-between px-4 py-2.5"><span>Fondo de caja</span><span className="tabular">{lempiras(cierre.fondo_inicial)}</span></div>
          <div className="flex justify-between px-4 py-2.5"><span>Efectivo a entregar (ventas en efectivo)</span><span className="tabular">{lempiras(contado(cierre, "efectivo"))}</span></div>
          <div className="flex justify-between px-4 py-2.5"><span>Cobros incluidos</span><span className="tabular">{cobros.length}</span></div>
        </div>
        <table className="w-full text-sm">
          <thead><tr className="border-b text-right text-slate-500"><th className="py-2 text-left font-medium"></th><th className="font-medium">Contado</th><th className="font-medium">Monto esperado</th><th className="font-medium">Diferencia</th></tr></thead>
          <tbody className="divide-y divide-slate-100">
            {FORMAS.map((f) => (
              <tr key={f} className="text-right">
                <td className="py-3 text-left font-medium">{NOMBRE_PAGO[f]}</td>
                <td className="tabular">{lempiras(contado(cierre, f))}</td>
                <td className="tabular">{lempiras(esperado(cierre, f))}</td>
                <td><Diferencia valor={contado(cierre, f) - esperado(cierre, f)} /></td>
              </tr>
            ))}
            <tr className="text-right font-semibold"><td className="py-3 text-left">Total</td>
              <td className="tabular">{lempiras(FORMAS.reduce((s, f) => s + contado(cierre, f), 0))}</td>
              <td className="tabular">{lempiras(cierre.total)}</td>
              <td><Diferencia valor={diferenciaTotal(cierre)} /></td></tr>
          </tbody>
        </table>
        {cobros.length > 0 && (
          <details className="rounded-lg border border-slate-200 px-4 py-2 text-sm">
            <summary className="cursor-pointer font-medium">Ver {cobros.length} cobros</summary>
            <ul className="mt-2 divide-y divide-slate-100">
              {cobros.map((c) => (
                <li key={c.id} className="flex justify-between py-1.5">
                  <span>Factura #{c.numero_factura} · Pedido #{c.pedidos?.numero} · {NOMBRE_PAGO[c.forma_pago]}{c.referencia ? ` (${c.referencia})` : ""}</span>
                  <span className="tabular">{lempiras(c.total)}</span>
                </li>
              ))}
            </ul>
          </details>
        )}
        {admin && cierre.estado === "pendiente_revision" ? (
          <Campo etiqueta="Observaciones de la revisión"><AreaTexto value={obs} onChange={(e) => setObs(e.target.value)} placeholder="Obligatorio si marcas con observaciones" /></Campo>
        ) : cierre.observaciones && (
          <div className={cx("rounded-lg px-4 py-3 text-sm", cierre.estado === "con_observaciones" ? "bg-red-50 text-red-800" : "bg-slate-50 text-slate-700")}>
            <p className="font-medium">Observaciones</p><p>{cierre.observaciones}</p>
          </div>
        )}
        {error && <Aviso>{error}</Aviso>}
      </div>
    </Modal>
  );
}
