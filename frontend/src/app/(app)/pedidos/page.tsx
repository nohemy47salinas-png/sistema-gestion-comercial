"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { CheckCircle2, Minus, Package, Plus, ShoppingCart, Trash2, UserPlus, X, XCircle } from "lucide-react";
import { api, enviar } from "@/lib/api";
import { fecha, fechaHora, hoy, lempiras } from "@/lib/formato";
import { existencia, nombreCliente, ofertaVigente, precioSegunCantidad, type Categoria, type Cliente, type Pedido, type Producto } from "@/lib/tipos";
import { DetallePedido, NuevoCliente } from "@/components/pedidos";
import {
  Aviso, Boton, Buscador, Cargando, Confirmar, cx, Encabezado, Entrada, ESTADO_PEDIDO, Etiqueta, Modal, Pestanas, Selector, Tabla, Tarjeta, Td, Vacio,
} from "@/components/ui";

type Vista = "nuevo" | "lista";

/** Color de la tarjeta del producto según su categoría (tonos de la marca). */
const COLORES_CATEGORIA = [
  "from-marca-600 to-marca-900",
  "from-acento-500 to-acento-700",
  "from-sky-500 to-marca-700",
  "from-amber-400 to-orange-600",
  "from-indigo-500 to-marca-800",
  "from-rose-400 to-acento-700",
];

export default function Pedidos() {
  const [vista, setVista] = useState<Vista>("nuevo");
  const [pendientes, setPendientes] = useState<number | undefined>();
  return (
    <>
      <Encabezado titulo="Pedidos" descripcion="Registra el pedido del cliente y pásalo a caja sin repetir datos." />
      <Pestanas<Vista> valor={vista} onCambio={setVista} opciones={[
        { valor: "nuevo", etiqueta: "Nuevo pedido" },
        { valor: "lista", etiqueta: "Pedidos registrados", contador: pendientes },
      ]} />
      {vista === "nuevo" ? <PuntoDeVenta onRegistrado={() => setPendientes(undefined)} /> : <ListaPedidos onPendientes={setPendientes} />}
    </>
  );
}

