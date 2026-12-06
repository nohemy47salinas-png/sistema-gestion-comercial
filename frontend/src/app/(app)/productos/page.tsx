"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { History, Package, Pencil, Plus, Tag } from "lucide-react";
import { api, enviar } from "@/lib/api";
import { fecha, fechaHora, hoy, lempiras } from "@/lib/formato";
import { existencia, NOMBRE_IMPUESTO, ofertaVigente, type Categoria, type Producto } from "@/lib/tipos";
import {
  Aviso, Boton, Buscador, Campo, Cargando, Encabezado, Entrada, Etiqueta, Indicador, Modal, Selector, Tabla, Tarjeta, Td, Vacio,
} from "@/components/ui";

const VACIO = {
  codigo: "", nombre: "", categoria_id: "", unidad: "unidad", precio_individual: "", precio_mayor: "",
  cantidad_minima_mayor: "12", stock_minimo: "0", activo: true, tipo_impuesto: "gravado_15", costo_promedio: "0",
  precio_oferta: "", oferta_hasta: "", equivalente_id: "", proxima_llegada: "",
};

/** Margen sobre el precio sin ISV. */
function margen(p: { precio: number; costo: number; tipo_impuesto: string }) {
  const tasa = p.tipo_impuesto === "gravado_15" ? 0.15 : p.tipo_impuesto === "gravado_18" ? 0.18 : 0;
  const sinIsv = p.precio / (1 + tasa);
  return sinIsv > 0 ? ((sinIsv - p.costo) / sinIsv) * 100 : 0;
}
type Form = typeof VACIO;

