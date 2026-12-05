"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { AlertTriangle, Boxes, ClipboardCheck, PackageX, Wallet } from "lucide-react";
import { api, enviar } from "@/lib/api";
import { descargarCSV, fechaHora, hoy, lempiras, numero } from "@/lib/formato";
import {
  AreaTexto, Aviso, Boton, Buscador, Campo, Cargando, Encabezado, Entrada, Etiqueta, Indicador, Modal, Pestanas, Selector, Tabla, Tarjeta, Td, Vacio,
} from "@/components/ui";

interface Item {
  id: number; codigo: string | null; nombre: string; unidad: string; stock_minimo: number; precio_individual: number; activo: boolean;
  categorias: { nombre: string } | null; existencias: { cantidad: number; actualizado_en: string } | null;
}
interface Movimiento {
  id: number; tipo: "entrada_compra" | "salida_venta" | "ajuste_conteo" | "anulacion_venta" | "devolucion" | "anulacion_compra"; cantidad: number; nota: string | null; creado_en: string;
  productos: { nombre: string } | null; personal: { nombre: string } | null; compras: { numero_factura: string } | null; pedidos: { numero: number } | null;
}
interface ResultadoConteo { producto_id: number; nombre: string; registrado: number; contado: number; diferencia: number }

const TIPO: Record<string, [string, "verde" | "azul" | "ambar" | "rojo" | "violeta"]> = {
  entrada_compra: ["Entrada por compra", "verde"], salida_venta: ["Salida por venta", "azul"], ajuste_conteo: ["Ajuste por conteo", "ambar"],
  anulacion_venta: ["Factura anulada (regresa)", "violeta"], devolucion: ["Devolución de cliente", "violeta"], anulacion_compra: ["Compra anulada (sale)", "rojo"],
};

type Vista = "existencias" | "conteo" | "movimientos";

