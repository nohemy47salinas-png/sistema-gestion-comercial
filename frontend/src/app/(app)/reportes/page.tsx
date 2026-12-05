"use client";

import { useCallback, useEffect, useState } from "react";
import { Banknote, Download, Printer, ShoppingBag, TrendingDown, TrendingUp, Users } from "lucide-react";
import { api } from "@/lib/api";
import { descargarCSV, fecha, hoy, lempiras, NOMBRE_PAGO, sumarDias } from "@/lib/formato";
import { Aviso, Boton, Campo, Cargando, cx, Encabezado, Entrada, ESTADO_CIERRE, Etiqueta, Indicador, Tabla, Tarjeta, Td, Vacio } from "@/components/ui";
import { BarrasHorizontales, GraficoBarras } from "@/components/grafico";

interface Reporte {
  desde: string; hasta: string; ventas: number; num_ventas: number; compras: number; num_compras: number; planilla: number;
  ganancia: number; costo_vendido: number; valor_inventario: number;
  por_dia: { dia: string; ventas: number; compras: number }[];
  por_forma_pago: { forma_pago: string; cantidad: number; total: number }[];
  top_productos: { nombre: string; cantidad: number; total: number }[];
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

export default function Reportes() {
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
      ["Ventas cobradas", r.ventas], ["Compras", r.compras], ["Planilla pagada", r.planilla], ["Ganancia", r.ganancia], [],
      ["Día", "Ventas", "Compras"], ...r.por_dia.map((d) => [d.dia, d.ventas, d.compras]), [],
      ["Producto más vendido", "Unidades", "Total"], ...r.top_productos.map((t) => [t.nombre, t.cantidad, t.total]), [],
      ["Proveedor", "Facturas", "Total comprado"], ...r.compras_proveedor.map((c) => [c.nombre, c.facturas, c.total]),
    ]);
  }

  const margen = r && r.ventas > 0 ? ((r.ventas - r.costo_vendido) / r.ventas) * 100 : null;

  return (
    <>
      <Encabezado titulo="Reportes" descripcion="Ventas, compras, inventario, caja y ganancias del período. Solo consulta, no modifica datos."
        acciones={<>
          <Boton variante="secundario" icono={<Download className="size-4" />} onClick={exportar} disabled={!r}>Exportar a Excel</Boton>
          <Boton variante="secundario" icono={<Printer className="size-4" />} onClick={() => window.print()} disabled={!r}>Imprimir</Boton>
        </>} />

      <Tarjeta className="no-imprimir mb-6">
        <div className="flex flex-wrap items-end gap-3">
          <div className="flex flex-wrap gap-1.5">
            {PERIODOS.map((p) => {
              const [d, h] = p.rango();
              return (
                <button key={p.etiqueta} onClick={() => { setDesde(d); setHasta(h); cargar(d, h); }}
                  className={cx("rounded-lg px-3 py-2 text-sm font-medium", desde === d && hasta === h ? "bg-emerald-600 text-white" : "bg-slate-100 text-slate-700 hover:bg-slate-200")}>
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
            <Indicador etiqueta="Ventas cobradas" valor={lempiras(r.ventas)} detalle={`${r.num_ventas} ventas`} icono={<Banknote />} />
            <Indicador etiqueta="Compras" valor={lempiras(r.compras)} detalle={`${r.num_compras} facturas`} icono={<ShoppingBag />} tono="amber" />
            <Indicador etiqueta="Planilla pagada" valor={lempiras(r.planilla)} icono={<Users />} tono="violet" />
            <Indicador etiqueta="Ganancia" valor={lempiras(r.ganancia)} detalle="Ventas − compras − planilla"
              icono={r.ganancia >= 0 ? <TrendingUp /> : <TrendingDown />} tono={r.ganancia >= 0 ? "sky" : "rose"} />
          </div>

          <div className="grid grid-cols-1 gap-6 xl:grid-cols-3">
            <Tarjeta titulo="Ventas por día" className="xl:col-span-2">
              {r.ventas === 0 ? <Vacio titulo="No hay ventas en este período" /> :
                <GraficoBarras datos={r.por_dia.map((d) => ({ etiqueta: new Date(`${d.dia}T12:00:00`).toLocaleDateString("es-HN", { day: "numeric", month: "short" }), detalle: fecha(d.dia), valor: Number(d.ventas) }))} />}
            </Tarjeta>
            <Tarjeta titulo="Resumen">
              <dl className="space-y-3 text-sm">
                <div className="flex justify-between"><dt className="text-slate-500">Costo de lo vendido (estimado)</dt><dd className="tabular font-medium">{lempiras(r.costo_vendido)}</dd></div>
                <div className="flex justify-between"><dt className="text-slate-500">Margen bruto estimado</dt><dd className="tabular font-medium">{margen === null ? "—" : `${margen.toFixed(1)}%`}</dd></div>
                <div className="flex justify-between"><dt className="text-slate-500">Venta promedio</dt><dd className="tabular font-medium">{lempiras(r.num_ventas ? r.ventas / r.num_ventas : 0)}</dd></div>
                <div className="flex justify-between"><dt className="text-slate-500">Inventario a precio de venta</dt><dd className="tabular font-medium">{lempiras(r.valor_inventario)}</dd></div>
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
            <Tarjeta titulo="Compras por proveedor" sinPadding>
              <Tabla columnas={["Proveedor", "Facturas", "Total"]} vacio={r.compras_proveedor.length === 0 && <Vacio titulo="Sin compras" />}>
                {r.compras_proveedor.map((c) => <tr key={c.nombre}><Td>{c.nombre}</Td><Td className="tabular">{c.facturas}</Td><Td className="tabular font-medium">{lempiras(c.total)}</Td></tr>)}
              </Tabla>
            </Tarjeta>
            <Tarjeta titulo="Cierres de caja" sinPadding>
              <Tabla columnas={["Fecha", "Caja", "Total", "Diferencia", "Revisión"]} vacio={r.cierres.length === 0 && <Vacio titulo="Sin cierres" />}>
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