export default function Productos() {
  const [productos, setProductos] = useState<Producto[] | null>(null);
  const [categorias, setCategorias] = useState<Categoria[]>([]);
  const [q, setQ] = useState("");
  const [cat, setCat] = useState("");
  const [verInactivos, setVerInactivos] = useState(false);
  const [error, setError] = useState("");
  const [exito, setExito] = useState("");
  const [editando, setEditando] = useState<Producto | "nuevo" | null>(null);
  const [historial, setHistorial] = useState<Producto | null>(null);
  const [nuevaCat, setNuevaCat] = useState(false);

  const cargar = useCallback(async () => {
    try {
      const [p, c] = await Promise.all([api<Producto[]>("/productos"), api<Categoria[]>("/categorias")]);
      setProductos(p); setCategorias(c);
    } catch (e) { setError((e as Error).message); }
  }, []);
  useEffect(() => { cargar(); }, [cargar]);

  const lista = useMemo(() => (productos ?? []).filter((p) =>
    (verInactivos || p.activo) && (!cat || String(p.categoria_id) === cat) &&
    (!q || `${p.nombre} ${p.codigo ?? ""}`.toLowerCase().includes(q.toLowerCase()))), [productos, q, cat, verInactivos]);

  const activos = (productos ?? []).filter((p) => p.activo);

  return (
    <>
      <Encabezado titulo="Productos y precios" descripcion="Catálogo con precio individual y por mayor. Cada cambio de precio queda en el historial."
        acciones={<>
          <Boton variante="secundario" icono={<Tag className="size-4" />} onClick={() => setNuevaCat(true)}>Nueva categoría</Boton>
          <Boton icono={<Plus className="size-4" />} onClick={() => setEditando("nuevo")}>Nuevo producto</Boton>
        </>} />
      {exito && <Aviso tipo="exito" onCerrar={() => setExito("")}>{exito}</Aviso>}
      {error && <Aviso onCerrar={() => setError("")}>{error}</Aviso>}

      <div className="mb-5 grid grid-cols-2 gap-3 sm:mb-6 sm:gap-4 lg:grid-cols-3">
        <Indicador etiqueta="Productos activos" valor={activos.length} icono={<Package />} />
        <Indicador etiqueta="Categorías" valor={categorias.length} icono={<Tag />} tono="sky" />
        <Indicador etiqueta="Bajo el mínimo" valor={activos.filter((p) => existencia(p) <= p.stock_minimo).length} icono={<Package />} tono="rose" />
      </div>

      <Tarjeta sinPadding>
        <div className="flex flex-wrap items-center gap-3 border-b border-slate-100 p-4">
          <Buscador valor={q} onCambio={setQ} placeholder="Buscar por nombre o código" className="w-full max-w-sm" />
          <Selector value={cat} onChange={(e) => setCat(e.target.value)} className="max-w-48">
            <option value="">Todas las categorías</option>
            {categorias.map((c) => <option key={c.id} value={c.id}>{c.nombre}</option>)}
          </Selector>
          <label className="flex items-center gap-2 text-sm text-slate-600">
            <input type="checkbox" checked={verInactivos} onChange={(e) => setVerInactivos(e.target.checked)} className="accent-marca-700" /> Ver inactivos
          </label>
        </div>
        {!productos ? <Cargando /> : (
          <Tabla columnas={["Producto", "Categoría", "Impuesto", "Precio individual", "Precio por mayor", "Costo y margen", "Existencias", "Estado", ""]}
            vacio={lista.length === 0 && <Vacio icono={<Package />} titulo="No hay productos" texto="Agrega el primero con «Nuevo producto»."
              accion={<Boton icono={<Plus className="size-4" />} onClick={() => setEditando("nuevo")}>Nuevo producto</Boton>} />}>
            {lista.map((p) => {
              const hay = existencia(p);
              return (
                <tr key={p.id} className="hover:bg-slate-50">
                  <Td className="min-w-48"><p className="font-semibold text-marca-950">{p.nombre}</p><p className="text-xs text-slate-500">{p.codigo ? `Código ${p.codigo} · ` : ""}{p.unidad}</p></Td>
                  <Td className="text-slate-600">{p.categorias?.nombre ?? "—"}</Td>
                  <Td><Etiqueta tono={p.tipo_impuesto === "exento" ? "gris" : "azul"}>{NOMBRE_IMPUESTO[p.tipo_impuesto]}</Etiqueta></Td>
                  <Td className="tabular font-medium">{lempiras(p.precio_individual)}
                    {ofertaVigente(p, hoy()) && <span className="block text-xs font-normal text-violet-700">Oferta {lempiras(p.precio_oferta)}{p.oferta_hasta ? ` hasta ${fecha(p.oferta_hasta)}` : ""}</span>}</Td>
                  <Td className="tabular">{lempiras(p.precio_mayor)}<span className="block text-xs text-slate-500">desde {p.cantidad_minima_mayor} u.</span></Td>
                  <Td className="tabular">
                    {Number(p.costo_promedio) > 0 ? (() => {
                      const m = margen({ precio: Number(p.precio_mayor), costo: Number(p.costo_promedio), tipo_impuesto: p.tipo_impuesto });
                      return <>{lempiras(p.costo_promedio)}<span className={`block text-xs ${m < 0 ? "font-semibold text-red-600" : m < 10 ? "text-amber-700" : "text-slate-500"}`}>
                        {m < 0 ? "Pierde en precio por mayor" : `Margen ${m.toFixed(0)} % (por mayor)`}</span></>;
                    })() : <span className="text-xs text-slate-400">Sin costo</span>}
                  </Td>
                  <Td><Etiqueta tono={hay <= 0 ? "rojo" : hay <= p.stock_minimo ? "ambar" : "verde"}>{hay} {hay <= p.stock_minimo && `(mín. ${p.stock_minimo})`}</Etiqueta></Td>
                  <Td>{p.activo ? <Etiqueta tono="verde">Activo</Etiqueta> : <Etiqueta>Inactivo</Etiqueta>}</Td>
                  <Td className="whitespace-nowrap text-right">
                    <Boton tamano="sm" variante="fantasma" icono={<History className="size-3.5" />} onClick={() => setHistorial(p)}>Historial</Boton>
                    <Boton tamano="sm" variante="fantasma" icono={<Pencil className="size-3.5" />} onClick={() => setEditando(p)}>Editar</Boton>
                  </Td>
                </tr>
              );
            })}
          </Tabla>
        )}
      </Tarjeta>

      <FormProducto producto={editando} categorias={categorias} productos={productos ?? []} onCerrar={() => setEditando(null)}
        onGuardado={(m) => { setEditando(null); setExito(m); cargar(); }} />
      <Historial producto={historial} onCerrar={() => setHistorial(null)} />
      <NuevaCategoria abierto={nuevaCat} onCerrar={() => setNuevaCat(false)} onCreada={(c) => { setCategorias((x) => [...x, c]); setExito(`Categoría «${c.nombre}» creada`); }} />
    </>
  );
}

