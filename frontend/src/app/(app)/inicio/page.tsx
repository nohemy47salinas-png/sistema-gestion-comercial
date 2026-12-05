"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { AlertTriangle, ArrowRight, Banknote, ClipboardList, FileWarning, Lock, Package, ShoppingCart, TrendingUp, Wallet } from "lucide-react";
import { api } from "@/lib/api";
import { usePerfil } from "@/lib/sesion";
import { fecha, hora, lempiras, numero, NOMBRE_ROL } from "@/lib/formato";
import { Aviso, Boton, Cargando, Encabezado, Etiqueta, Indicador, Tarjeta, Vacio } from "@/components/ui";
import { AvisoFacturacion, type EstadoFacturacion } from "@/components/avisos";
import { BarrasHorizontales, GraficoBarras } from "@/components/grafico";

interface DatosInicio {
  dia: string;
  pedidos_pendientes: { id: number; numero: number; total: number; cliente_nombre: string | null; creado_en: string; clientes: { nombre: string } | null }[];
  pedidos_hoy: number;
  ventas_hoy: number;
  num_ventas_hoy: number;
  existencias_bajas: { id: number; nombre: string; cantidad: number; stock_minimo: number }[];
  num_existencias_bajas: number;
  num_productos: number;
  ventas_7_dias?: { dia: string; ventas: number }[];
  top_productos?: { nombre: string; cantidad: number; total: number }[];
  mes?: { ventas: number; ventas_sin_isv: number; costo_vendido: number; ganancia_bruta: number; planilla: number; gastos: number; ganancia: number };
  cierres_pendientes?: number;
  cierres_con_faltante?: number;
  facturacion: EstadoFacturacion;
  documentos_por_vencer?: { id: number; titulo: string; fecha_vencimiento: string }[];
}

function saludo() {
  const h = Number(new Date().toLocaleString("en-US", { hour: "numeric", hour12: false, timeZone: "America/Tegucigalpa" }));
  return h < 12 ? "Buenos días" : h < 18 ? "Buenas tardes" : "Buenas noches";
}

