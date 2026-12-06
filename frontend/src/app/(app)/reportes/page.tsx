"use client";

import { useCallback, useEffect, useState } from "react";
import { Banknote, BookOpen, Download, Printer, TrendingDown, TrendingUp, Undo2 } from "lucide-react";
import { api } from "@/lib/api";
import { descargarCSV, fecha, fechaHora, hoy, lempiras, NOMBRE_PAGO, sumarDias } from "@/lib/formato";
import { Aviso, Boton, Campo, Cargando, cx, Encabezado, Entrada, ESTADO_CIERRE, Etiqueta, Indicador, Pestanas, Selector, Tabla, Tarjeta, Td, Vacio } from "@/components/ui";
import { BarrasHorizontales, GraficoBarras } from "@/components/grafico";

interface Reporte {
  desde: string; hasta: string; ventas: number; num_ventas: number; compras: number; num_compras: number; planilla: number;
  ganancia: number; costo_vendido: number; valor_inventario: number; valor_inventario_costo: number;
  anuladas: number; total_anulado: number; devoluciones: number; num_devoluciones: number; isv: number;
  ventas_sin_isv: number; ganancia_bruta: number; gastos: number; gastos_caja: number;
  por_cajera: { nombre: string; cantidad: number; total: number }[];
  por_categoria: { nombre: string; cantidad: number; total: number }[];
  sin_movimiento: { nombre: string; cantidad: number }[];
  por_dia: { dia: string; ventas: number; compras: number }[];
  por_forma_pago: { forma_pago: string; cantidad: number; total: number }[];
  top_productos: { nombre: string; cantidad: number; total: number; ganancia: number }[];
  compras_proveedor: { nombre: string; facturas: number; total: number }[];
  cierres: { id: number; fecha: string; cajera: string; total: number; estado: string; diferencia: number }[];
  existencias_bajas: { nombre: string; cantidad: number; stock_minimo: number }[];
}

const PERIODOS = [
  { etiqueta: "Hoy", rango: () => [hoy(), hoy()] },
  { etiqueta: "7 días", rango: () => [sumarDias(hoy(), -6), hoy()] },
  { etiqueta: "Este mes", rango: () => [`${hoy().slice(0, 8)}01`, hoy()] },
  { etiqueta: "30 días", rango: () => [sumarDias(hoy(), -29), hoy()] },
  { etiqueta: "Este año", rango: () => [`${hoy().slice(0, 4)}-01-01`, hoy()] },
];

interface FilaLibro {
  fecha: string; factura: string; cliente: string; rtn: string | null; estado: string; exento: number; exonerado: number;
  gravado_15: number; isv_15: number; gravado_18: number; isv_18: number; total: number; forma_pago: string;
}
interface FilaBitacora { id: number; tabla: string; registro_id: string; accion: string; antes: Record<string, unknown> | null; despues: Record<string, unknown> | null; usuario: string; creado_en: string }

const NOMBRE_TABLA: Record<string, string> = {
  productos: "Producto", categorias: "Categoría", proveedores: "Proveedor", clientes: "Cliente", personal: "Personal",
  pagos_planilla: "Pago de planilla", documentos: "Documento", configuracion_fiscal: "Datos fiscales", rangos_cai: "Rango CAI",
  cobros: "Factura", pedidos: "Pedido", compras: "Compra", cierres_caja: "Cierre de caja", gastos: "Gasto", impuestos: "Impuesto",
  devoluciones: "Devolución", movimientos_caja: "Movimiento de caja",
};
const NOMBRE_ACCION: Record<string, string> = { insert: "Creó", update: "Cambió", delete: "Borró" };

/** Campos que cambiaron entre antes y después (para la bitácora). */
function cambios(a: Record<string, unknown> | null, d: Record<string, unknown> | null) {
  if (!a || !d) return "";
  return Object.keys(d).filter((k) => !["actualizado_en"].includes(k) && JSON.stringify(a[k]) !== JSON.stringify(d[k]))
    .map((k) => `${k}: ${a[k] ?? "—"} → ${d[k] ?? "—"}`).join(" · ");
}

export default function Reportes() {
  const [vista, setVista] = useState<"resumen" | "libro" | "bitacora">("resumen");
  return (
    <>
      <Encabezado titulo="Reportes" descripcion="Ventas, ganancias, libro de ventas para el contador y bitácora de cambios. Solo consulta, no modifica datos." />
      <Pestanas valor={vista} onCambio={setVista} opciones={[
        { valor: "resumen", etiqueta: "Resumen y ganancias" },
        { valor: "libro", etiqueta: "Libro de ventas (SAR)" },
        { valor: "bitacora", etiqueta: "Bitácora de cambios" },
      ]} />
      {vista === "resumen" ? <Resumen /> : vista === "libro" ? <LibroVentas /> : <Bitacora />}
    </>
  );
}

