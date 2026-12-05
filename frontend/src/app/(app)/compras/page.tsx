"use client";

import { useCallback, useEffect, useState } from "react";
import { Pencil, Plus, Receipt, Trash2, Truck } from "lucide-react";
import { api, enviar } from "@/lib/api";
import { fecha, hoy, lempiras } from "@/lib/formato";
import { existencia, type Producto } from "@/lib/tipos";
import {
  Aviso, Boton, Campo, Cargando, Encabezado, Entrada, Etiqueta, Modal, Pestanas, Selector, Tabla, Tarjeta, Td, Vacio,
} from "@/components/ui";

interface Proveedor { id: number; nombre: string; tipo: "proveedor" | "impulsador"; rtn: string | null; contacto: string | null; telefono: string | null; correo: string | null; direccion: string | null; activo: boolean; compras?: { total: number; fecha: string }[] }
interface Impuesto { id: number; nombre: string; porcentaje: number; activo: boolean }
interface Compra {
  id: number; numero_factura: string; fecha: string; subtotal: number; impuesto: number; total: number;
  proveedores: { nombre: string; tipo: string } | null; impuestos: { nombre: string; porcentaje: number } | null;
  compra_detalle: { count: number }[] | { id: number; cantidad: number; costo_unitario: number; subtotal: number; productos: { nombre: string; unidad: string } }[];
  personal?: { nombre: string } | null;
}

type Vista = "compras" | "proveedores" | "impuestos";