function FormProducto({ producto, categorias, productos, onCerrar, onGuardado }: {
  producto: Producto | "nuevo" | null; categorias: Categoria[]; productos: Producto[]; onCerrar: () => void; onGuardado: (m: string) => void;
}) {
  const [f, setF] = useState<Form>(VACIO);
  const [error, setError] = useState("");
  const [guardando, setGuardando] = useState(false);
  const [avisoCosto, setAvisoCosto] = useState(false);
  const nuevo = producto === "nuevo";

  useEffect(() => {
    setError(""); setAvisoCosto(false);
    if (!producto || producto === "nuevo") return setF(VACIO);
    setF({
      codigo: producto.codigo ?? "", nombre: producto.nombre, categoria_id: producto.categoria_id ? String(producto.categoria_id) : "",
      unidad: producto.unidad, precio_individual: String(producto.precio_individual), precio_mayor: String(producto.precio_mayor),
      cantidad_minima_mayor: String(producto.cantidad_minima_mayor), stock_minimo: String(producto.stock_minimo), activo: producto.activo,
      tipo_impuesto: producto.tipo_impuesto, costo_promedio: String(producto.costo_promedio ?? 0),
      precio_oferta: producto.precio_oferta ? String(producto.precio_oferta) : "", oferta_hasta: producto.oferta_hasta ?? "",
      equivalente_id: producto.equivalente_id ? String(producto.equivalente_id) : "", proxima_llegada: producto.proxima_llegada ?? "",
    });
  }, [producto]);

  async function guardar(e: React.FormEvent) {
    e.preventDefault(); setError(""); setGuardando(true);
    const cuerpo = {
      ...f, categoria_id: f.categoria_id ? Number(f.categoria_id) : null,
      precio_individual: Number(f.precio_individual), precio_mayor: Number(f.precio_mayor),
      cantidad_minima_mayor: Number(f.cantidad_minima_mayor), stock_minimo: Number(f.stock_minimo),
      costo_promedio: Number(f.costo_promedio || 0), precio_oferta: f.precio_oferta ? Number(f.precio_oferta) : null,
      oferta_hasta: f.oferta_hasta || null, equivalente_id: f.equivalente_id ? Number(f.equivalente_id) : null,
      proxima_llegada: f.proxima_llegada || null,
    };
    const m = margen({ precio: cuerpo.precio_mayor, costo: cuerpo.costo_promedio, tipo_impuesto: f.tipo_impuesto });
    // Primer intento: avisa; si vuelve a presionar Guardar, se guarda igual.
    if (cuerpo.costo_promedio > 0 && m < 0 && !avisoCosto) { setAvisoCosto(true); setGuardando(false); return; }
    try {
      if (nuevo) await enviar("/productos", cuerpo);
      else await enviar(`/productos/${(producto as Producto).id}`, cuerpo, "PATCH");
      onGuardado(nuevo ? `Producto «${f.nombre}» registrado` : `Producto «${f.nombre}» actualizado`);
    } catch (er) { setError((er as Error).message); } finally { setGuardando(false); }
  }
  const set = (k: keyof Form) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => setF({ ...f, [k]: e.target.value });

  return (
    <Modal abierto={!!producto} titulo={nuevo ? "Nuevo producto" : "Editar producto"}
      descripcion={nuevo ? "Registra el producto con sus dos precios." : "Si cambias un precio, el anterior se guarda en el historial."} onCerrar={onCerrar} ancho="max-w-2xl">
      <form onSubmit={guardar} className="space-y-4">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <Campo etiqueta="Nombre" className="sm:col-span-2"><Entrada required value={f.nombre} onChange={set("nombre")} /></Campo>
          <Campo etiqueta="Código (opcional)"><Entrada value={f.codigo} onChange={set("codigo")} /></Campo>
          <Campo etiqueta="Categoría">
            <Selector value={f.categoria_id} onChange={set("categoria_id")}>
              <option value="">Sin categoría</option>
              {categorias.map((c) => <option key={c.id} value={c.id}>{c.nombre}</option>)}
            </Selector>
          </Campo>
          <Campo etiqueta="Unidad"><Entrada value={f.unidad} onChange={set("unidad")} placeholder="unidad, libra, caja…" /></Campo>
          <Campo etiqueta="Stock mínimo" ayuda="Avisa cuando quede esto o menos"><Entrada type="number" min="0" value={f.stock_minimo} onChange={set("stock_minimo")} /></Campo>
        </div>
        <div className="grid grid-cols-1 gap-4 rounded-xl bg-slate-50 p-4 sm:grid-cols-3">
          <Campo etiqueta="Precio individual (L)"><Entrada required type="number" step="0.01" min="0.01" value={f.precio_individual} onChange={set("precio_individual")} className="tabular" /></Campo>
          <Campo etiqueta="Precio por mayor (L)"><Entrada required type="number" step="0.01" min="0.01" value={f.precio_mayor} onChange={set("precio_mayor")} className="tabular" /></Campo>
          <Campo etiqueta="Por mayor desde" ayuda="Unidades"><Entrada required type="number" min="1" value={f.cantidad_minima_mayor} onChange={set("cantidad_minima_mayor")} /></Campo>
          <Campo etiqueta="Impuesto (ISV)" ayuda="Los precios ya incluyen el ISV">
            <Selector value={f.tipo_impuesto} onChange={set("tipo_impuesto")}>
              <option value="gravado_15">Gravado 15 %</option>
              <option value="gravado_18">Gravado 18 % (bebidas alcohólicas, cigarrillos)</option>
              <option value="exento">Exento (canasta básica, medicinas)</option>
            </Selector>
          </Campo>
          <Campo etiqueta="Costo (L, sin ISV)" ayuda="Se actualiza solo con cada compra">
            <Entrada type="number" step="0.01" min="0" value={f.costo_promedio} onChange={set("costo_promedio")} className="tabular" />
          </Campo>
          <div className="flex items-end pb-2 text-sm text-slate-600">
            {Number(f.costo_promedio) > 0 && Number(f.precio_mayor) > 0 && (() => {
              const m = margen({ precio: Number(f.precio_mayor), costo: Number(f.costo_promedio), tipo_impuesto: f.tipo_impuesto });
              return <span className={m < 0 ? "font-semibold text-red-600" : ""}>Margen por mayor: {m.toFixed(1)} %</span>;
            })()}
          </div>
        </div>
        <details className="rounded-xl border border-slate-200 p-4" open={!!(f.precio_oferta || f.equivalente_id || f.proxima_llegada)}>
          <summary className="cursor-pointer text-sm font-medium text-slate-700">Oferta, producto equivalente y próxima llegada</summary>
          <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Campo etiqueta="Precio de oferta (L)" ayuda="Temporada especial. Déjalo vacío si no hay oferta">
              <Entrada type="number" step="0.01" min="0" value={f.precio_oferta} onChange={set("precio_oferta")} className="tabular" />
            </Campo>
            <Campo etiqueta="Oferta válida hasta" ayuda="Vacío = sin fecha de fin"><Entrada type="date" value={f.oferta_hasta} onChange={set("oferta_hasta")} /></Campo>
            <Campo etiqueta="Producto equivalente" ayuda="Se ofrece cuando este se agota">
              <Selector value={f.equivalente_id} onChange={set("equivalente_id")}>
                <option value="">Ninguno</option>
                {productos.filter((x) => x.activo && (producto === "nuevo" || x.id !== producto?.id)).map((x) => <option key={x.id} value={x.id}>{x.nombre}</option>)}
              </Selector>
            </Campo>
            <Campo etiqueta="Próxima llegada" ayuda="Para informar al cliente cuando está agotado"><Entrada type="date" value={f.proxima_llegada} onChange={set("proxima_llegada")} /></Campo>
          </div>
        </details>
        {!nuevo && (
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" checked={f.activo} onChange={(e) => setF({ ...f, activo: e.target.checked })} className="accent-marca-700" />
            Producto activo (si lo desactivas ya no aparece para vender)
          </label>
        )}
        {avisoCosto && <Aviso tipo="info">El precio por mayor queda por debajo del costo (sin ISV): se vendería con pérdida. Revisa los precios o presiona Guardar otra vez para guardarlo así.</Aviso>}
        {error && <Aviso>{error}</Aviso>}
        <div className="flex justify-end gap-2 border-t border-slate-100 pt-4">
          <Boton type="button" variante="secundario" onClick={onCerrar}>Cancelar</Boton>
          <Boton type="submit" cargando={guardando}>{nuevo ? "Registrar producto" : "Guardar cambios"}</Boton>
        </div>
      </form>
    </Modal>
  );
}

