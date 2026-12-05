export interface Producto {
  id: number;
  codigo: string | null;
  nombre: string;
  categoria_id: number | null;
  unidad: string;
  precio_individual: number;
  precio_mayor: number;
  cantidad_minima_mayor: number;
  stock_minimo: number;
  activo: boolean;
  existencias: { cantidad: number } | null;
  categorias: { nombre: string } | null;
  tipo_impuesto: TipoImpuesto;
  costo_promedio?: number;
  precio_oferta: number | null;
  oferta_hasta: string | null;
  equivalente_id: number | null;
  equivalente?: { id: number; nombre: string } | null;
  proxima_llegada: string | null;
}

export type TipoImpuesto = "exento" | "gravado_15" | "gravado_18";
export const NOMBRE_IMPUESTO: Record<TipoImpuesto, string> = { exento: "Exento", gravado_15: "ISV 15 %", gravado_18: "ISV 18 %" };

export interface Categoria { id: number; nombre: string }

export interface Cliente { id: number; nombre: string; telefono: string | null; rtn: string | null; pedidos?: { count: number }[] }

export interface LineaPedido {
  id: number; producto_id: number; cantidad: number; tipo_precio: "individual" | "mayor" | "oferta";
  precio_unitario: number; precio_lista: number; descuento: number; base: number; isv: number; tipo_impuesto: TipoImpuesto;
  cantidad_devuelta: number; subtotal: number; productos: { codigo?: string | null; nombre: string; unidad: string } | null;
}

export interface Pedido {
  id: number; numero: number; cliente_id: number | null; cliente_nombre: string | null;
  estado: "pendiente" | "cobrado" | "cancelado" | "anulado"; total: number; creado_en: string;
  clientes: { nombre: string; telefono: string | null; rtn: string | null } | null;
  personal: { nombre: string } | null;
  pedido_detalle: LineaPedido[];
  cobros: CobroCorto | CobroCorto[] | null;
}
interface CobroCorto { id: number; factura: string; forma_pago: string; cobrado_en: string; estado: string }

export interface Emisor {
  nombre_comercial: string; eslogan: string | null; razon_social: string; rtn: string; telefonos: string | null;
  direccion: string | null; correo: string | null; mensaje_pie: string | null;
  rango_inicial: string; rango_final: string; fecha_limite: string;
}

export interface Cobro {
  id: number; numero_factura: number; factura: string; cai: string; total: number; monto_recibido: number; forma_pago: string;
  referencia: string | null; cambio: number; cobrado_en: string; personal: { nombre: string } | null;
  cliente_rtn: string | null; cliente_nombre: string | null;
  orden_compra_exenta: string | null; registro_exonerado: string | null; registro_sag: string | null;
  descuentos: number; subtotal: number; exento: number; exonerado: number; gravado_15: number; gravado_18: number;
  isv_15: number; isv_18: number; emisor: Emisor;
  estado: "vigente" | "anulada"; motivo_anulacion: string | null; anulado_en: string | null; anulador: { nombre: string } | null;
  devoluciones: { id: number; total: number; motivo: string; creado_en: string; reingresa: boolean }[];
  pedidos: {
    numero: number; cliente_nombre: string | null; creado_en: string;
    clientes: { nombre: string; rtn: string | null; telefono: string | null } | null;
    personal: { nombre: string } | null; pedido_detalle: LineaPedido[];
  };
}

export const existencia = (p: Pick<Producto, "existencias">) => p.existencias?.cantidad ?? 0;

export const nombreCliente = (p: { clientes?: { nombre: string } | null; cliente_nombre?: string | null }) =>
  p.clientes?.nombre ?? p.cliente_nombre ?? "Consumidor final";

/** ¿La oferta del producto está vigente hoy? */
export function ofertaVigente(p: Pick<Producto, "precio_oferta" | "oferta_hasta">, hoy: string) {
  return p.precio_oferta !== null && p.precio_oferta !== undefined && (!p.oferta_hasta || p.oferta_hasta >= hoy);
}

/** Precio que se cobrará según la cantidad (misma regla que la base de datos: oferta, por mayor o individual). */
export function precioSegunCantidad(p: Producto, cantidad: number, hoy: string) {
  const mayor = cantidad >= p.cantidad_minima_mayor;
  let precio = Number(mayor ? p.precio_mayor : p.precio_individual);
  let oferta = false;
  if (ofertaVigente(p, hoy) && Number(p.precio_oferta) < precio) { precio = Number(p.precio_oferta); oferta = true; }
  return { mayor: mayor && !oferta, oferta, precio };
}