export default function Inventario() {
  const [vista, setVista] = useState<Vista>("existencias");
  const [items, setItems] = useState<Item[] | null>(null);
  const [movs, setMovs] = useState<Movimiento[] | null>(null);
  const [q, setQ] = useState("");
  const [estado, setEstado] = useState("");
  const [error, setError] = useState("");
  const [conteo, setConteo] = useState<Record<number, string>>({});
  const [nota, setNota] = useState("");
  const [resultado, setResultado] = useState<ResultadoConteo[] | null>(null);
  const [guardando, setGuardando] = useState(false);

  const cargar = useCallback(async () => {
    try {
      const [i, m] = await Promise.all([api<Item[]>("/inventario"), api<Movimiento[]>("/inventario/movimientos")]);
      setItems(i.filter((x) => x.activo)); setMovs(m);
    } catch (e) { setError((e as Error).message); }
  }, []);
  useEffect(() => { cargar(); }, [cargar]);

  const cant = (i: Item) => i.existencias?.cantidad ?? 0;
  const lista = useMemo(() => (items ?? []).filter((i) =>
    (!q || `${i.nombre} ${i.codigo ?? ""}`.toLowerCase().includes(q.toLowerCase())) &&
    (!estado || (estado === "agotado" ? cant(i) <= 0 : estado === "bajo" ? cant(i) > 0 && cant(i) <= i.stock_minimo : cant(i) > i.stock_minimo))), [items, q, estado]);

  const agotados = (items ?? []).filter((i) => cant(i) <= 0).length;
  const bajos = (items ?? []).filter((i) => cant(i) > 0 && cant(i) <= i.stock_minimo).length;
  const valor = (items ?? []).reduce((s, i) => s + Math.max(cant(i), 0) * Number(i.precio_individual), 0);

  async function aplicarConteo() {
    setError(""); setGuardando(true);
    try {
      const lineas = Object.entries(conteo).filter(([, v]) => v !== "").map(([id, v]) => ({ producto_id: Number(id), cantidad: Number(v) }));
      setResultado(await enviar<ResultadoConteo[]>("/inventario/conteo", { lineas, nota }));
      setConteo({}); setNota(""); cargar();
    } catch (e) { setError((e as Error).message); } finally { setGuardando(false); }
  }

  return (
    <>
      <Encabezado titulo="Inventario" descripcion="Existencias al día: suman las compras, restan las ventas cobradas y se ajustan con el conteo físico."
        acciones={<Boton variante="secundario" onClick={() => descargarCSV(`existencias-${hoy()}`, [["Producto", "Código", "Categoría", "Existencias", "Mínimo"], ...(items ?? []).map((i) => [i.nombre, i.codigo, i.categorias?.nombre, cant(i), i.stock_minimo])])}>Exportar a Excel</Boton>} />
      {error && <Aviso onCerrar={() => setError("")}>{error}</Aviso>}

      <div className="mb-5 grid grid-cols-2 gap-3 sm:mb-6 sm:gap-4 xl:grid-cols-4">
        <Indicador etiqueta="Productos activos" valor={numero(items?.length)} icono={<Boxes />} />
        <Indicador etiqueta="Existencias bajas" valor={bajos} icono={<AlertTriangle />} tono="amber" />
        <Indicador etiqueta="Agotados" valor={agotados} icono={<PackageX />} tono="rose" />
        <Indicador etiqueta="Valor a precio de venta" valor={lempiras(valor)} icono={<Wallet />} tono="sky" />
      </div>

      <Pestanas<Vista> valor={vista} onCambio={setVista} opciones={[
        { valor: "existencias", etiqueta: "Existencias" },
        { valor: "conteo", etiqueta: "Conteo físico" },
        { valor: "movimientos", etiqueta: "Movimientos" },
      ]} />

      {vista !== "movimientos" && (
        <Tarjeta sinPadding>
          <div className="flex flex-wrap gap-3 border-b border-slate-100 p-4">
            <Buscador valor={q} onCambio={setQ} placeholder="Buscar producto" className="w-full max-w-sm" />
            <Selector value={estado} onChange={(e) => setEstado(e.target.value)} className="max-w-48">
              <option value="">Todos</option><option value="bajo">Existencias bajas</option><option value="agotado">Agotados</option><option value="ok">Suficientes</option>
            </Selector>
          </div>
          {!items ? <Cargando /> : vista === "existencias" ? (
            <Tabla columnas={["Producto", "Categoría", "Existencias", "Mínimo", "Estado", "Última actualización"]}
              vacio={lista.length === 0 && <Vacio icono={<Boxes />} titulo="Sin productos" />}>
              {lista.map((i) => (
                <tr key={i.id} className="hover:bg-slate-50">
                  <Td className="font-medium">{i.nombre}</Td>
                  <Td className="text-slate-600">{i.categorias?.nombre ?? "—"}</Td>
                  <Td className="tabular text-base font-semibold">{cant(i)} <span className="text-xs font-normal text-slate-500">{i.unidad}</span></Td>
                  <Td className="tabular text-slate-500">{i.stock_minimo}</Td>
                  <Td>{cant(i) <= 0 ? <Etiqueta tono="rojo">Agotado</Etiqueta> : cant(i) <= i.stock_minimo ? <Etiqueta tono="ambar">Bajo</Etiqueta> : <Etiqueta tono="verde">Suficiente</Etiqueta>}</Td>
                  <Td className="text-slate-500">{fechaHora(i.existencias?.actualizado_en)}</Td>
                </tr>
              ))}
            </Tabla>
          ) : (
            <>
              <div className="bg-sky-50 px-5 py-3 text-sm text-sky-900">Escribe lo que contaste en el estante. Solo se ajustan los productos que llenes y que tengan diferencia.</div>
              <Tabla columnas={["Producto", "Registrado en sistema", "Cantidad contada", "Diferencia"]}>
                {lista.map((i) => {
                  const v = conteo[i.id] ?? "";
                  const dif = v === "" ? null : Number(v) - cant(i);
                  return (
                    <tr key={i.id}>
                      <Td className="font-medium">{i.nombre}</Td>
                      <Td className="tabular">{cant(i)}</Td>
                      <Td><Entrada type="number" min="0" step="1" value={v} onChange={(e) => setConteo({ ...conteo, [i.id]: e.target.value })} className="tabular w-28" /></Td>
                      <Td>{dif === null ? "—" : dif === 0 ? <Etiqueta tono="verde">Coincide</Etiqueta> : <Etiqueta tono={dif < 0 ? "rojo" : "ambar"}>{dif > 0 ? "+" : ""}{dif}</Etiqueta>}</Td>
                    </tr>
                  );
                })}
              </Tabla>
              <div className="flex flex-wrap items-end gap-4 border-t border-slate-100 p-5">
                <Campo etiqueta="Nota (opcional)" className="min-w-72 flex-1"><AreaTexto rows={1} value={nota} onChange={(e) => setNota(e.target.value)} placeholder="Ej. Conteo mensual de diciembre" /></Campo>
                <Boton icono={<ClipboardCheck className="size-4" />} cargando={guardando} disabled={!Object.values(conteo).some((v) => v !== "")} onClick={aplicarConteo}>Guardar conteo</Boton>
              </div>
            </>
          )}
        </Tarjeta>
      )}

      {vista === "movimientos" && (
        <Tarjeta sinPadding>
          {!movs ? <Cargando /> : (
            <Tabla columnas={["Fecha", "Producto", "Movimiento", "Cantidad", "Origen", "Registró"]}
              vacio={movs.length === 0 && <Vacio titulo="Aún no hay movimientos" />}>
              {movs.map((m) => (
                <tr key={m.id} className="hover:bg-slate-50">
                  <Td className="whitespace-nowrap text-slate-600">{fechaHora(m.creado_en)}</Td>
                  <Td className="font-medium">{m.productos?.nombre}</Td>
                  <Td><Etiqueta tono={TIPO[m.tipo][1]}>{TIPO[m.tipo][0]}</Etiqueta></Td>
                  <Td className={`tabular font-semibold ${m.cantidad < 0 ? "text-red-600" : "text-emerald-700"}`}>{m.cantidad > 0 ? "+" : ""}{m.cantidad}</Td>
                  <Td className="text-slate-600">{m.compras ? `Factura ${m.compras.numero_factura}` : m.pedidos ? `Pedido #${m.pedidos.numero}` : m.nota ?? "—"}</Td>
                  <Td className="text-slate-500">{m.personal?.nombre ?? "—"}</Td>
                </tr>
              ))}
            </Tabla>
          )}
        </Tarjeta>
      )}

      <Modal abierto={!!resultado} titulo="Conteo registrado" descripcion="Así quedaron las existencias." onCerrar={() => setResultado(null)} ancho="max-w-xl">
        {resultado && (
          <table className="w-full text-sm">
            <thead><tr className="border-b text-left text-xs uppercase text-slate-500"><th className="py-2">Producto</th><th className="text-right">Antes</th><th className="text-right">Contado</th><th className="text-right">Diferencia</th></tr></thead>
            <tbody className="divide-y divide-slate-100">
              {resultado.map((r) => (
                <tr key={r.producto_id}><td className="py-2">{r.nombre}</td><td className="tabular text-right">{r.registrado}</td><td className="tabular text-right font-medium">{r.contado}</td>
                  <td className="text-right">{r.diferencia === 0 ? <Etiqueta tono="verde">Coincide</Etiqueta> : <Etiqueta tono={r.diferencia < 0 ? "rojo" : "ambar"}>{r.diferencia > 0 ? "+" : ""}{r.diferencia}</Etiqueta>}</td></tr>
              ))}
            </tbody>
          </table>
        )}
      </Modal>
    </>
  );
}