export default function Inicio() {
  const perfil = usePerfil();
  const [d, setD] = useState<DatosInicio | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    api<DatosInicio>("/inicio").then(setD).catch((e) => setError(e.message));
  }, []);

  if (error) return <Aviso>{error}</Aviso>;
  if (!d) return <Cargando />;
  const admin = perfil.rol === "administradora";
  const nombreCorto = perfil.nombre.split(" ")[0];

  return (
    <>
      <Encabezado
        titulo={`${saludo()}, ${nombreCorto}`}
        descripcion={`${NOMBRE_ROL[perfil.rol]} · ${fecha(d.dia)}`}
        acciones={
          <>
            {(admin || perfil.rol === "atencion_cliente") && <Link href="/pedidos"><Boton icono={<ShoppingCart className="size-4" />}>Nuevo pedido</Boton></Link>}
            {(admin || perfil.rol === "cajera") && <Link href="/caja"><Boton variante={admin ? "secundario" : "primario"} icono={<Wallet className="size-4" />}>Ir a cobrar</Boton></Link>}
          </>
        }
      />

      {perfil.rol !== "atencion_cliente" && <AvisoFacturacion f={d.facturacion} admin={admin} />}
      {admin && !!d.cierres_con_faltante && (
        <Aviso>Hay {d.cierres_con_faltante} {d.cierres_con_faltante === 1 ? "cierre de caja" : "cierres de caja"} con faltante pendiente de revisar. <Link href="/caja/cierre" className="font-semibold underline">Revisar</Link></Aviso>
      )}
      <div className={`grid grid-cols-2 gap-3 sm:gap-4 md:grid-cols-3 ${admin ? "xl:grid-cols-5" : "xl:grid-cols-3"}`}>
        {perfil.rol !== "atencion_cliente" && (
          <Indicador etiqueta="Ventas de hoy" valor={lempiras(d.ventas_hoy)} detalle={`${d.num_ventas_hoy} cobros`} icono={<Banknote />} />
        )}
        <Indicador etiqueta="Pedidos por cobrar" valor={d.pedidos_pendientes.length} detalle={`${d.pedidos_hoy} pedidos hoy`} icono={<ClipboardList />} tono="amber" />
        <Indicador etiqueta="Existencias bajas" valor={d.num_existencias_bajas} detalle={`de ${numero(d.num_productos)} productos activos`} icono={<AlertTriangle />} tono="rose" />
        {admin && d.mes && (
          <Indicador etiqueta="Ganancia del mes" valor={lempiras(d.mes.ganancia)}
            detalle={`Ventas sin ISV ${lempiras(d.mes.ventas_sin_isv)} − costo ${lempiras(d.mes.costo_vendido)} − planilla y gastos ${lempiras(Number(d.mes.planilla) + Number(d.mes.gastos))}`}
            icono={<TrendingUp />} tono={d.mes.ganancia >= 0 ? "sky" : "rose"} />
        )}
        {admin && (
          <Indicador etiqueta="Cierres por revisar" valor={d.cierres_pendientes ?? 0} detalle="Cierres de caja pendientes" icono={<Lock />} tono="violet" />
        )}
      </div>

      <div className="mt-6 grid gap-6 xl:grid-cols-3">
        {admin && d.ventas_7_dias && (
          <Tarjeta titulo="Ventas de los últimos 7 días" className="xl:col-span-2"
            accion={<Link href="/reportes" className="text-sm font-medium text-emerald-700 hover:underline">Ver reportes</Link>}>
            <GraficoBarras datos={d.ventas_7_dias.map((v) => ({
              etiqueta: new Date(`${v.dia}T12:00:00`).toLocaleDateString("es-HN", { weekday: "short", day: "numeric" }),
              detalle: fecha(v.dia), valor: Number(v.ventas),
            }))} />
          </Tarjeta>
        )}

        <Tarjeta titulo="Pedidos pendientes de cobro" sinPadding className={admin ? "" : "xl:col-span-2"}
          accion={<Etiqueta tono="ambar">{d.pedidos_pendientes.length}</Etiqueta>}>
          {d.pedidos_pendientes.length === 0 ? (
            <Vacio titulo="No hay pedidos pendientes" texto="Cuando atención al cliente registre un pedido aparecerá aquí." />
          ) : (
            <ul className="divide-y divide-slate-100">
              {d.pedidos_pendientes.map((p) => (
                <li key={p.id} className="flex items-center justify-between gap-3 px-5 py-3">
                  <div>
                    <p className="text-sm font-medium">Pedido #{p.numero}</p>
                    <p className="text-xs text-slate-500">{p.clientes?.nombre ?? p.cliente_nombre ?? "Consumidor final"} · {hora(p.creado_en)}</p>
                  </div>
                  <span className="tabular text-sm font-semibold">{lempiras(p.total)}</span>
                </li>
              ))}
            </ul>
          )}
          {(admin || perfil.rol === "cajera") && d.pedidos_pendientes.length > 0 && (
            <div className="border-t border-slate-100 px-5 py-3">
              <Link href="/caja" className="inline-flex items-center gap-1 text-sm font-medium text-emerald-700 hover:underline">Cobrar pedidos <ArrowRight className="size-4" /></Link>
            </div>
          )}
        </Tarjeta>

        <Tarjeta titulo="Productos con existencias bajas" sinPadding>
          {d.existencias_bajas.length === 0 ? (
            <Vacio icono={<Package />} titulo="Todo en orden" texto="Ningún producto está por debajo de su mínimo." />
          ) : (
            <ul className="divide-y divide-slate-100">
              {d.existencias_bajas.map((p) => (
                <li key={p.id} className="flex items-center justify-between gap-3 px-5 py-3">
                  <span className="text-sm">{p.nombre}</span>
                  <Etiqueta tono={p.cantidad <= 0 ? "rojo" : "ambar"}>{p.cantidad <= 0 ? "Agotado" : `${p.cantidad} (mín. ${p.stock_minimo})`}</Etiqueta>
                </li>
              ))}
            </ul>
          )}
        </Tarjeta>

        {admin && d.top_productos && (
          <Tarjeta titulo="Más vendidos (7 días)">
            {d.top_productos.length === 0 ? <Vacio titulo="Aún no hay ventas" /> :
              <BarrasHorizontales datos={d.top_productos.slice(0, 6).map((t) => ({ etiqueta: t.nombre, valor: Number(t.total), extra: `${t.cantidad} u.` }))} />}
          </Tarjeta>
        )}

        {admin && d.documentos_por_vencer && d.documentos_por_vencer.length > 0 && (
          <Tarjeta titulo="Documentos por vencer (30 días)" sinPadding>
            <ul className="divide-y divide-slate-100">
              {d.documentos_por_vencer.map((doc) => (
                <li key={doc.id} className="flex items-center justify-between gap-3 px-5 py-3">
                  <span className="flex items-center gap-2 text-sm"><FileWarning className="size-4 text-amber-500" />{doc.titulo}</span>
                  <span className="text-xs text-slate-500">{fecha(doc.fecha_vencimiento)}</span>
                </li>
              ))}
            </ul>
          </Tarjeta>
        )}
      </div>
    </>
  );
}
