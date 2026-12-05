"use client";

import { useCallback, useEffect, useState } from "react";
import { Pencil, Plus, Receipt, Trash2, Truck, Wallet, XCircle } from "lucide-react";
import { api, enviar } from "@/lib/api";
import { fecha, hoy, lempiras } from "@/lib/formato";
import { existencia, NOMBRE_IMPUESTO, type Producto, type TipoImpuesto } from "@/lib/tipos";
import {
  Aviso, Boton, Campo, Cargando, Confirmar, Encabezado, Entrada, Etiqueta, Modal, Pestanas, Selector, Tabla, Tarjeta, Td, Vacio,
} from "@/components/ui";

interface Proveedor { id: number; nombre: string; tipo: "proveedor" | "impulsador"; rtn: string | null; contacto: string | null; telefono: string | null; correo: string | null; direccion: string | null; activo: boolean; compras?: { total: number; fecha: string }[] }
interface Gasto { id: number; fecha: string; categoria: string; descripcion: string | null; monto: number; anulado: boolean; motivo_anulacion: string | null; personal: { nombre: string } | null }
interface LineaCompra { id: number; cantidad: number; costo_unitario: number; subtotal: number; impuesto: number; tipo_impuesto: TipoImpuesto; productos: { nombre: string; unidad: string } }
interface Compra {
  id: number; numero_factura: string; fecha: string; subtotal: number; impuesto: number; total: number;
  estado: "vigente" | "anulada"; motivo_anulacion: string | null; anulado_en: string | null;
  proveedores: { nombre: string; tipo: string } | null;
  compra_detalle: { count: number }[] | LineaCompra[];
  personal?: { nombre: string } | null; anulador?: { nombre: string } | null;
}
const CATEGORIAS_GASTO = ["Energía eléctrica", "Agua", "Alquiler", "Internet y teléfono", "Transporte", "Mantenimiento", "Impuestos y permisos", "Otro"];

type Vista = "compras" | "proveedores" | "gastos";

