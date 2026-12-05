"use client";

import { useCallback, useEffect, useState } from "react";
import { Plus, Receipt } from "lucide-react";
import { api } from "@/lib/api";
import { fecha, fechaHora, hoy } from "@/lib/formato";
import { AvisoFacturacion, type EstadoFacturacion } from "@/components/avisos";
import { Aviso, Boton, Campo, Cargando, Encabezado, Entrada, Etiqueta, Modal, Tabla, Tarjeta, Td, Vacio } from "@/components/ui";

interface Datos {
  nombre_comercial: string; eslogan: string | null; razon_social: string; rtn: string | null; telefonos: string | null;
  direccion: string | null; correo: string | null; mensaje_pie: string | null;
}
interface Rango {
  id: number; cai: string; establecimiento: string; punto_emision: string; tipo_documento: string;
  numero_inicial: number; numero_final: number; fecha_limite: string; siguiente: number; activo: boolean; creado_en: string;
}

const numero = (r: Rango, n: number) => `${r.establecimiento}-${r.punto_emision}-${r.tipo_documento}-${String(n).padStart(8, "0")}`;

export default function Configuracion() {
  const [datos, setDatos] = useState<Datos | null>(null);
  const [rangos, setRangos] = useState<Rango[] | null>(null);
  const [estado, setEstado] = useState<EstadoFacturacion | null>(null);
  const [error, setError] = useState("");
  const [exito, setExito] = useState("");
  const [guardando, setGuardando] = useState(false);
  const [nuevo, setNuevo] = useState(false);

  const cargar = useCallback(async () => {
    try {
      const [d, r, e] = await Promise.all([api<Datos>("/configuracion"), api<Rango[]>("/configuracion/rangos"), api<EstadoFacturacion>("/configuracion/facturacion")]);
      setDatos(d); setRangos(r); setEstado(e);
    } catch (e) { setError((e as Error).message); }
  }, []);
  useEffect(() => { cargar(); }, [cargar]);

  async function guardar(ev: React.FormEvent) {
    ev.preventDefault();
    if (!datos) return;
    setGuardando(true); setError(""); setExito("");
    try {
      await api("/configuracion", { method: "PATCH", body: JSON.stringify(datos) });
      setExito("Datos de la factura guardados.");
      await cargar();
    } catch (e) { setError((e as Error).message); } finally { setGuardando(false); }
  }

  const campo = (k: keyof Datos) => ({
    value: datos?.[k] ?? "",
    onChange: (e: React.ChangeEvent<HTMLInputElement>) => setDatos((d) => d && { ...d, [k]: e.target.value }),
  });

  if (!datos || !rangos || !estado) return <>{error ? <Aviso>{error}</Aviso> : <Cargando />}</>;
  const activo = rangos.find((r) => r.activo);

  return (
    <>
      <Encabezado titulo="Configuración de facturación" descripcion="Datos que salen en la factura y el rango autorizado por el SAR (CAI). Solo la administradora puede cambiarlos." />
      <div className="space-y-4">
        <AvisoFacturacion f={estado} admin />
        <Aviso tipo="exito" onCerrar={() => setExito("")}>{exito}</Aviso>
        <Aviso onCerrar={() => setError("")}>{error}</Aviso>

        <Tarjeta titulo="Datos de la bodega en la factura">
          <form onSubmit={guardar} className="grid gap-4 sm:grid-cols-2">
            <Campo etiqueta="Nombre comercial (logo)"><Entrada required maxLength={60} {...campo("nombre_comercial")} /></Campo>
            <Campo etiqueta="Texto debajo del nombre"><Entrada maxLength={60} {...campo("eslogan")} /></Campo>
            <Campo etiqueta="Razón social (como aparece en el RTN)"><Entrada required maxLength={120} {...campo("razon_social")} /></Campo>
            <Campo etiqueta="RTN de la bodega" ayuda="14 números, sin guiones"><Entrada inputMode="numeric" maxLength={16} {...campo("rtn")} /></Campo>
            <Campo etiqueta="Teléfonos" ayuda="Ejemplo: 2222-3333 / 9999-8888"><Entrada maxLength={80} {...campo("telefonos")} /></Campo>
            <Campo etiqueta="Correo"><Entrada type="email" maxLength={120} {...campo("correo")} /></Campo>
            <Campo etiqueta="Dirección" className="sm:col-span-2"><Entrada maxLength={200} {...campo("direccion")} /></Campo>
            <Campo etiqueta="Mensaje al pie de la factura" className="sm:col-span-2"><Entrada maxLength={120} {...campo("mensaje_pie")} /></Campo>
            <div className="sm:col-span-2 flex justify-end"><Boton type="submit" cargando={guardando}>Guardar datos</Boton></div>
          </form>
        </Tarjeta>

        <Tarjeta titulo="Rango de facturación autorizado (CAI)" sinPadding
          accion={<Boton tamano="sm" icono={<Plus className="size-4" />} onClick={() => setNuevo(true)}>Registrar nuevo rango</Boton>}>
          {activo && (
            <div className="grid gap-3 border-b border-slate-100 p-4 text-sm sm:grid-cols-3">
              <div><div className="text-slate-600">Próxima factura</div><div className="font-mono text-base font-semibold">{estado.siguiente ?? "—"}</div></div>
              <div><div className="text-slate-600">Facturas disponibles</div><div className="text-base font-semibold tabular">{estado.restantes}</div></div>
              <div><div className="text-slate-600">Fecha límite de emisión</div><div className="text-base font-semibold">{fecha(activo.fecha_limite)} ({estado.dias_restantes} días)</div></div>
            </div>
          )}
          <Tabla columnas={["CAI", "Rango autorizado", "Fecha límite", "Estado", "Registrado"]}
            vacio={rangos.length === 0 && <Vacio icono={<Receipt />} titulo="Aún no hay rango registrado" texto="Registra el CAI y el rango que te dio el SAR para poder facturar." />}>
            {rangos.map((r) => (
              <tr key={r.id}>
                <Td className="font-mono text-xs">{r.cai}</Td>
                <Td className="font-mono text-xs">{numero(r, r.numero_inicial)}<br />{numero(r, r.numero_final)}</Td>
                <Td>{fecha(r.fecha_limite)}</Td>
                <Td>{r.activo ? <Etiqueta tono="verde">En uso</Etiqueta> : <Etiqueta>Anterior</Etiqueta>}</Td>
                <Td className="text-slate-600">{fechaHora(r.creado_en)}</Td>
              </tr>
            ))}
          </Tabla>
        </Tarjeta>
      </div>
      <NuevoRango abierto={nuevo} onCerrar={() => setNuevo(false)} onGuardado={() => { setNuevo(false); setExito("Rango registrado. Las próximas facturas usarán este CAI."); cargar(); }} />
    </>
  );
}

