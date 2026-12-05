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
}

export interface Categoria { id: number; nombre: string }

export interface Cliente { id: number; nombre: string; telefono: string | null; rtn: string | null; pedidos?: { count: number }[] }

export interface LineaPedido {
  id: number; producto_id: number; cantidad: number; tipo_precio: "individual" | "mayor";
  precio_unitario: number; subtotal: number; productos: { nombre: string; unidad: string } | null;
}

export interface Pedido {
  id: number; numero: number; cliente_id: number | null; cliente_nombre: string | null;
  estado: "pendiente" | "cobrado" | "cancelado"; total: number; creado_en: string;
  clientes: { nombre: string; telefono: string | null; rtn: string | null } | null;
  personal: { nombre: string } | null;
  pedido_detalle: LineaPedido[];
  cobros: { numero_factura: number; forma_pago: string; cobrado_en: string } | { numero_factura: number; forma_pago: string; cobrado_en: string }[] | null;
}

export interface Cobro {
  id: number; numero_factura: number; total: number; monto_recibido: number; forma_pago: string;
  referencia: string | null; cambio: number; cobrado_en: string; personal: { nombre: string } | null;
  pedidos: {
    numero: number; cliente_nombre: string | null; creado_en: string;
    clientes: { nombre: string; rtn: string | null; telefono: string | null } | null;
    personal: { nombre: string } | null; pedido_detalle: LineaPedido[];
  };
}

export const existencia = (p: Pick<Producto, "existencias">) => p.existencias?.cantidad ?? 0;

export const nombreCliente = (p: { clientes?: { nombre: string } | null; cliente_nombre?: string | null }) =>
  p.clientes?.nombre ?? p.cliente_nombre ?? "Consumidor final";

/** Precio que se cobrará según la cantidad (misma regla que la base de datos). */
export function precioSegunCantidad(p: Producto, cantidad: number) {
  const mayor = cantidad >= p.cantidad_minima_mayor;
  return { mayor, precio: Number(mayor ? p.precio_mayor : p.precio_individual) };
}