interface CambioPrecio { id: number; precio_individual: number; precio_mayor: number; cambiado_en: string; personal: { nombre: string } | null }

function Historial({ producto, onCerrar }: { producto: Producto | null; onCerrar: () => void }) {
  const [lista, setLista] = useState<CambioPrecio[] | null>(null);
  useEffect(() => {
    setLista(null);
    if (producto) api<CambioPrecio[]>(`/productos/${producto.id}/historial`).then(setLista).catch(() => setLista([]));
  }, [producto]);
  return (
    <Modal abierto={!!producto} titulo="Historial de precios" descripcion={producto?.nombre} onCerrar={onCerrar}>
      {producto && (
        <div className="mb-4 rounded-lg bg-marca-50 px-4 py-3 text-sm text-marca-900">
          Precio vigente: <b className="tabular">{lempiras(producto.precio_individual)}</b> individual · <b className="tabular">{lempiras(producto.precio_mayor)}</b> por mayor
        </div>
      )}
      {!lista ? <Cargando /> : lista.length === 0 ? <Vacio titulo="Sin cambios de precio" texto="Este producto mantiene su precio original." /> : (
        <ul className="divide-y divide-slate-100 text-sm">
          {lista.map((h) => (
            <li key={h.id} className="flex justify-between gap-3 py-2.5">
              <div><p className="text-slate-500">{fechaHora(h.cambiado_en)}</p><p className="text-xs text-slate-400">{h.personal?.nombre ?? ""}</p></div>
              <div className="tabular text-right">{lempiras(h.precio_individual)} <span className="text-slate-400">/</span> {lempiras(h.precio_mayor)}</div>
            </li>
          ))}
        </ul>
      )}
    </Modal>
  );
}

function NuevaCategoria({ abierto, onCerrar, onCreada }: { abierto: boolean; onCerrar: () => void; onCreada: (c: Categoria) => void }) {
  const [nombre, setNombre] = useState("");
  const [error, setError] = useState("");
  async function guardar(e: React.FormEvent) {
    e.preventDefault(); setError("");
    try { onCreada(await enviar<Categoria>("/categorias", { nombre })); setNombre(""); onCerrar(); }
    catch (er) { setError((er as Error).message); }
  }
  return (
    <Modal abierto={abierto} titulo="Nueva categoría" onCerrar={onCerrar}>
      <form onSubmit={guardar} className="space-y-4">
        <Campo etiqueta="Nombre"><Entrada required value={nombre} onChange={(e) => setNombre(e.target.value)} placeholder="Ej. Bebidas, Granos, Limpieza" /></Campo>
        {error && <Aviso>{error}</Aviso>}
        <div className="flex justify-end gap-2"><Boton type="button" variante="secundario" onClick={onCerrar}>Cancelar</Boton><Boton type="submit">Crear</Boton></div>
      </form>
    </Modal>
  );
}
