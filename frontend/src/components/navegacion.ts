import {
  LayoutDashboard, ShoppingCart, Users, Wallet, Lock, Package, Truck, Boxes, UserCog, FileText, BarChart3, Settings,
  type LucideIcon,
} from "lucide-react";
import type { Rol } from "@/lib/sesion";

export interface ItemMenu { ruta: string; etiqueta: string; icono: LucideIcon; roles: Rol[] }
export interface Seccion { titulo?: string; items: ItemMenu[] }

const A: Rol = "administradora", C: Rol = "cajera", AC: Rol = "atencion_cliente";

/** Menú lateral. La administradora ve todo, incluidas las vistas de Atención al cliente y Caja. */
export const MENU: Seccion[] = [
  { items: [{ ruta: "/inicio", etiqueta: "Inicio", icono: LayoutDashboard, roles: [A, C, AC] }] },
  {
    titulo: "Atención al cliente",
    items: [
      { ruta: "/pedidos", etiqueta: "Pedidos", icono: ShoppingCart, roles: [A, AC] },
      { ruta: "/clientes", etiqueta: "Clientes", icono: Users, roles: [A, AC, C] },
    ],
  },
  {
    titulo: "Caja",
    items: [
      { ruta: "/caja", etiqueta: "Cobrar", icono: Wallet, roles: [A, C] },
      { ruta: "/caja/cierre", etiqueta: "Cierre de caja", icono: Lock, roles: [A, C] },
    ],
  },
  {
    titulo: "Administración",
    items: [
      { ruta: "/productos", etiqueta: "Productos y precios", icono: Package, roles: [A] },
      { ruta: "/compras", etiqueta: "Compras y proveedores", icono: Truck, roles: [A] },
      { ruta: "/inventario", etiqueta: "Inventario", icono: Boxes, roles: [A] },
      { ruta: "/personal", etiqueta: "Personal y accesos", icono: UserCog, roles: [A] },
      { ruta: "/documentos", etiqueta: "Documentos", icono: FileText, roles: [A] },
      { ruta: "/reportes", etiqueta: "Reportes", icono: BarChart3, roles: [A] },
      { ruta: "/configuracion", etiqueta: "Facturación (CAI)", icono: Settings, roles: [A] },
    ],
  },
];

export function itemDeRuta(ruta: string): ItemMenu | undefined {
  const todos = MENU.flatMap((s) => s.items);
  return todos.filter((i) => ruta === i.ruta || ruta.startsWith(i.ruta + "/")).sort((a, b) => b.ruta.length - a.ruta.length)[0];
}