function LibroVentas() {
  const [desde, setDesde] = useState(`${hoy().slice(0, 8)}01`);
  const [hasta, setHasta] = useState(hoy());
  const [filas, setFilas] = useState<FilaLibro[] | null>(null);
  const [error, setError] = useState("");
  const cargar = useCallback(async () => {
    setError("");
    try { setFilas(await api<FilaLibro[]>(`/reportes/libro-ventas?desde=${desde}&hasta=${hasta}`)); } catch (e) { setError((e as Error).message); }
  }, [desde, hasta]);
  useEffect(() => { cargar(); }, [cargar]);
  const vig = (filas ?? []).filter((f) => f.estado === "vigente");
  const suma = (k: keyof FilaLibro) => vig.reduce((s, f) => s + Number(f[k]), 0);
  function exportar() {
    descargarCSV(`libro-ventas-${desde}-a-${hasta}`, [
      ["Fecha", "Factura", "Cliente", "RTN", "Estado", "Exento", "Exonerado", "Gravado 15%", "ISV 15%", "Gravado 18%", "ISV 18%", "Total", "Forma de pago"],
      ...(filas ?? []).map((f) => [fechaHora(f.fecha, true), f.factura, f.cliente, f.rtn, f.estado, f.exento, f.exonerado, f.gravado_15, f.isv_15, f.gravado_18, f.isv_18, f.total, NOMBRE_PAGO[f.forma_pago]]),
      [], ["Totales (sin anuladas)", "", "", "", "", suma("exento"), suma("exonerado"), suma("gravado_15"), suma("isv_15"), suma("gravado_18"), suma("isv_18"), suma("total")],
    ]);
  }
  return (
    <Tarjeta sinPadding>
      <div className="flex flex-wrap items-end gap-3 border-b border-slate-100 p-4">
        <Campo etiqueta="Desde"><Entrada type="date" value={desde} max={hasta} onChange={(e) => setDesde(e.target.value)} /></Campo>
        <Campo etiqueta="Hasta"><Entrada type="date" value={hasta} min={desde} max={hoy()} onChange={(e) => setHasta(e.target.value)} /></Campo>
        <Boton variante="secundario" icono={<Download className="size-4" />} onClick={exportar} disabled={!filas?.length} className="ml-auto">Exportar para el contador</Boton>
      </div>
      {error && <div className="p-4"><Aviso>{error}</Aviso></div>}
      {!filas ? <Cargando /> : (
        <Tabla columnas={["Fecha", "Factura", "Cliente", "Exento", "Gravado 15%", "ISV 15%", "Gravado 18%", "ISV 18%", "Total"]}
          vacio={filas.length === 0 && <Vacio icono={<BookOpen />} titulo="No hay facturas en este período" />}>
          {filas.map((f) => (
            <tr key={f.factura} className={f.estado === "anulada" ? "text-slate-400" : ""}>
              <Td className="whitespace-nowrap">{fechaHora(f.fecha, true)}</Td>
              <Td className="font-mono text-xs">{f.factura} {f.estado === "anulada" && <Etiqueta tono="rojo">Anulada</Etiqueta>}</Td>
              <Td>{f.cliente}{f.rtn && <span className="block text-xs text-slate-500">RTN {f.rtn}</span>}</Td>
              {(["exento", "gravado_15", "isv_15", "gravado_18", "isv_18", "total"] as const).map((k) => (
                <Td key={k} className={cx("tabular", k === "total" && "font-medium", f.estado === "anulada" && "line-through")}>{lempiras(f[k])}</Td>
              ))}
            </tr>
          ))}
          {vig.length > 0 && (
            <tr className="bg-slate-50 font-semibold"><Td colSpan={3}>Totales ({vig.length} facturas vigentes)</Td>
              {(["exento", "gravado_15", "isv_15", "gravado_18", "isv_18", "total"] as const).map((k) => <Td key={k} className="tabular">{lempiras(suma(k))}</Td>)}</tr>
          )}
        </Tabla>
      )}
    </Tarjeta>
  );
}