function NuevoRango({ abierto, onCerrar, onGuardado }: { abierto: boolean; onCerrar: () => void; onGuardado: () => void }) {
  const [f, setF] = useState({ cai: "", establecimiento: "000", punto_emision: "001", tipo_documento: "01", numero_inicial: "", numero_final: "", fecha_limite: "" });
  const [error, setError] = useState("");
  const [guardando, setGuardando] = useState(false);
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement>) => setF({ ...f, [k]: e.target.value });

  async function guardar(ev: React.FormEvent) {
    ev.preventDefault();
    setGuardando(true); setError("");
    try {
      await api("/configuracion/rangos", { method: "POST", body: JSON.stringify({ ...f, numero_inicial: Number(f.numero_inicial), numero_final: Number(f.numero_final) }) });
      onGuardado();
    } catch (e) { setError((e as Error).message); } finally { setGuardando(false); }
  }

  return (
    <Modal abierto={abierto} titulo="Registrar rango del SAR" onCerrar={onCerrar} ancho="max-w-xl"
      descripcion="Copia los datos exactamente como vienen en la resolución del SAR. El rango anterior queda guardado y deja de usarse."
      pie={<><Boton variante="secundario" onClick={onCerrar}>Cancelar</Boton><Boton type="submit" form="form-rango" cargando={guardando}>Registrar rango</Boton></>}>
      <form id="form-rango" onSubmit={guardar} className="grid gap-4 sm:grid-cols-3">
        {error && <div className="sm:col-span-3"><Aviso>{error}</Aviso></div>}
        <Campo etiqueta="CAI" ayuda="Formato XXXXXX-XXXXXX-XXXXXX-XXXXXX-XXXXXX-XX" className="sm:col-span-3">
          <Entrada required value={f.cai} onChange={(e) => setF({ ...f, cai: e.target.value.toUpperCase() })} className="font-mono" maxLength={37} />
        </Campo>
        <Campo etiqueta="Establecimiento"><Entrada required inputMode="numeric" maxLength={3} value={f.establecimiento} onChange={set("establecimiento")} /></Campo>
        <Campo etiqueta="Punto de emisión"><Entrada required inputMode="numeric" maxLength={3} value={f.punto_emision} onChange={set("punto_emision")} /></Campo>
        <Campo etiqueta="Tipo de documento" ayuda="01 = factura"><Entrada required inputMode="numeric" maxLength={2} value={f.tipo_documento} onChange={set("tipo_documento")} /></Campo>
        <Campo etiqueta="Número inicial" ayuda="Ej. 4001"><Entrada required type="number" min={1} value={f.numero_inicial} onChange={set("numero_inicial")} /></Campo>
        <Campo etiqueta="Número final" ayuda="Ej. 10000"><Entrada required type="number" min={1} value={f.numero_final} onChange={set("numero_final")} /></Campo>
        <Campo etiqueta="Fecha límite de emisión"><Entrada required type="date" min={hoy()} value={f.fecha_limite} onChange={set("fecha_limite")} /></Campo>
      </form>
    </Modal>
  );
}