export default function Compras() {
  const [vista, setVista] = useState<Vista>("compras");
  const [compras, setCompras] = useState<Compra[] | null>(null);
  const [proveedores, setProveedores] = useState<Proveedor[]>([]);
  const [impuestos, setImpuestos] = useState<Impuesto[]>([]);
  const [productos, setProductos] = useState<Producto[]>([]);
  const [error, setError] = useState("");
  const [exito, setExito] = useState("");
  const [nueva, setNueva] = useState(false);
  const [detalle, setDetalle] = useState<Compra | null>(null);
  const [prov, setProv] = useState<Proveedor | "nuevo" | null>(null);
  const [nuevoImp, setNuevoImp] = useState(false);

  const cargar = useCallback(async () => {
    try {
      const [c, p, i, pr] = await Promise.all([api<Compra[]>("/compras"), api<Proveedor[]>("/proveedores"), api<Impuesto[]>("/impuestos"), api<Producto[]>("/productos")]);
      setCompras(c); setProveedores(p); setImpuestos(i); setProductos(pr.filter((x) => x.activo));
    } catch (e) { setError((e as Error).message); }
  }, []);
  useEffect(() => { cargar(); }, [cargar]);

  const totalMes = (compras ?? []).filter((c) => c.fecha.slice(0, 7) === hoy().slice(0, 7)).reduce((s, c) => s + Number(c.total), 0);

  return (
    <>
      <Encabezado titulo="Compras y proveedores" descripcion="Registra las facturas de proveedores e impulsadores. Cada compra suma al inventario."
        acciones={<>
          <Boton variante="secundario" icono={<Truck className="size-4" />} onClick={() => setProv("nuevo")}>Nuevo proveedor</Boton>
          <Boton icono={<Plus className="size-4" />} onClick={() => setNueva(true)}>Registrar compra</Boton>
        </>} />
      {exito && <Aviso tipo="exito" onCerrar={() => setExito("")}>{exito}</Aviso>}
      {error && <Aviso onCerrar={() => setError("")}>{error}</Aviso>}
      <Pestanas<Vista> valor={vista} onCambio={setVista} opciones={[
        { valor: "compras", etiqueta: "Compras", contador: compras?.length },
        { valor: "proveedores", etiqueta: "Proveedores", contador: proveedores.length },
        { valor: "impuestos", etiqueta: "Impuestos" },
      ]} />

      {vista === "compras" && (
        <Tarjeta sinPadding titulo="Facturas de compra" accion={<span className="text-sm text-slate-500">Este mes: <b className="tabular text-slate-800">{lempiras(totalMes)}</b></span>}>
          {!compras ? <Cargando /> : (
            <Tabla columnas={["Fecha", "Factura", "Proveedor", "Productos", "Subtotal", "Impuesto", "Total", ""]}
              vacio={compras.length === 0 && <Vacio icono={<Receipt />} titulo="Aún no hay compras" texto="Registra la primera factura de un proveedor." />}>
              {compras.map((c) => (
                <tr key={c.id} className="hover:bg-slate-50">
                  <Td className="whitespace-nowrap">{fecha(c.fecha)}</Td>
                  <Td className="font-medium">{c.numero_factura}</Td>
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

      {vista === "impuestos" && (
        <Tarjeta sinPadding titulo="Impuestos" accion={<Boton tamano="sm" icono={<Plus className="size-3.5" />} onClick={() => setNuevoImp(true)}>Agregar</Boton>}>
          <Tabla columnas={["Nombre", "Porcentaje"]} vacio={impuestos.length === 0 && <Vacio titulo="Sin impuestos" texto="Agrega el ISV (15%) para aplicarlo en las compras." />}>
            {impuestos.map((i) => <tr key={i.id}><Td className="font-medium">{i.nombre}</Td><Td className="tabular">{i.porcentaje}%</Td></tr>)}
          </Tabla>
        </Tarjeta>
      )}

      <NuevaCompra abierto={nueva} proveedores={proveedores.filter((p) => p.activo)} impuestos={impuestos} productos={productos}
        onCerrar={() => setNueva(false)} onNuevoProveedor={() => setProv("nuevo")}
        onGuardada={(c) => { setNueva(false); setExito(`Compra ${c.numero_factura} registrada. Las existencias ya se actualizaron.`); cargar(); setDetalle(c); }} />
      <FormProveedor proveedor={prov} onCerrar={() => setProv(null)} onGuardado={(m) => { setProv(null); setExito(m); cargar(); }} />
      <NuevoImpuesto abierto={nuevoImp} onCerrar={() => setNuevoImp(false)} onCreado={() => { setNuevoImp(false); cargar(); }} />

      <Modal abierto={!!detalle} titulo={`Factura ${detalle?.numero_factura ?? ""}`} descripcion={detalle ? `${detalle.proveedores?.nombre} · ${fecha(detalle.fecha)}` : ""} onCerrar={() => setDetalle(null)} ancho="max-w-2xl">
        {detalle && (
          <table className="w-full text-sm">
            <thead><tr className="border-b text-left text-xs uppercase text-slate-500"><th className="py-2">Producto</th><th className="text-right">Cantidad</th><th className="text-right">Costo</th><th className="text-right">Subtotal</th></tr></thead>
            <tbody className="divide-y divide-slate-100">
              {(detalle.compra_detalle as { id: number; cantidad: number; costo_unitario: number; subtotal: number; productos: { nombre: string } }[]).map((l) => (
                <tr key={l.id}><td className="py-2">{l.productos?.nombre}</td><td className="tabular text-right">{l.cantidad}</td><td className="tabular text-right">{lempiras(l.costo_unitario)}</td><td className="tabular text-right">{lempiras(l.subtotal)}</td></tr>
              ))}
            </tbody>
            <tfoot className="text-right">
              <tr className="border-t"><td colSpan={3} className="py-1.5">Subtotal</td><td className="tabular">{lempiras(detalle.subtotal)}</td></tr>
              <tr><td colSpan={3} className="py-1.5">{detalle.impuestos ? `${detalle.impuestos.nombre}` : "Impuesto"}</td><td className="tabular">{lempiras(detalle.impuesto)}</td></tr>
              <tr className="font-semibold"><td colSpan={3} className="py-1.5">Total</td><td className="tabular">{lempiras(detalle.total)}</td></tr>
            </tfoot>
          </table>
        )}
      </Modal>
    </>
  );
}

interface Linea { producto_id: string; cantidad: string; costo_unitario: string }
const LINEA: Linea = { producto_id: "", cantidad: "", costo_unitario: "" };

function NuevaCompra({ abierto, proveedores, impuestos, productos, onCerrar, onGuardada, onNuevoProveedor }: {
  abierto: boolean; proveedores: Proveedor[]; impuestos: Impuesto[]; productos: Producto[];
  onCerrar: () => void; onGuardada: (c: Compra) => void; onNuevoProveedor: () => void;
}) {
  const [f, setF] = useState({ proveedor_id: "", numero_factura: "", fecha: hoy(), impuesto_id: "" });
  const [lineas, setLineas] = useState<Linea[]>([{ ...LINEA }]);
  const [error, setError] = useState("");
  const [guardando, setGuardando] = useState(false);

  useEffect(() => { if (abierto) { setF({ proveedor_id: "", numero_factura: "", fecha: hoy(), impuesto_id: "" }); setLineas([{ ...LINEA }]); setError(""); } }, [abierto]);

  const subtotal = lineas.reduce((s, l) => s + Number(l.cantidad || 0) * Number(l.costo_unitario || 0), 0);
  const porc = Number(impuestos.find((i) => String(i.id) === f.impuesto_id)?.porcentaje ?? 0);
  const imp = Math.round(subtotal * porc) / 100;

  async function guardar(e: React.FormEvent) {
    e.preventDefault(); setError("");
    const validas = lineas.filter((l) => l.producto_id);
    if (validas.length === 0) return setError("Agrega al menos un producto");
    setGuardando(true);
    try {
      onGuardada(await enviar<Compra>("/compras", {
        proveedor_id: Number(f.proveedor_id), numero_factura: f.numero_factura, fecha: f.fecha,
        impuesto_id: f.impuesto_id ? Number(f.impuesto_id) : null,
        lineas: validas.map((l) => ({ producto_id: Number(l.producto_id), cantidad: Number(l.cantidad), costo_unitario: Number(l.costo_unitario) })),
      }));
    } catch (er) { setError((er as Error).message); } finally { setGuardando(false); }
  }
  const setL = (i: number, k: keyof Linea, v: string) => setLineas(lineas.map((l, j) => (j === i ? { ...l, [k]: v } : l)));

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

        <div className="overflow-hidden rounded-xl border border-slate-200">
          <table className="w-full text-sm">
            <thead className="bg-slate-50 text-left text-xs uppercase text-slate-500">
              <tr><th className="px-3 py-2">Producto</th><th className="px-3 py-2">Hay ahora</th><th className="px-3 py-2">Cantidad</th><th className="px-3 py-2">Costo unitario (L)</th><th className="px-3 py-2 text-right">Subtotal</th><th /></tr>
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
                    <td className="tabular px-3 py-2 text-right">{lempiras(Number(l.cantidad || 0) * Number(l.costo_unitario || 0))}</td>
                    <td className="px-2"><button type="button" onClick={() => setLineas(lineas.length > 1 ? lineas.filter((_, j) => j !== i) : [{ ...LINEA }])} className="p-1 text-slate-400 hover:text-red-600"><Trash2 className="size-4" /></button></td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          <div className="border-t border-slate-100 p-2"><Boton type="button" tamano="sm" variante="fantasma" icono={<Plus className="size-3.5" />} onClick={() => setLineas([...lineas, { ...LINEA }])}>Agregar producto</Boton></div>
        </div>

        <div className="flex flex-wrap items-end justify-between gap-4">
          <Campo etiqueta="Impuesto" className="w-60">
            <Selector value={f.impuesto_id} onChange={(e) => setF({ ...f, impuesto_id: e.target.value })}>
              <option value="">Sin impuesto</option>
              {impuestos.filter((i) => i.activo).map((i) => <option key={i.id} value={i.id}>{i.nombre} ({i.porcentaje}%)</option>)}
            </Selector>
          </Campo>
          <div className="tabular min-w-60 space-y-1 text-sm">
            <div className="flex justify-between"><span className="text-slate-500">Subtotal</span><span>{lempiras(subtotal)}</span></div>
            <div className="flex justify-between"><span className="text-slate-500">Impuesto</span><span>{lempiras(imp)}</span></div>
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
        <Campo etiqueta="RTN"><Entrada value={f.rtn} onChange={set("rtn")} /></Campo>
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

function NuevoImpuesto({ abierto, onCerrar, onCreado }: { abierto: boolean; onCerrar: () => void; onCreado: () => void }) {
  const [f, setF] = useState({ nombre: "ISV 15%", porcentaje: "15" });
  const [error, setError] = useState("");
  async function guardar(e: React.FormEvent) {
    e.preventDefault(); setError("");
    try { await enviar("/impuestos", { nombre: f.nombre, porcentaje: Number(f.porcentaje) }); onCreado(); } catch (er) { setError((er as Error).message); }
  }
  return (
    <Modal abierto={abierto} titulo="Nuevo impuesto" onCerrar={onCerrar}>
      <form onSubmit={guardar} className="space-y-4">
        <div className="grid grid-cols-2 gap-4">
          <Campo etiqueta="Nombre"><Entrada required value={f.nombre} onChange={(e) => setF({ ...f, nombre: e.target.value })} /></Campo>
          <Campo etiqueta="Porcentaje"><Entrada required type="number" step="0.01" min="0" value={f.porcentaje} onChange={(e) => setF({ ...f, porcentaje: e.target.value })} /></Campo>
        </div>
        {error && <Aviso>{error}</Aviso>}
        <div className="flex justify-end gap-2"><Boton type="button" variante="secundario" onClick={onCerrar}>Cancelar</Boton><Boton type="submit">Guardar</Boton></div>
      </form>
    </Modal>
  );
}
