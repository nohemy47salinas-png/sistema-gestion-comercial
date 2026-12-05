"use client";

import { fechaHora, lempiras, NOMBRE_PAGO } from "@/lib/formato";
import { montoEnLetras } from "@/lib/letras";
import type { Cobro } from "@/lib/tipos";

const L = (n: number | string | null | undefined) => lempiras(n).replace(" ", "");

/**
 * 5.4 Factura de venta según el Régimen de Facturación del SAR,
 * con el mismo orden que el ticket de 80 mm de la bodega.
 * Los datos fiscales (RTN, CAI, rango) son los que estaban vigentes al momento de la venta.
 */
export function Factura({ cobro, copia = false }: { cobro: Cobro; copia?: boolean }) {
  const e = cobro.emisor;
  const p = cobro.pedidos;
  const fila = (etiqueta: string, valor: number | string) => (
    <div className="flex justify-between gap-2"><span className="flex-1 text-right">{etiqueta}</span><span className="w-24 text-right">{L(valor)}</span></div>
  );
  return (
    <div className={`factura mx-auto w-full max-w-[80mm]${copia ? " copia" : ""} bg-white px-1 py-2 font-mono text-[11.5px] leading-snug text-black`}>
      {cobro.estado === "anulada" && (
        <p className="mb-2 border-2 border-black py-1 text-center text-sm font-bold">FACTURA ANULADA</p>
      )}
      <div className="text-center">
        <p className="font-sans text-[26px] font-black leading-none tracking-tight">{e.nombre_comercial}</p>
        {e.eslogan && <p className="font-sans text-[11px] font-bold tracking-wide">{e.eslogan}</p>}
        <p className="mt-2 font-bold">RTN: {e.rtn}</p>
        <p>{e.razon_social}</p>
        {e.telefonos && <p>{e.telefonos}</p>}
        {e.direccion && <p>{e.direccion}</p>}
      </div>
      <Linea />
      <div className="text-center">
        <p className="font-bold">FACTURA</p>
        <p className="font-bold">{cobro.factura}</p>
        <p className="break-all">CAI: {cobro.cai}</p>
        <p className="mt-1 font-bold">Rango Autorizado</p>
        <p>INICIAL: {e.rango_inicial}</p>
        <p>FINAL: {e.rango_final}</p>
        <p>LÍMITE DE EMISIÓN: {e.fecha_limite.split("-").reverse().join("-")}</p>
        {e.correo && <p className="break-all">CORREO: {e.correo}</p>}
        <p>ORDEN COMPRA EXENTA: {cobro.orden_compra_exenta ?? ""}</p>
        <p>REGISTRO EXONERADO: {cobro.registro_exonerado ?? ""}</p>
        <p>REGISTRO SAG: {cobro.registro_sag ?? ""}</p>
      </div>
      <Linea />
      <div className="grid grid-cols-[4.5rem_1fr] gap-x-1">
        <span className="text-right">Fecha:</span><span>{fechaHora(cobro.cobrado_en, true)}</span>
        <span className="text-right">RTN:</span><span>{cobro.cliente_rtn ?? ""}</span>
        <span className="text-right">Cliente:</span><span>{cobro.cliente_nombre ?? "CONSUMIDOR FINAL"}</span>
        <span className="text-right">Pedido:</span><span>#{p.numero}</span>
      </div>
      <p className="mt-1 text-center font-bold">Productos</p>
      <div className="space-y-1.5">
        {p.pedido_detalle.map((l) => (
          <div key={l.id}>
            <p className="font-bold uppercase">{l.productos?.codigo ? `${l.productos.codigo}-` : ""}{l.productos?.nombre}</p>
            <p>
              Cant: {Number(l.cantidad).toFixed(2)} x Precio: {L(l.precio_lista || l.precio_unitario)} Desc y Rebajas
              Otorgados: {L(l.descuento)} Impuesto: {L(l.isv)} Total: {L(l.subtotal)}
              {l.tipo_impuesto === "exento" ? " (E)" : l.tipo_impuesto === "gravado_18" ? " (G18)" : " (G15)"}
            </p>
          </div>
        ))}
      </div>
      <Linea />
      <div className="space-y-0.5">
        {fila("Desc y Reb Otorgados", cobro.descuentos)}
        {fila("Sub Total", cobro.subtotal)}
        {fila("Exento", cobro.exento)}
        {fila("Exonerado", cobro.exonerado)}
        {fila("Gravado 15%", cobro.gravado_15)}
        {fila("Gravado 18%", cobro.gravado_18)}
        {fila("ISV 15%", cobro.isv_15)}
        {fila("ISV 18%", cobro.isv_18)}
        <div className="flex justify-between gap-2 pt-1 text-[13px] font-bold"><span className="flex-1 text-right">Total a Pagar:</span><span className="w-24 text-right">{L(cobro.total)}</span></div>
      </div>
      <p className="mt-1 text-center italic">{montoEnLetras(cobro.total)}</p>
      <Linea />
      <div className="space-y-0.5">
        {fila(`${NOMBRE_PAGO[cobro.forma_pago]}${cobro.referencia ? ` (${cobro.referencia})` : ""}`, cobro.monto_recibido)}
        {fila("Cambio", cobro.cambio)}
      </div>
      <p className="mt-1 text-center">Atendió: {cobro.personal?.nombre ?? "Caja"}</p>
      {e.mensaje_pie && <p className="text-center">{e.mensaje_pie}</p>}
      <p className="mt-1 text-center text-[10px]">La factura es beneficio de todos. ¡Exíjala!</p>
      <p className="mt-1 text-center font-bold">{copia ? "COPIA: OBLIGADO TRIBUTARIO EMISOR" : "ORIGINAL: CLIENTE"}</p>
      <p className="text-center text-[10px]">Original: Cliente / Copia: Obligado Tributario Emisor</p>
      {cobro.estado === "anulada" && (
        <p className="mt-2 text-center text-[10px]">Anulada el {fechaHora(cobro.anulado_en, true)}: {cobro.motivo_anulacion}</p>
      )}
    </div>
  );
}

function Linea() {
  return <div className="my-1.5 border-t border-dashed border-black" />;
}

/** Original y copia, una detrás de la otra, para imprimir de una vez. */
export function FacturaParaImprimir({ cobro }: { cobro: Cobro }) {
  return (
    <div className="imprimible ticket">
      <Factura cobro={cobro} />
      <div className="hidden print:block"><Factura cobro={cobro} copia /></div>
    </div>
  );
}