/* ====================== Punto de venta ====================== */
function PuntoDeVenta({ onRegistrado }: { onRegistrado: () => void }) {
  const [productos, setProductos] = useState<Producto[] | null>(null);
  const [categorias, setCategorias] = useState<Categoria[]>([]);
  const [clientes, setClientes] = useState<Cliente[]>([]);
  const [busqueda, setBusqueda] = useState("");
  const [categoria, setCategoria] = useState<number | "todas">("todas");
  const [carrito, setCarrito] = useState<Map<number, number>>(new Map());
  const [clienteId, setClienteId] = useState<string>("");
  const [clienteNombre, setClienteNombre] = useState("");
  const [error, setError] = useState("");
  const [guardando, setGuardando] = useState(false);
  const [registrado, setRegistrado] = useState<Pedido | null>(null);
  const [nuevoCliente, setNuevoCliente] = useState(false);
  const [verCarrito, setVerCarrito] = useState(false);

  const cargar = useCallback(async () => {
    try {
      const [p, c, cl] = await Promise.all([
        api<Producto[]>("/productos"), api<Categoria[]>("/categorias"), api<Cliente[]>("/clientes"),
      ]);
      setProductos(p.filter((x) => x.activo)); setCategorias(c); setClientes(cl);
    } catch (e) { setError((e as Error).message); }
  }, []);
  useEffect(() => { cargar(); }, [cargar]);

  const filtrados = useMemo(() => {
    const q = busqueda.trim().toLowerCase();
    return (productos ?? []).filter((p) =>
      (categoria === "todas" || p.categoria_id === categoria) &&
      (!q || p.nombre.toLowerCase().includes(q) || (p.codigo ?? "").toLowerCase().includes(q)));
  }, [productos, busqueda, categoria]);

  const lineas = useMemo(() => [...carrito.entries()].map(([id, cantidad]) => {
    const p = productos?.find((x) => x.id === id);
    if (!p) return null;
    const { mayor, oferta, precio } = precioSegunCantidad(p, cantidad, hoy());
    return { p, cantidad, mayor, oferta, precio, subtotal: precio * cantidad };
  }).filter((l) => l !== null), [carrito, productos]);
  const total = lineas.reduce((s, l) => s + l.subtotal, 0);
  const unidades = lineas.reduce((s, l) => s + l.cantidad, 0);

  function cambiar(id: number, cantidad: number) {
    const p = productos?.find((x) => x.id === id);
    if (!p) return;
    const max = existencia(p);
    const c = Math.max(0, Math.min(Math.floor(cantidad) || 0, max));
    setCarrito((prev) => {
      const n = new Map(prev);
      if (c <= 0) n.delete(id); else n.set(id, c);
      return n;
    });
  }

  async function registrar() {
    setError(""); setGuardando(true);
    try {
      const pedido = await enviar<Pedido>("/pedidos", {
        cliente_id: clienteId ? Number(clienteId) : null,
        cliente_nombre: clienteId ? null : clienteNombre,
        lineas: lineas.map((l) => ({ producto_id: l.p.id, cantidad: l.cantidad })),
      });
      setRegistrado(pedido); setVerCarrito(false);
      setCarrito(new Map()); setClienteId(""); setClienteNombre("");
      onRegistrado();
    } catch (e) { setError((e as Error).message); } finally { setGuardando(false); }
  }

  if (!productos) return error ? <Aviso>{error}</Aviso> : <Cargando />;

  const panelCarrito = (
    <div className="flex h-full min-h-0 flex-col">
          <div className="flex shrink-0 items-center justify-between border-b border-slate-100 px-4 py-3 sm:px-5">
            <h2 className="flex items-center gap-2 text-[15px] font-bold text-marca-950"><span className="grid size-7 place-items-center rounded-lg bg-gradient-to-br from-marca-700 to-marca-950 text-white"><ShoppingCart className="size-4" /></span> Pedido actual</h2>
            <div className="flex items-center gap-1">
              {lineas.length > 0 && <button onClick={() => setCarrito(new Map())} className="rounded-lg px-2 py-1.5 text-xs text-slate-500 hover:text-red-600">Vaciar</button>}
              <button onClick={() => setVerCarrito(false)} className="rounded-lg p-2 text-slate-400 hover:bg-slate-100 md:hidden" aria-label="Cerrar"><X className="size-5" /></button>
            </div>
          </div>

          <div className="shrink-0 space-y-2 border-b border-slate-100 p-4">
            <div className="flex gap-2">
              <BuscarCliente clientes={clientes} valor={clienteId} onCambio={setClienteId} />
              <Boton variante="secundario" onClick={() => setNuevoCliente(true)} title="Registrar cliente" aria-label="Registrar cliente nuevo" icono={<UserPlus className="size-4" />} />
            </div>
            {!clienteId && <Entrada placeholder="Nombre del cliente (opcional)" value={clienteNombre} onChange={(e) => setClienteNombre(e.target.value)} />}
          </div>

          {lineas.length === 0 ? (
            <div className="flex flex-1 items-center justify-center"><Vacio icono={<ShoppingCart />} titulo="El pedido está vacío" texto="Toca un producto para agregarlo." /></div>
          ) : (
            <ul className="min-h-0 flex-1 divide-y divide-slate-100 overflow-y-auto">
              {lineas.map((l) => (
                <li key={l.p.id} className="animate-aparecer px-4 py-3">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold text-marca-950">{l.p.nombre}</p>
                      <p className="tabular text-xs text-slate-500">
                        {lempiras(l.precio)} c/u {l.mayor && <Etiqueta tono="azul">Por mayor</Etiqueta>}{l.oferta && <Etiqueta tono="violeta">Oferta</Etiqueta>}
                      </p>
                    </div>
                    <p className="tabular text-sm font-semibold">{lempiras(l.subtotal)}</p>
                  </div>
                  <div className="mt-2 flex items-center gap-2">
                    <button onClick={() => cambiar(l.p.id, l.cantidad - 1)} aria-label={`Quitar uno de ${l.p.nombre}`} className="grid size-10 place-items-center rounded-lg bg-marca-50 text-marca-800 transition hover:bg-marca-100 active:scale-90 sm:size-8"><Minus className="size-4" /></button>
                    <input aria-label={`Cantidad de ${l.p.nombre}`} value={l.cantidad} onChange={(e) => cambiar(l.p.id, Number(e.target.value))} inputMode="numeric"
                      className="tabular w-14 rounded-lg border border-slate-200 py-2 text-center text-base font-semibold text-marca-950 focus:border-marca-500 focus:outline-none sm:py-1.5 sm:text-sm" />
                    <button onClick={() => cambiar(l.p.id, l.cantidad + 1)} aria-label={`Agregar uno de ${l.p.nombre}`} disabled={l.cantidad >= existencia(l.p)} className="grid size-10 place-items-center rounded-lg bg-gradient-to-b from-marca-700 to-marca-900 text-white shadow-sm transition hover:brightness-110 active:scale-90 disabled:opacity-40 sm:size-8"><Plus className="size-4" /></button>
                    {!l.mayor && !l.oferta && l.p.cantidad_minima_mayor - l.cantidad <= 3 && (
                      <span className="text-[11px] text-sky-700">+{l.p.cantidad_minima_mayor - l.cantidad} para precio mayor</span>
                    )}
                    <button onClick={() => cambiar(l.p.id, 0)} className="ml-auto rounded-lg p-2.5 text-slate-400 hover:bg-red-50 hover:text-red-600" aria-label={`Quitar ${l.p.nombre} del pedido`}><Trash2 className="size-4" /></button>
                  </div>
                </li>
              ))}
            </ul>
          )}

          <div className="shrink-0 space-y-3 border-t border-slate-100 bg-gradient-to-b from-marca-50/40 to-marca-50 p-4 sm:p-5">
            <div className="flex justify-between text-sm text-slate-500"><span>Productos</span><span className="tabular">{unidades} unidades</span></div>
            <div className="flex items-baseline justify-between">
              <span className="text-base font-bold text-marca-950">Total</span>
              <span className="tabular text-[28px] font-extrabold tracking-tight text-marca-900">{lempiras(total)}</span>
            </div>
            {error && <Aviso onCerrar={() => setError("")}>{error}</Aviso>}
            <Boton tamano="lg" variante="acento" className="w-full" disabled={lineas.length === 0} cargando={guardando} onClick={registrar}>
              Registrar pedido y enviar a caja
            </Boton>
            <p className="text-center text-xs text-slate-500">El inventario se descuenta cuando caja cobra el pedido.</p>
          </div>
    </div>
  );

  return (
    <div className="grid grid-cols-1 gap-4 pb-24 md:grid-cols-[minmax(0,1fr)_320px] md:pb-0 lg:grid-cols-[minmax(0,1fr)_360px] xl:gap-6 2xl:grid-cols-[minmax(0,1fr)_400px]">
      {/* Catálogo */}
      <Tarjeta sinPadding className="min-w-0">
        <div className="space-y-3 border-b border-slate-100 p-3 sm:p-4">
          <form onSubmit={(e) => {
            e.preventDefault();
            // Lector de código de barras: escribe el código y presiona Enter.
            const q = busqueda.trim().toLowerCase();
            const exacto = productos.find((p) => (p.codigo ?? "").toLowerCase() === q) ?? (filtrados.length === 1 ? filtrados[0] : null);
            if (exacto && existencia(exacto) > 0) { cambiar(exacto.id, (carrito.get(exacto.id) ?? 0) + 1); setBusqueda(""); }
          }}>
            <Buscador valor={busqueda} onCambio={setBusqueda} placeholder="Buscar por nombre o código (Enter agrega)" />
          </form>
          <div className="flex gap-2 overflow-x-auto pb-1">
            {[{ id: "todas" as const, nombre: "Todos" }, ...categorias].map((c) => (
              <button key={c.id} onClick={() => setCategoria(c.id)}
                className={cx("whitespace-nowrap rounded-full px-4 py-2 text-sm font-semibold transition duration-200 sm:py-1.5",
                  categoria === c.id ? "bg-gradient-to-b from-marca-700 to-marca-900 text-white shadow-md shadow-marca-900/25" : "bg-white text-slate-600 ring-1 ring-inset ring-slate-200 hover:bg-marca-50 hover:text-marca-900 hover:ring-marca-200")}>
                {c.nombre}
              </button>
            ))}
          </div>
        </div>
        {filtrados.length === 0 ? (
          <Vacio icono={<Package />} titulo={productos.length ? "No se encontraron productos" : "Aún no hay productos"}
            texto={productos.length ? "Prueba con otra búsqueda." : "La administradora los agrega en Productos y precios."} />
        ) : (
          <div className="grid grid-cols-2 gap-2.5 p-3 sm:grid-cols-3 sm:gap-3 sm:p-4 md:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4">
            {filtrados.map((p) => {
              const hay = existencia(p);
              const enCarrito = carrito.get(p.id) ?? 0;
              return (
                <button key={p.id} disabled={hay <= 0} onClick={() => cambiar(p.id, enCarrito + 1)} aria-label={`${p.nombre}, ${lempiras(p.precio_individual)}, ${hay <= 0 ? "agotado" : `${hay} disponibles`}`}
                  className={cx("group relative flex flex-col overflow-hidden rounded-2xl border bg-white text-left transition duration-200 active:scale-[0.97]",
                    enCarrito ? "border-marca-600 shadow-lg shadow-marca-900/15 ring-2 ring-marca-600/25" : "border-slate-200/80 hover:-translate-y-0.5 hover:border-marca-300 hover:shadow-elevada",
                    hay <= 0 && "cursor-not-allowed opacity-50")}>
                  <div className={cx("relative flex h-14 items-center justify-center overflow-hidden bg-gradient-to-br sm:h-20", COLORES_CATEGORIA[(p.categoria_id ?? 0) % COLORES_CATEGORIA.length])}>
                    <span aria-hidden className="absolute -right-4 -top-4 size-16 rounded-full bg-white/15 transition-transform duration-500 group-hover:scale-150" />
                    <span className="relative text-2xl font-extrabold tracking-tight text-white drop-shadow-sm transition-transform duration-300 group-hover:scale-110">{p.nombre.slice(0, 2).toUpperCase()}</span>
                  </div>
                  <div className="flex flex-1 flex-col p-3">
                    <p className="line-clamp-2 text-sm font-semibold leading-snug text-slate-800">{p.nombre}</p>
                    <p className="tabular mt-1 text-lg font-extrabold text-marca-900">{lempiras(p.precio_individual)}</p>
                    <p className="tabular text-[11px] text-slate-600">Mayor {lempiras(p.precio_mayor)} desde {p.cantidad_minima_mayor}</p>
                    {ofertaVigente(p, hoy()) && <p className="tabular text-[11px] font-semibold text-violet-700">Oferta {lempiras(p.precio_oferta)}</p>}
                    <p className={cx("mt-1.5 text-[11px] font-medium", hay <= 0 ? "text-red-600" : hay <= p.stock_minimo ? "text-amber-700" : "text-slate-600")}>
                      {hay <= 0 ? "Agotado" : `${hay} disponibles`}
                    </p>
                    {hay <= 0 && p.equivalente && <p className="text-[11px] text-slate-700">Ofrecer: {p.equivalente.nombre}</p>}
                    {hay <= 0 && p.proxima_llegada && <p className="text-[11px] text-slate-700">Llega: {fecha(p.proxima_llegada)}</p>}
                    {hay <= 0 && !p.equivalente && !p.proxima_llegada && <p className="text-[11px] text-slate-500">Sin fecha de llegada</p>}
                  </div>
                  {enCarrito > 0 && (
                    <span key={enCarrito} className="absolute right-2 top-2 grid size-7 animate-emerger place-items-center rounded-full bg-acento-600 text-xs font-bold text-white shadow-md shadow-acento-900/30 ring-2 ring-white">{enCarrito}</span>
                  )}
                </button>
              );
            })}
          </div>
        )}
      </Tarjeta>

      {/* Carrito: columna fija en tablet y computadora */}
      <div className="hidden md:sticky md:top-[4.5rem] md:block md:h-[calc(100dvh-6rem)] md:self-start xl:top-[5.75rem] xl:h-[calc(100dvh-7rem)]">
        <section className="h-full overflow-hidden rounded-2xl border border-slate-200/70 bg-white shadow-elevada">{panelCarrito}</section>
      </div>

      {/* Carrito en celular: barra abajo y panel deslizable */}
      <button onClick={() => setVerCarrito(true)}
        className="fixed inset-x-3 bottom-3 z-30 flex items-center justify-between rounded-2xl bg-gradient-to-r from-marca-800 to-marca-950 px-4 py-3.5 text-white shadow-xl shadow-marca-950/30 ring-1 ring-white/10 transition active:scale-[0.98] md:hidden">
        <span className="flex items-center gap-2.5 font-semibold"><span className="relative"><ShoppingCart className="size-5" />{unidades > 0 && <span key={unidades} className="absolute -right-2.5 -top-2.5 grid size-5 animate-emerger place-items-center rounded-full bg-acento-600 text-[10px] font-bold ring-2 ring-marca-900">{unidades}</span>}</span> Ver pedido</span>
        <span className="tabular text-lg font-extrabold">{lempiras(total)}</span>
      </button>
      {verCarrito && (
        <div className="fixed inset-0 z-40 flex animate-desvanecer items-end bg-marca-950/50 backdrop-blur-sm md:hidden" onClick={(e) => e.target === e.currentTarget && setVerCarrito(false)}>
          <section className="h-[88dvh] w-full animate-subir overflow-hidden rounded-t-3xl bg-white shadow-2xl">{panelCarrito}</section>
        </div>
      )}

      <Modal abierto={!!registrado} titulo="Pedido registrado" onCerrar={() => setRegistrado(null)}
        pie={<Boton onClick={() => { setRegistrado(null); cargar(); }}>Nuevo pedido</Boton>}>
        {registrado && (
          <div className="text-center">
            <CheckCircle2 className="mx-auto size-12 text-emerald-500" />
            <p className="mt-3 text-sm text-slate-500">Número de pedido</p>
            <p className="text-4xl font-semibold tracking-tight">#{registrado.numero}</p>
            <p className="mt-2 text-sm text-slate-600">{nombreCliente(registrado)} · <span className="tabular font-medium">{lempiras(registrado.total)}</span></p>
            <p className="mt-4 rounded-lg bg-amber-50 px-4 py-2 text-sm text-amber-800">Indica al cliente que pase a caja con el número #{registrado.numero}.</p>
          </div>
        )}
      </Modal>

      <NuevoCliente abierto={nuevoCliente} onCerrar={() => setNuevoCliente(false)}
        onCreado={(c) => { setClientes((x) => [...x, c].sort((a, b) => a.nombre.localeCompare(b.nombre))); setClienteId(String(c.id)); }} />
    </div>
  );
}