export default function Compras() {
  const [vista, setVista] = useState<Vista>("compras");
  const [compras, setCompras] = useState<Compra[] | null>(null);
  const [proveedores, setProveedores] = useState<Proveedor[]>([]);
  const [gastos, setGastos] = useState<Gasto[]>([]);
  const [productos, setProductos] = useState<Producto[]>([]);
  const [error, setError] = useState("");
  const [exito, setExito] = useState("");
  const [nueva, setNueva] = useState(false);
  const [detalle, setDetalle] = useState<Compra | null>(null);
  const [prov, setProv] = useState<Proveedor | "nuevo" | null>(null);
  const [nuevoGasto, setNuevoGasto] = useState(false);
  const [anular, setAnular] = useState<{ tipo: "compra" | "gasto"; id: number; titulo: string } | null>(null);

  const cargar = useCallback(async () => {
    try {
      const [c, p, g, pr] = await Promise.all([api<Compra[]>("/compras"), api<Proveedor[]>("/proveedores"), api<Gasto[]>("/gastos"), api<Producto[]>("/productos")]);
      setCompras(c); setProveedores(p); setGastos(g); setProductos(pr.filter((x) => x.activo));
    } catch (e) { setError((e as Error).message); }
  }, []);
  useEffect(() => { cargar(); }, [cargar]);

  const totalMes = (compras ?? []).filter((c) => c.estado === "vigente" && c.fecha.slice(0, 7) === hoy().slice(0, 7)).reduce((s, c) => s + Number(c.total), 0);
  const gastosMes = gastos.filter((g) => !g.anulado && g.fecha.slice(0, 7) === hoy().slice(0, 7)).reduce((s, g) => s + Number(g.monto), 0);

  return (
    <>
      <Encabezado titulo="Compras, proveedores y gastos" descripcion="Registra las facturas de proveedores e impulsadores (cada compra suma al inventario) y los gastos de operación."
        acciones={<>
          <Boton variante="secundario" icono={<Wallet className="size-4" />} onClick={() => setNuevoGasto(true)}>Registrar gasto</Boton>
          <Boton variante="secundario" icono={<Truck className="size-4" />} onClick={() => setProv("nuevo")}>Nuevo proveedor</Boton>
          <Boton icono={<Plus className="size-4" />} onClick={() => setNueva(true)}>Registrar compra</Boton>
        </>} />
      {exito && <Aviso tipo="exito" onCerrar={() => setExito("")}>{exito}</Aviso>}
      {error && <Aviso onCerrar={() => setError("")}>{error}</Aviso>}
      <Pestanas<Vista> valor={vista} onCambio={setVista} opciones={[
        { valor: "compras", etiqueta: "Compras", contador: compras?.length },
        { valor: "proveedores", etiqueta: "Proveedores", contador: proveedores.length },
        { valor: "gastos", etiqueta: "Gastos", contador: gastos.filter((g) => !g.anulado).length },
      ]} />

      {vista === "compras" && (
        <Tarjeta sinPadding titulo="Facturas de compra" accion={<span className="text-sm text-slate-500">Este mes: <b className="tabular text-slate-800">{lempiras(totalMes)}</b></span>}>
          {!compras ? <Cargando /> : (
            <Tabla columnas={["Fecha", "Factura", "Proveedor", "Productos", "Subtotal", "Impuesto", "Total", ""]}
              vacio={compras.length === 0 && <Vacio icono={<Receipt />} titulo="Aún no hay compras" texto="Registra la primera factura de un proveedor." />}>
              {compras.map((c) => (
                <tr key={c.id} className={c.estado === "anulada" ? "bg-slate-50 text-slate-400" : "hover:bg-slate-50"}>
                  <Td className="whitespace-nowrap">{fecha(c.fecha)}</Td>
                  <Td className="font-medium">{c.numero_factura} {c.estado === "anulada" && <Etiqueta tono="rojo">Anulada</Etiqueta>}</Td>
                  <Td>{c.proveedores?.nombre} {c.proveedores?.tipo === "impulsador" && <Etiqueta tono="violeta">Impulsador</Etiqueta>}</Td>
                  <Td className="tabular">{"count" in (c.compra_detalle[0] ?? {}) ? (c.compra_detalle[0] as { count: number }).count : c.compra_detalle.length}</Td>
                  <Td className="tabular">{lempiras(c.subtotal)}</Td>
                  <Td className="tabular text-slate-500">{lempiras(c.impuesto)}</Td>
                  <Td className="tabular font-semibold">{lempiras(c.total)}</Td>
                  <Td><Boton tamano="sm" variante="fantasma" onClick={async () => setDetalle(await api<Compra>(`/compras/${c.id}`))}>Ver</Boton></Td>
                </tr>
              ))}
            </Tabla>
          )}
        </Tarjeta>
      )}

      {vista === "proveedores" && (
        <Tarjeta sinPadding>
          <Tabla columnas={["Nombre", "Tipo", "RTN", "Contacto", "Compras", "Estado", ""]}
            vacio={proveedores.length === 0 && <Vacio icono={<Truck />} titulo="Aún no hay proveedores" />}>
            {proveedores.map((p) => (
              <tr key={p.id} className="hover:bg-slate-50">
                <Td className="font-medium">{p.nombre}</Td>
                <Td><Etiqueta tono={p.tipo === "impulsador" ? "violeta" : "azul"}>{p.tipo === "impulsador" ? "Impulsador de marca" : "Proveedor"}</Etiqueta></Td>
                <Td className="text-slate-600">{p.rtn ?? "—"}</Td>
                <Td className="text-slate-600">{[p.contacto, p.telefono].filter(Boolean).join(" · ") || "—"}</Td>
                <Td className="tabular">{lempiras((p.compras ?? []).reduce((s, c) => s + Number(c.total), 0))}<span className="block text-xs text-slate-500">{p.compras?.length ?? 0} facturas</span></Td>
                <Td>{p.activo ? <Etiqueta tono="verde">Activo</Etiqueta> : <Etiqueta>Inactivo</Etiqueta>}</Td>
                <Td><Boton tamano="sm" variante="fantasma" icono={<Pencil className="size-3.5" />} onClick={() => setProv(p)}>Editar</Boton></Td>
              </tr>
            ))}
          </Tabla>
        </Tarjeta>
      )}

      {vista === "gastos" && (
        <Tarjeta sinPadding titulo="Gastos de operación" accion={<span className="text-sm text-slate-500">Este mes: <b className="tabular text-slate-800">{lempiras(gastosMes)}</b></span>}>
          <Tabla columnas={["Fecha", "Categoría", "Descripción", "Monto", "Registró", ""]}
            vacio={gastos.length === 0 && <Vacio icono={<Wallet />} titulo="Aún no hay gastos" texto="Registra luz, agua, alquiler y otros gastos para que la ganancia sea real." />}>
            {gastos.map((g) => (
              <tr key={g.id} className={g.anulado ? "text-slate-400" : "hover:bg-slate-50"}>
                <Td className="whitespace-nowrap">{fecha(g.fecha)}</Td>
                <Td className="font-medium">{g.categoria} {g.anulado && <Etiqueta tono="rojo">Anulado</Etiqueta>}</Td>
                <Td className="text-slate-600">{g.anulado ? `Anulado: ${g.motivo_anulacion}` : g.descripcion ?? "—"}</Td>
                <Td className={g.anulado ? "tabular line-through" : "tabular font-medium"}>{lempiras(g.monto)}</Td>
                <Td className="text-slate-600">{g.personal?.nombre ?? "—"}</Td>
                <Td>{!g.anulado && <Boton tamano="sm" variante="fantasma" onClick={() => setAnular({ tipo: "gasto", id: g.id, titulo: `${g.categoria} ${lempiras(g.monto)}` })}>Anular</Boton>}</Td>
              </tr>
            ))}
          </Tabla>
        </Tarjeta>
      )}

      <NuevaCompra abierto={nueva} proveedores={proveedores.filter((p) => p.activo)} productos={productos}
        onCerrar={() => setNueva(false)} onNuevoProveedor={() => setProv("nuevo")}
        onGuardada={(c) => { setNueva(false); setExito(`Compra ${c.numero_factura} registrada. Las existencias ya se actualizaron.`); cargar(); setDetalle(c); }} />
      <FormProveedor proveedor={prov} onCerrar={() => setProv(null)} onGuardado={(m) => { setProv(null); setExito(m); cargar(); }} />
      <NuevoGasto abierto={nuevoGasto} onCerrar={() => setNuevoGasto(false)} onCreado={() => { setNuevoGasto(false); setExito("Gasto registrado"); setVista("gastos"); cargar(); }} />
      <Confirmar abierto={!!anular} titulo={`Anular ${anular?.tipo === "compra" ? "la compra" : "el gasto"} ${anular?.titulo ?? ""}`} peligro pedirMotivo boton="Anular"
        texto={anular?.tipo === "compra" ? "La compra queda registrada como anulada y sus productos salen del inventario. Solo se puede si esa mercadería no se ha vendido." : "El gasto queda registrado como anulado y deja de restarse en la ganancia."}
        onCerrar={() => setAnular(null)}
        onConfirmar={async (motivo) => {
          if (anular!.tipo === "compra") { setDetalle(await enviar<Compra>(`/compras/${anular!.id}/anular`, { motivo })); }
          else await enviar(`/gastos/${anular!.id}/anular`, { motivo });
          setExito("Anulado correctamente"); cargar();
        }} />

      <Modal abierto={!!detalle && !anular} titulo={`Factura ${detalle?.numero_factura ?? ""}`} descripcion={detalle ? `${detalle.proveedores?.nombre} · ${fecha(detalle.fecha)} · registró ${detalle.personal?.nombre ?? "—"}` : ""}
        onCerrar={() => setDetalle(null)} ancho="max-w-2xl"
        pie={detalle?.estado === "vigente" && <Boton variante="peligro" icono={<XCircle className="size-4" />} onClick={() => setAnular({ tipo: "compra", id: detalle.id, titulo: detalle.numero_factura })}>Anular compra</Boton>}>
        {detalle && (<>
          {detalle.estado === "anulada" && <Aviso>Compra anulada por {detalle.anulador?.nombre ?? "—"}: {detalle.motivo_anulacion}</Aviso>}
          <table className="w-full text-sm">
            <thead><tr className="border-b text-left text-xs uppercase text-slate-500"><th className="py-2">Producto</th><th className="text-right">Cantidad</th><th className="text-right">Costo</th><th className="text-right">Impuesto</th><th className="text-right">Subtotal</th></tr></thead>
            <tbody className="divide-y divide-slate-100">
              {(detalle.compra_detalle as LineaCompra[]).map((l) => (
                <tr key={l.id}><td className="py-2">{l.productos?.nombre}</td><td className="tabular text-right">{l.cantidad}</td><td className="tabular text-right">{lempiras(l.costo_unitario)}</td>
                  <td className="tabular text-right text-slate-600">{lempiras(l.impuesto)}<span className="block text-xs">{NOMBRE_IMPUESTO[l.tipo_impuesto]}</span></td><td className="tabular text-right">{lempiras(l.subtotal)}</td></tr>
              ))}
            </tbody>
            <tfoot className="text-right">
              <tr className="border-t"><td colSpan={4} className="py-1.5">Subtotal (sin ISV)</td><td className="tabular">{lempiras(detalle.subtotal)}</td></tr>
              <tr><td colSpan={4} className="py-1.5">ISV pagado (crédito fiscal)</td><td className="tabular">{lempiras(detalle.impuesto)}</td></tr>
              <tr className="font-semibold"><td colSpan={4} className="py-1.5">Total</td><td className="tabular">{lempiras(detalle.total)}</td></tr>
            </tfoot>
          </table>
        </>)}
      </Modal>
    </>
  );
}