function Bitacora() {
  const [tabla, setTabla] = useState("");
  const [filas, setFilas] = useState<FilaBitacora[] | null>(null);
  const [error, setError] = useState("");
  useEffect(() => {
    setFilas(null);
    api<FilaBitacora[]>(`/reportes/bitacora${tabla ? `?tabla=${tabla}` : ""}`).then(setFilas).catch((e) => setError(e.message));
  }, [tabla]);
  return (
    <Tarjeta sinPadding>
      <div className="border-b border-slate-100 p-4">
        <Selector value={tabla} onChange={(e) => setTabla(e.target.value)} className="max-w-60" aria-label="Filtrar por tipo de registro">
          <option value="">Todos los registros</option>
          {Object.entries(NOMBRE_TABLA).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
        </Selector>
      </div>
      {error && <div className="p-4"><Aviso>{error}</Aviso></div>}
      {!filas ? <Cargando /> : (
        <Tabla columnas={["Fecha", "Usuario", "Acción", "Registro", "Qué cambió"]} vacio={filas.length === 0 && <Vacio titulo="Sin cambios registrados" />}>
          {filas.map((f) => (
            <tr key={f.id} className="align-top">
              <Td className="whitespace-nowrap text-slate-600">{fechaHora(f.creado_en)}</Td>
              <Td>{f.usuario}</Td>
              <Td><Etiqueta tono={f.accion === "delete" ? "rojo" : f.accion === "insert" ? "verde" : "azul"}>{NOMBRE_ACCION[f.accion] ?? f.accion}</Etiqueta></Td>
              <Td>{NOMBRE_TABLA[f.tabla] ?? f.tabla} #{f.registro_id}</Td>
              <Td className="max-w-xl break-words text-xs text-slate-600">{f.accion === "update" ? cambios(f.antes, f.despues) : String((f.despues ?? f.antes)?.nombre ?? (f.despues ?? f.antes)?.factura ?? "")}</Td>
            </tr>
          ))}
        </Tabla>
      )}
    </Tarjeta>
  );
}

function Resumen() {
  const [desde, setDesde] = useState(`${hoy().slice(0, 8)}01`);
  const [hasta, setHasta] = useState(hoy());
  const [r, setR] = useState<Reporte | null>(null);
  const [error, setError] = useState("");
  const [cargando, setCargando] = useState(false);

  const cargar = useCallback(async (d: string, h: string) => {
    setError(""); setCargando(true);
    try { setR(await api<Reporte>(`/reportes?desde=${d}&hasta=${h}`)); } catch (e) { setError((e as Error).message); } finally { setCargando(false); }
  }, []);
  useEffect(() => { cargar(desde, hasta); }, []); // eslint-disable-line react-hooks/exhaustive-deps

  function exportar() {
    if (!r) return;
    descargarCSV(`reporte-${r.desde}-a-${r.hasta}`, [
      ["Reporte Bodega Rivera", `${r.desde} a ${r.hasta}`], [],
      ["Ventas facturadas (con ISV)", r.ventas], ["ISV cobrado", r.isv], ["Devoluciones", r.devoluciones], ["Ventas sin ISV (netas)", r.ventas_sin_isv],
      ["Costo de lo vendido", r.costo_vendido], ["Ganancia bruta", r.ganancia_bruta], ["Planilla", r.planilla], ["Gastos", Number(r.gastos) + Number(r.gastos_caja)],
      ["Ganancia neta", r.ganancia], ["Compras del período (inversión en inventario)", r.compras], ["Facturas anuladas", r.anuladas, r.total_anulado], [],
      ["Día", "Ventas", "Compras"], ...r.por_dia.map((d) => [d.dia, d.ventas, d.compras]), [],
      ["Producto más vendido", "Unidades", "Total"], ...r.top_productos.map((t) => [t.nombre, t.cantidad, t.total]), [],
      ["Proveedor", "Facturas", "Total comprado"], ...r.compras_proveedor.map((c) => [c.nombre, c.facturas, c.total]),
    ]);
  }

  const margen = r && Number(r.ventas_sin_isv) > 0 ? (Number(r.ganancia_bruta) / Number(r.ventas_sin_isv)) * 100 : null;

  return (
    <>
      <div className="no-imprimir mb-4 flex justify-end gap-2">
        <Boton variante="secundario" icono={<Download className="size-4" />} onClick={exportar} disabled={!r}>Exportar a Excel</Boton>
        <Boton variante="secundario" icono={<Printer className="size-4" />} onClick={() => window.print()} disabled={!r}>Imprimir</Boton>
      </div>

      <Tarjeta className="no-imprimir mb-6">
        <div className="flex flex-wrap items-end gap-3">
          <div className="flex flex-wrap gap-1.5">
            {PERIODOS.map((p) => {
              const [d, h] = p.rango();
              return (
                <button key={p.etiqueta} onClick={() => { setDesde(d); setHasta(h); cargar(d, h); }}
                  className={cx("rounded-xl px-3.5 py-2 text-sm font-semibold transition", desde === d && hasta === h ? "bg-gradient-to-b from-marca-700 to-marca-900 text-white shadow-md shadow-marca-900/25" : "bg-slate-100 text-slate-700 hover:bg-slate-200")}>
                  {p.etiqueta}
                </button>
              );
            })}
          </div>
          <div className="ml-auto flex flex-wrap items-end gap-3">
            <Campo etiqueta="Desde"><Entrada type="date" value={desde} max={hasta} onChange={(e) => setDesde(e.target.value)} /></Campo>
            <Campo etiqueta="Hasta"><Entrada type="date" value={hasta} min={desde} max={hoy()} onChange={(e) => setHasta(e.target.value)} /></Campo>
            <Boton onClick={() => cargar(desde, hasta)} cargando={cargando}>Generar reporte</Boton>
          </div>
        </div>
      </Tarjeta>

      {error && <Aviso>{error}</Aviso>}
      {!r ? (cargando ? <Cargando /> : null) : (
        <div className="imprimible space-y-6">
          <p className="hidden text-lg font-semibold print:block">Bodega Rivera · Reporte del {fecha(r.desde)} al {fecha(r.hasta)}</p>
          <div className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
            <Indicador etiqueta="Ventas facturadas" valor={lempiras(r.ventas)} detalle={`${r.num_ventas} facturas · ISV ${lempiras(r.isv)}`} icono={<Banknote />} />
            <Indicador etiqueta="Ganancia bruta" valor={lempiras(r.ganancia_bruta)} detalle={`Ventas sin ISV ${lempiras(r.ventas_sin_isv)} − costo ${lempiras(r.costo_vendido)}`}
              icono={<TrendingUp />} tono="sky" />
            <Indicador etiqueta="Ganancia neta" valor={lempiras(r.ganancia)} detalle={`Bruta − planilla ${lempiras(r.planilla)} − gastos ${lempiras(Number(r.gastos) + Number(r.gastos_caja))}`}
              icono={r.ganancia >= 0 ? <TrendingUp /> : <TrendingDown />} tono={r.ganancia >= 0 ? "emerald" : "rose"} />
            <Indicador etiqueta="Devoluciones y anulaciones" valor={lempiras(Number(r.devoluciones) + Number(r.total_anulado))}
              detalle={`${r.num_devoluciones} devoluciones · ${r.anuladas} facturas anuladas`} icono={<Undo2 />} tono="amber" />
          </div>
          <p className="text-xs text-slate-500">Las compras ({lempiras(r.compras)} en {r.num_compras} facturas) no se restan de la ganancia: son inversión en inventario. Se resta el costo de lo que realmente se vendió.</p>

          <div className="grid grid-cols-1 gap-6 xl:grid-cols-3">
            <Tarjeta titulo="Ventas por día" className="xl:col-span-2">
              {r.ventas === 0 ? <Vacio titulo="No hay ventas en este período" /> :
                <GraficoBarras datos={r.por_dia.map((d) => ({ etiqueta: new Date(`${d.dia}T12:00:00`).toLocaleDateString("es-HN", { day: "numeric", month: "short" }), detalle: fecha(d.dia), valor: Number(d.ventas) }))} />}
            </Tarjeta>
            <Tarjeta titulo="Resumen">
              <dl className="space-y-3 text-sm">
                <div className="flex justify-between"><dt className="text-slate-600">Costo de lo vendido</dt><dd className="tabular font-medium">{lempiras(r.costo_vendido)}</dd></div>
                <div className="flex justify-between"><dt className="text-slate-600">Margen bruto</dt><dd className="tabular font-medium">{margen === null ? "—" : `${margen.toFixed(1)}%`}</dd></div>
                <div className="flex justify-between"><dt className="text-slate-600">Venta promedio</dt><dd className="tabular font-medium">{lempiras(r.num_ventas ? r.ventas / r.num_ventas : 0)}</dd></div>
                <div className="flex justify-between"><dt className="text-slate-600">Compras del período</dt><dd className="tabular font-medium">{lempiras(r.compras)}</dd></div>
                <div className="flex justify-between"><dt className="text-slate-600">Inventario al costo</dt><dd className="tabular font-medium">{lempiras(r.valor_inventario_costo)}</dd></div>
                <div className="flex justify-between"><dt className="text-slate-600">Inventario a precio de venta</dt><dd className="tabular font-medium">{lempiras(r.valor_inventario)}</dd></div>
              </dl>
              <p className="mt-4 border-t border-slate-100 pt-3 text-sm font-medium text-slate-700">Por forma de pago</p>
              {r.por_forma_pago.length === 0 ? <p className="mt-2 text-sm text-slate-500">Sin cobros</p> : (
                <div className="mt-3"><BarrasHorizontales datos={r.por_forma_pago.map((f) => ({ etiqueta: NOMBRE_PAGO[f.forma_pago], valor: Number(f.total), extra: `${f.cantidad}` }))} /></div>
              )}
            </Tarjeta>
          </div>

          <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
            <Tarjeta titulo="Productos más vendidos">
              {r.top_productos.length === 0 ? <Vacio titulo="Sin ventas" /> :
                <BarrasHorizontales datos={r.top_productos.map((t) => ({ etiqueta: t.nombre, valor: Number(t.total), extra: `${t.cantidad} u.` }))} />}
            </Tarjeta>
            <Tarjeta titulo="Ventas por categoría">
              {r.por_categoria.length === 0 ? <Vacio titulo="Sin ventas" /> :
                <BarrasHorizontales datos={r.por_categoria.map((t) => ({ etiqueta: t.nombre, valor: Number(t.total), extra: `${t.cantidad} u.` }))} />}
            </Tarjeta>
            <Tarjeta titulo="Ventas por cajera" sinPadding>
              <Tabla columnas={["Cajera", "Facturas", "Total"]} vacio={r.por_cajera.length === 0 && <Vacio titulo="Sin ventas" />}>
                {r.por_cajera.map((c) => <tr key={c.nombre}><Td>{c.nombre}</Td><Td className="tabular">{c.cantidad}</Td><Td className="tabular font-medium">{lempiras(c.total)}</Td></tr>)}
              </Tabla>
            </Tarjeta>
            <Tarjeta titulo="Productos sin ventas en el período" sinPadding>
              <Tabla columnas={["Producto", "Existencias"]} vacio={r.sin_movimiento.length === 0 && <Vacio titulo="Todos los productos con existencias se vendieron" />}>
                {r.sin_movimiento.map((p) => <tr key={p.nombre}><Td>{p.nombre}</Td><Td className="tabular">{p.cantidad}</Td></tr>)}
              </Tabla>
            </Tarjeta>
            <Tarjeta titulo="Compras por proveedor" sinPadding>
              <Tabla columnas={["Proveedor", "Facturas", "Total"]} vacio={r.compras_proveedor.length === 0 && <Vacio titulo="Sin compras" />}>
                {r.compras_proveedor.map((c) => <tr key={c.nombre}><Td>{c.nombre}</Td><Td className="tabular">{c.facturas}</Td><Td className="tabular font-medium">{lempiras(c.total)}</Td></tr>)}
              </Tabla>
            </Tarjeta>
            <Tarjeta titulo="Cierres de caja" sinPadding>
              <Tabla columnas={["Fecha", "Cajera", "Total", "Diferencia", "Revisión"]} vacio={r.cierres.length === 0 && <Vacio titulo="Sin cierres" />}>
                {r.cierres.map((c) => (
                  <tr key={c.id}><Td>{fecha(c.fecha)}</Td><Td>{c.cajera}</Td><Td className="tabular">{lempiras(c.total)}</Td>
                    <Td className={cx("tabular", Number(c.diferencia) < 0 ? "text-red-600" : Number(c.diferencia) > 0 ? "text-amber-700" : "text-slate-500")}>{lempiras(c.diferencia)}</Td>
                    <Td><Etiqueta tono={ESTADO_CIERRE[c.estado][1]}>{ESTADO_CIERRE[c.estado][0]}</Etiqueta></Td></tr>
                ))}
              </Tabla>
            </Tarjeta>
            <Tarjeta titulo="Existencias bajas (hoy)" sinPadding>
              <Tabla columnas={["Producto", "Existencias", "Mínimo"]} vacio={r.existencias_bajas.length === 0 && <Vacio titulo="Todo en orden" />}>
                {r.existencias_bajas.map((e) => <tr key={e.nombre}><Td>{e.nombre}</Td><Td><Etiqueta tono={e.cantidad <= 0 ? "rojo" : "ambar"}>{e.cantidad}</Etiqueta></Td><Td className="tabular">{e.stock_minimo}</Td></tr>)}
              </Tabla>
            </Tarjeta>
          </div>
        </div>
      )}
    </>
  );
}