/* ====================== Lista de pedidos ====================== */
function ListaPedidos({ onPendientes }: { onPendientes: (n: number) => void }) {
  const [pedidos, setPedidos] = useState<Pedido[] | null>(null);
  const [estado, setEstado] = useState("");
  const [error, setError] = useState("");
  const [aviso, setAviso] = useState("");
  const [detalle, setDetalle] = useState<Pedido | null>(null);
  const [cancelando, setCancelando] = useState<Pedido | null>(null);
  const anteriores = useRef<Map<number, string>>(new Map());

  const cargar = useCallback(async () => {
    try {
      const lista = await api<Pedido[]>(`/pedidos${estado ? `?estado=${estado}` : ""}`);
      // 4.6 Avisa a Atención al cliente cuando caja cobra un pedido.
      const cobrados = lista.filter((p) => p.estado === "cobrado" && anteriores.current.get(p.id) === "pendiente");
      if (cobrados.length) setAviso(`Venta confirmada: ${cobrados.map((p) => `#${p.numero}`).join(", ")} ya ${cobrados.length > 1 ? "fueron cobrados" : "fue cobrado"} en caja.`);
      anteriores.current = new Map(lista.map((p) => [p.id, p.estado]));
      setPedidos(lista);
      if (!estado) onPendientes(lista.filter((p) => p.estado === "pendiente").length);
    } catch (e) { setError((e as Error).message); }
  }, [estado, onPendientes]);
  useEffect(() => {
    cargar();
    const t = setInterval(cargar, 20000);
    return () => clearInterval(t);
  }, [cargar]);

  return (
    <Tarjeta sinPadding>
      <div className="flex flex-wrap items-center gap-3 border-b border-slate-100 p-4">
        <Selector value={estado} onChange={(e) => setEstado(e.target.value)} className="max-w-52">
          <option value="">Todos los estados</option>
          <option value="pendiente">Pendientes de cobro</option>
          <option value="cobrado">Cobrados (venta confirmada)</option>
          <option value="cancelado">Cancelados</option>
          <option value="anulado">Facturas anuladas</option>
        </Selector>
        <Boton variante="secundario" onClick={cargar}>Actualizar</Boton>
      </div>
      {error && <div className="p-4 pb-0"><Aviso>{error}</Aviso></div>}
      {aviso && <div className="p-4 pb-0"><Aviso tipo="exito" onCerrar={() => setAviso("")}>{aviso}</Aviso></div>}
      {!pedidos ? <Cargando /> : (
        <Tabla columnas={["Pedido", "Cliente", "Productos", "Total", "Estado", "Fecha", "Atendió", ""]}
          vacio={pedidos.length === 0 && <Vacio titulo="No hay pedidos" />}>
          {pedidos.map((p) => (
            <tr key={p.id}>
              <Td className="font-bold text-marca-900">#{p.numero}</Td>
              <Td>{nombreCliente(p)}</Td>
              <Td className="text-slate-500">{p.pedido_detalle.length} productos</Td>
              <Td className="tabular font-medium">{lempiras(p.total)}</Td>
              <Td><Etiqueta tono={ESTADO_PEDIDO[p.estado][1]}>{ESTADO_PEDIDO[p.estado][0]}</Etiqueta></Td>
              <Td className="whitespace-nowrap text-slate-500">{fechaHora(p.creado_en)}</Td>
              <Td className="text-slate-500">{p.personal?.nombre ?? "—"}</Td>
              <Td><Boton tamano="sm" variante="fantasma" onClick={() => setDetalle(p)}>Ver</Boton></Td>
            </tr>
          ))}
        </Tabla>
      )}

      <Modal abierto={!!detalle} titulo={`Pedido #${detalle?.numero ?? ""}`} descripcion={detalle ? `${nombreCliente(detalle)} · ${fechaHora(detalle.creado_en)}` : ""}
        onCerrar={() => setDetalle(null)} ancho="max-w-xl"
        pie={detalle?.estado === "pendiente" && <Boton variante="peligro" icono={<XCircle className="size-4" />} onClick={() => setCancelando(detalle)}>Cancelar pedido</Boton>}>
        {detalle && <DetallePedido pedido={detalle} />}
      </Modal>
      <Confirmar abierto={!!cancelando} titulo={`¿Cancelar el pedido #${cancelando?.numero ?? ""}?`} peligro boton="Sí, cancelar"
        texto="El pedido sale de la lista de caja. Esta acción no se puede deshacer." onCerrar={() => setCancelando(null)}
        onConfirmar={async () => { await enviar(`/pedidos/${cancelando!.id}/cancelar`, {}, "PATCH"); setDetalle(null); cargar(); }} />
    </Tarjeta>
  );
}

/** Buscador de clientes (por nombre, teléfono o RTN) en lugar de una lista larga. */
function BuscarCliente({ clientes, valor, onCambio }: { clientes: Cliente[]; valor: string; onCambio: (id: string) => void }) {
  const [q, setQ] = useState("");
  const [abierto, setAbierto] = useState(false);
  const elegido = clientes.find((c) => String(c.id) === valor);
  const t = q.trim().toLowerCase();
  const lista = t ? clientes.filter((c) => `${c.nombre} ${c.telefono ?? ""} ${c.rtn ?? ""}`.toLowerCase().includes(t)).slice(0, 8) : [];
  if (elegido) {
    return (
      <div className="flex min-w-0 flex-1 animate-emerger items-center justify-between gap-2 rounded-xl bg-marca-50 px-3 py-2 text-sm text-marca-950 ring-1 ring-marca-200">
        <span className="truncate"><b>{elegido.nombre}</b>{elegido.rtn ? ` · RTN ${elegido.rtn}` : ""}</span>
        <button onClick={() => onCambio("")} className="shrink-0 text-xs font-semibold text-acento-600 hover:underline">Cambiar</button>
      </div>
    );
  }
  return (
    <div className="relative min-w-0 flex-1">
      <Entrada value={q} onChange={(e) => { setQ(e.target.value); setAbierto(true); }} onFocus={() => setAbierto(true)}
        onBlur={() => setTimeout(() => setAbierto(false), 150)} placeholder="Buscar cliente (o dejar consumidor final)"
        role="combobox" aria-expanded={abierto && lista.length > 0} aria-label="Buscar cliente" />
      {abierto && lista.length > 0 && (
        <ul role="listbox" className="absolute inset-x-0 top-full z-10 mt-1.5 max-h-64 animate-emerger overflow-y-auto rounded-xl border border-slate-200 bg-white shadow-elevada">
          {lista.map((c) => (
            <li key={c.id} role="option" aria-selected={false}>
              <button type="button" onMouseDown={(e) => e.preventDefault()} onClick={() => { onCambio(String(c.id)); setQ(""); setAbierto(false); }}
                className="block w-full px-3 py-2 text-left text-sm transition hover:bg-marca-50">
                <span className="font-medium">{c.nombre}</span>
                <span className="block text-xs text-slate-500">{[c.telefono, c.rtn && `RTN ${c.rtn}`].filter(Boolean).join(" · ")}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