interface Linea { producto_id: string; cantidad: string; costo_unitario: string; tipo_impuesto: string }
const LINEA: Linea = { producto_id: "", cantidad: "", costo_unitario: "", tipo_impuesto: "gravado_15" };
const TASA: Record<string, number> = { exento: 0, gravado_15: 0.15, gravado_18: 0.18 };

function NuevaCompra({ abierto, proveedores, productos, onCerrar, onGuardada, onNuevoProveedor }: {
  abierto: boolean; proveedores: Proveedor[]; productos: Producto[];
  onCerrar: () => void; onGuardada: (c: Compra) => void; onNuevoProveedor: () => void;
}) {
  const [f, setF] = useState({ proveedor_id: "", numero_factura: "", fecha: hoy() });
  const [lineas, setLineas] = useState<Linea[]>([{ ...LINEA }]);
  const [error, setError] = useState("");
  const [guardando, setGuardando] = useState(false);

  useEffect(() => { if (abierto) { setF({ proveedor_id: "", numero_factura: "", fecha: hoy() }); setLineas([{ ...LINEA }]); setError(""); } }, [abierto]);

  const subtotal = lineas.reduce((s, l) => s + Number(l.cantidad || 0) * Number(l.costo_unitario || 0), 0);
  const imp = lineas.reduce((s, l) => s + Math.round(Number(l.cantidad || 0) * Number(l.costo_unitario || 0) * TASA[l.tipo_impuesto] * 100) / 100, 0);

  async function guardar(e: React.FormEvent) {
    e.preventDefault(); setError("");
    const validas = lineas.filter((l) => l.producto_id);
    if (validas.length === 0) return setError("Agrega al menos un producto");
    setGuardando(true);
    try {
      onGuardada(await enviar<Compra>("/compras", {
        proveedor_id: Number(f.proveedor_id), numero_factura: f.numero_factura, fecha: f.fecha,
        lineas: validas.map((l) => ({ producto_id: Number(l.producto_id), cantidad: Number(l.cantidad), costo_unitario: Number(l.costo_unitario), tipo_impuesto: l.tipo_impuesto })),
      }));
    } catch (er) { setError((er as Error).message); } finally { setGuardando(false); }
  }
  const setL = (i: number, k: keyof Linea, v: string) => setLineas(lineas.map((l, j) => {
    if (j !== i) return l;
    // Al elegir el producto se propone su mismo tipo de impuesto.
    if (k === "producto_id") return { ...l, producto_id: v, tipo_impuesto: productos.find((x) => String(x.id) === v)?.tipo_impuesto ?? l.tipo_impuesto };
    return { ...l, [k]: v };
  }));

  return (
    <Modal abierto={abierto} titulo="Registrar compra" descripcion="Ingresa la factura del proveedor. Las cantidades se suman al inventario." onCerrar={onCerrar} ancho="max-w-4xl">
      <form onSubmit={guardar} className="space-y-5">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-4">
          <Campo etiqueta="Proveedor" className="sm:col-span-2">
            <div className="flex gap-2">
              <Selector required value={f.proveedor_id} onChange={(e) => setF({ ...f, proveedor_id: e.target.value })}>
                <option value="">Elegir…</option>
                {proveedores.map((p) => <option key={p.id} value={p.id}>{p.nombre}{p.tipo === "impulsador" ? " (impulsador)" : ""}</option>)}
              </Selector>
              <Boton type="button" variante="secundario" onClick={onNuevoProveedor} icono={<Plus className="size-4" />} title="Nuevo proveedor" />
            </div>
          </Campo>
          <Campo etiqueta="N.º de factura"><Entrada required value={f.numero_factura} onChange={(e) => setF({ ...f, numero_factura: e.target.value })} /></Campo>
          <Campo etiqueta="Fecha"><Entrada type="date" required value={f.fecha} max={hoy()} onChange={(e) => setF({ ...f, fecha: e.target.value })} /></Campo>
        </div>

        <div className="overflow-x-auto rounded-xl border border-slate-200">
          <table className="w-full text-sm">
            <thead className="bg-slate-50 text-left text-xs uppercase text-slate-500">
              <tr><th className="px-3 py-2">Producto</th><th className="px-3 py-2">Hay ahora</th><th className="px-3 py-2">Cantidad</th><th className="px-3 py-2">Costo unitario sin ISV (L)</th><th className="px-3 py-2">ISV</th><th className="px-3 py-2 text-right">Subtotal</th><th /></tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {lineas.map((l, i) => {
                const p = productos.find((x) => String(x.id) === l.producto_id);
                return (
                  <tr key={i}>
                    <td className="px-3 py-2">
                      <Selector value={l.producto_id} onChange={(e) => setL(i, "producto_id", e.target.value)} required={i === 0}>
                        <option value="">Elegir producto…</option>
                        {productos.map((x) => <option key={x.id} value={x.id}>{x.nombre}</option>)}
                      </Selector>
                    </td>
                    <td className="px-3 py-2">{p ? <Etiqueta tono={existencia(p) <= p.stock_minimo ? "ambar" : "gris"}>{existencia(p)}</Etiqueta> : "—"}</td>
                    <td className="px-3 py-2"><Entrada type="number" min="1" step="1" required={!!l.producto_id} value={l.cantidad} onChange={(e) => setL(i, "cantidad", e.target.value)} className="tabular w-24" /></td>
                    <td className="px-3 py-2"><Entrada type="number" min="0" step="0.01" required={!!l.producto_id} value={l.costo_unitario} onChange={(e) => setL(i, "costo_unitario", e.target.value)} className="tabular w-32" /></td>
                    <td className="px-3 py-2">
                      <Selector value={l.tipo_impuesto} onChange={(e) => setL(i, "tipo_impuesto", e.target.value)} className="w-28" aria-label="Impuesto de la línea">
                        <option value="gravado_15">15 %</option><option value="gravado_18">18 %</option><option value="exento">Exento</option>
                      </Selector>
                    </td>
                    <td className="tabular px-3 py-2 text-right">{lempiras(Number(l.cantidad || 0) * Number(l.costo_unitario || 0))}</td>
                    <td className="px-2"><button type="button" aria-label="Quitar línea" onClick={() => setLineas(lineas.length > 1 ? lineas.filter((_, j) => j !== i) : [{ ...LINEA }])} className="p-1 text-slate-500 hover:text-red-600"><Trash2 className="size-4" /></button></td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          <div className="border-t border-slate-100 p-2"><Boton type="button" tamano="sm" variante="fantasma" icono={<Plus className="size-3.5" />} onClick={() => setLineas([...lineas, { ...LINEA }])}>Agregar producto</Boton></div>
        </div>

        <div className="flex flex-wrap items-end justify-end gap-4">
          <div className="tabular min-w-60 space-y-1 text-sm">
            <div className="flex justify-between"><span className="text-slate-500">Subtotal sin ISV</span><span>{lempiras(subtotal)}</span></div>
            <div className="flex justify-between"><span className="text-slate-500">ISV</span><span>{lempiras(imp)}</span></div>
            <div className="flex justify-between text-base font-semibold"><span>Total</span><span>{lempiras(subtotal + imp)}</span></div>
          </div>
        </div>
        {error && <Aviso>{error}</Aviso>}
        <div className="flex justify-end gap-2 border-t border-slate-100 pt-4">
          <Boton type="button" variante="secundario" onClick={onCerrar}>Cancelar</Boton>
          <Boton type="submit" cargando={guardando}>Registrar compra</Boton>
        </div>
      </form>
    </Modal>
  );
}

const PROV_VACIO = { nombre: "", tipo: "proveedor", rtn: "", contacto: "", telefono: "", correo: "", direccion: "", activo: true };

function FormProveedor({ proveedor, onCerrar, onGuardado }: { proveedor: Proveedor | "nuevo" | null; onCerrar: () => void; onGuardado: (m: string) => void }) {
  const [f, setF] = useState(PROV_VACIO);
  const [error, setError] = useState("");
  const nuevo = proveedor === "nuevo";
  useEffect(() => {
    setError("");
    if (!proveedor || proveedor === "nuevo") return setF(PROV_VACIO);
    setF({ nombre: proveedor.nombre, tipo: proveedor.tipo, rtn: proveedor.rtn ?? "", contacto: proveedor.contacto ?? "", telefono: proveedor.telefono ?? "", correo: proveedor.correo ?? "", direccion: proveedor.direccion ?? "", activo: proveedor.activo });
  }, [proveedor]);
  async function guardar(e: React.FormEvent) {
    e.preventDefault(); setError("");
    try {
      if (nuevo) await enviar("/proveedores", f); else await enviar(`/proveedores/${(proveedor as Proveedor).id}`, f, "PATCH");
      onGuardado(nuevo ? `Proveedor «${f.nombre}» registrado` : "Proveedor actualizado");
    } catch (er) { setError((er as Error).message); }
  }
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => setF({ ...f, [k]: e.target.value });
  return (
    <Modal abierto={!!proveedor} titulo={nuevo ? "Nuevo proveedor" : "Editar proveedor"} onCerrar={onCerrar} ancho="max-w-2xl">
      <form onSubmit={guardar} className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <Campo etiqueta="Nombre"><Entrada required value={f.nombre} onChange={set("nombre")} /></Campo>
        <Campo etiqueta="Tipo">
          <Selector value={f.tipo} onChange={set("tipo")}><option value="proveedor">Proveedor</option><option value="impulsador">Impulsador de marca</option></Selector>
        </Campo>
        <Campo etiqueta="RTN" ayuda="14 números"><Entrada inputMode="numeric" value={f.rtn} onChange={set("rtn")} /></Campo>
        <Campo etiqueta="Persona de contacto"><Entrada value={f.contacto} onChange={set("contacto")} /></Campo>
        <Campo etiqueta="Teléfono"><Entrada value={f.telefono} onChange={set("telefono")} /></Campo>
        <Campo etiqueta="Correo"><Entrada type="email" value={f.correo} onChange={set("correo")} /></Campo>
        <Campo etiqueta="Dirección" className="sm:col-span-2"><Entrada value={f.direccion} onChange={set("direccion")} /></Campo>
        {!nuevo && <label className="flex items-center gap-2 text-sm sm:col-span-2"><input type="checkbox" className="accent-emerald-600" checked={f.activo} onChange={(e) => setF({ ...f, activo: e.target.checked })} /> Activo</label>}
        {error && <div className="sm:col-span-2"><Aviso>{error}</Aviso></div>}
        <div className="flex justify-end gap-2 sm:col-span-2"><Boton type="button" variante="secundario" onClick={onCerrar}>Cancelar</Boton><Boton type="submit">Guardar</Boton></div>
      </form>
    </Modal>
  );
}

function NuevoGasto({ abierto, onCerrar, onCreado }: { abierto: boolean; onCerrar: () => void; onCreado: () => void }) {
  const [f, setF] = useState({ fecha: hoy(), categoria: CATEGORIAS_GASTO[0], descripcion: "", monto: "" });
  const [error, setError] = useState("");
  useEffect(() => { if (abierto) { setF({ fecha: hoy(), categoria: CATEGORIAS_GASTO[0], descripcion: "", monto: "" }); setError(""); } }, [abierto]);
  async function guardar(e: React.FormEvent) {
    e.preventDefault(); setError("");
    try { await enviar("/gastos", { ...f, monto: Number(f.monto) }); onCreado(); } catch (er) { setError((er as Error).message); }
  }
  return (
    <Modal abierto={abierto} titulo="Registrar gasto" descripcion="Gastos de operación pagados fuera de la caja (los de la caja se anotan en Caja)." onCerrar={onCerrar}>
      <form onSubmit={guardar} className="space-y-4">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <Campo etiqueta="Fecha"><Entrada type="date" required max={hoy()} value={f.fecha} onChange={(e) => setF({ ...f, fecha: e.target.value })} /></Campo>
          <Campo etiqueta="Categoría">
            <Selector value={f.categoria} onChange={(e) => setF({ ...f, categoria: e.target.value })}>{CATEGORIAS_GASTO.map((c) => <option key={c}>{c}</option>)}</Selector>
          </Campo>
          <Campo etiqueta="Monto (L)"><Entrada required type="number" step="0.01" min="0.01" inputMode="decimal" value={f.monto} onChange={(e) => setF({ ...f, monto: e.target.value })} className="tabular" /></Campo>
        </div>
        <Campo etiqueta="Descripción (opcional)"><Entrada value={f.descripcion} onChange={(e) => setF({ ...f, descripcion: e.target.value })} placeholder="Ej. Recibo ENEE de noviembre" /></Campo>
        {error && <Aviso>{error}</Aviso>}
        <div className="flex justify-end gap-2"><Boton type="button" variante="secundario" onClick={onCerrar}>Cancelar</Boton><Boton type="submit">Guardar</Boton></div>
      </form>
    </Modal>
  );
}
