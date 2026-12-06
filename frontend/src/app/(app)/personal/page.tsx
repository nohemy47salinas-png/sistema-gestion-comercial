"use client";

import { useCallback, useEffect, useState } from "react";
import { Ban, Copy, KeyRound, UserCheck, UserX, Pencil, Plus, RefreshCw, ShieldCheck, UserPlus, Users, Wallet } from "lucide-react";
import { api, enviar } from "@/lib/api";
import { usePerfil } from "@/lib/sesion";
import { fecha, fechaHora, hoy, iniciales, lempiras, NOMBRE_ROL } from "@/lib/formato";
import {
  Aviso, Boton, Campo, Cargando, Confirmar, cx, Encabezado, Entrada, Etiqueta, Indicador, Modal, Pestanas, Selector, Tabla, Tarjeta, Td, Vacio,
} from "@/components/ui";

type Rol = "administradora" | "cajera" | "atencion_cliente";
interface Persona {
  id: string; nombre: string; identidad: string | null; telefono: string | null; rol: Rol; salario: number | null;
  activo: boolean; fecha_ingreso: string; correo: string | null; ultimo_acceso: string | null;
}
interface Pago { id: number; periodo: string; monto: number; fecha_pago: string; nota: string | null; anulado: boolean; motivo_anulacion: string | null; persona: { nombre: string; rol: Rol } | null }

const TONO_ROL: Record<Rol, "violeta" | "azul" | "verde"> = { administradora: "violeta", cajera: "azul", atencion_cliente: "verde" };
const DESC_ROL: Record<Rol, string> = {
  cajera: "Cobra pedidos, emite facturas y hace el cierre de su caja.",
  atencion_cliente: "Registra pedidos y clientes y los pasa a caja.",
  administradora: "Acceso completo a todo el sistema.",
};

/** Contraseña de 12 caracteres con letras y números (lo que exige el sistema). */
function generarClave() {
  const letras = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz", numeros = "23456789", todos = letras + numeros;
  for (;;) {
    const c = Array.from(crypto.getRandomValues(new Uint32Array(12)), (n) => todos[n % todos.length]).join("");
    if (/[A-Za-z]/.test(c) && /\d/.test(c)) return c;
  }
}

export default function Personal() {
  const yo = usePerfil();
  const [vista, setVista] = useState<"personal" | "planilla">("personal");
  const [personas, setPersonas] = useState<Persona[] | null>(null);
  const [pagos, setPagos] = useState<Pago[] | null>(null);
  const [error, setError] = useState("");
  const [exito, setExito] = useState("");
  const [nuevo, setNuevo] = useState(false);
  const [editar, setEditar] = useState<Persona | null>(null);
  const [clave, setClave] = useState<Persona | null>(null);
  const [credenciales, setCredenciales] = useState<{ nombre: string; correo: string; clave: string; rol: Rol } | null>(null);
  const [pagar, setPagar] = useState(false);

  const cargar = useCallback(async () => {
    try {
      const [p, g] = await Promise.all([api<Persona[]>("/personal"), api<Pago[]>("/personal/planilla/pagos")]);
      setPersonas(p); setPagos(g);
    } catch (e) { setError((e as Error).message); }
  }, []);
  useEffect(() => { cargar(); }, [cargar]);

  const [alternar, setAlternar] = useState<Persona | null>(null);
  const [anular, setAnular] = useState<Pago | null>(null);
  const alternarActivo = (p: Persona) => setAlternar(p);

  const activos = (personas ?? []).filter((p) => p.activo);
  const mes = hoy().slice(0, 7);

  return (
    <>
      <Encabezado titulo="Personal y accesos" descripcion="Crea los usuarios de caja y atención al cliente, entrega sus credenciales y registra la planilla."
        acciones={vista === "personal"
          ? <Boton icono={<UserPlus className="size-4" />} onClick={() => setNuevo(true)}>Nuevo usuario</Boton>
          : <Boton icono={<Plus className="size-4" />} onClick={() => setPagar(true)}>Registrar pago</Boton>} />
      {exito && <Aviso tipo="exito" onCerrar={() => setExito("")}>{exito}</Aviso>}
      {error && <Aviso onCerrar={() => setError("")}>{error}</Aviso>}

      <div className="mb-5 grid grid-cols-2 gap-3 sm:mb-6 sm:gap-4 lg:grid-cols-3">
        <Indicador etiqueta="Personal activo" valor={activos.length} icono={<Users />} />
        <Indicador etiqueta="Planilla mensual (salarios)" valor={lempiras(activos.reduce((s, p) => s + Number(p.salario ?? 0), 0))} icono={<Wallet />} tono="sky" />
        <Indicador etiqueta="Pagado este mes" valor={lempiras((pagos ?? []).filter((g) => g.fecha_pago.slice(0, 7) === mes).reduce((s, g) => s + Number(g.monto), 0))} icono={<Wallet />} tono="violet" />
      </div>

      <Pestanas valor={vista} onCambio={setVista} opciones={[{ valor: "personal", etiqueta: "Usuarios" }, { valor: "planilla", etiqueta: "Pagos de planilla" }]} />

      {vista === "personal" && (
        <Tarjeta sinPadding>
          {!personas ? <Cargando /> : (
            <Tabla columnas={["Persona", "Rol", "Teléfono", "Salario", "Último acceso", "Estado", ""]}
              vacio={personas.length === 0 && <Vacio titulo="Sin personal" />}>
              {personas.map((p) => (
                <tr key={p.id} className={cx("hover:bg-slate-50", !p.activo && "opacity-60")}>
                  <Td>
                    <div className="flex items-center gap-3">
                      <span className="grid size-9 shrink-0 place-items-center rounded-full bg-slate-100 text-xs font-semibold text-slate-600">{iniciales(p.nombre)}</span>
                      <div><p className="font-medium">{p.nombre} {p.id === yo.id && <span className="text-xs text-slate-400">(tú)</span>}</p><p className="text-xs text-slate-500">{p.correo ?? "—"}</p></div>
                    </div>
                  </Td>
                  <Td><Etiqueta tono={TONO_ROL[p.rol]}>{NOMBRE_ROL[p.rol]}</Etiqueta></Td>
                  <Td className="text-slate-600">{p.telefono ?? "—"}</Td>
                  <Td className="tabular">{p.salario ? lempiras(p.salario) : "—"}</Td>
                  <Td className="text-slate-500">{p.ultimo_acceso ? fechaHora(p.ultimo_acceso) : "Nunca"}</Td>
                  <Td>{p.activo ? <Etiqueta tono="verde">Activo</Etiqueta> : <Etiqueta tono="rojo">Desactivado</Etiqueta>}</Td>
                  <Td className="whitespace-nowrap text-right">
                    <Boton tamano="sm" variante="fantasma" title="Editar datos" icono={<Pencil className="size-4" />} onClick={() => setEditar(p)} />
                    <Boton tamano="sm" variante="fantasma" title="Cambiar contraseña" icono={<KeyRound className="size-4" />} onClick={() => setClave(p)} />
                    {p.id !== yo.id && <Boton tamano="sm" variante="fantasma" title={p.activo ? "Desactivar acceso" : "Reactivar acceso"} icono={p.activo ? <UserX className="size-4" /> : <UserCheck className="size-4" />} onClick={() => alternarActivo(p)} />}
                  </Td>
                </tr>
              ))}
            </Tabla>
          )}
        </Tarjeta>
      )}

      {vista === "planilla" && (
        <Tarjeta sinPadding>
          {!pagos ? <Cargando /> : (
            <Tabla columnas={["Fecha de pago", "Persona", "Período", "Monto", "Nota", ""]}
              vacio={pagos.length === 0 && <Vacio icono={<Wallet />} titulo="Aún no hay pagos de planilla" texto="Los pagos registrados se restan en el reporte de ganancia." />}>
              {pagos.map((g) => (
                <tr key={g.id} className={g.anulado ? "text-slate-400" : "hover:bg-slate-50"}>
                  <Td>{fecha(g.fecha_pago)}</Td>
                  <Td className="font-medium">{g.persona?.nombre}</Td>
                  <Td>{g.periodo}</Td>
                  <Td className={g.anulado ? "tabular line-through" : "tabular font-medium"}>{lempiras(g.monto)}</Td>
                  <Td className="text-slate-500">{g.anulado ? <><Etiqueta tono="rojo">Anulado</Etiqueta> {g.motivo_anulacion}</> : g.nota ?? "—"}</Td>
                  <Td>{!g.anulado && <Boton tamano="sm" variante="fantasma" icono={<Ban className="size-4" />} onClick={() => setAnular(g)}>Anular</Boton>}</Td>
                </tr>
              ))}
            </Tabla>
          )}
        </Tarjeta>
      )}

      <Confirmar abierto={!!alternar} titulo={alternar?.activo ? "Desactivar usuario" : "Reactivar usuario"} peligro={alternar?.activo}
        boton={alternar?.activo ? "Desactivar" : "Reactivar"} onCerrar={() => setAlternar(null)}
        texto={alternar?.activo ? `${alternar?.nombre} ya no podrá iniciar sesión. Sus ventas y registros se conservan.` : `${alternar?.nombre} podrá volver a iniciar sesión.`}
        onConfirmar={async () => {
          const p = alternar!;
          await enviar(`/personal/${p.id}`, { activo: !p.activo }, "PATCH");
          setExito(p.activo ? "Usuario desactivado" : "Usuario reactivado"); cargar();
        }} />
      <Confirmar abierto={!!anular} titulo="Anular pago de planilla" peligro pedirMotivo boton="Anular pago" onCerrar={() => setAnular(null)}
        texto={anular && `Pago de ${lempiras(anular.monto)} a ${anular.persona?.nombre} (${anular.periodo}). Queda registrado como anulado y deja de restarse en la ganancia.`}
        onConfirmar={async (motivo) => { await enviar(`/personal/planilla/pagos/${anular!.id}/anular`, { motivo }); setExito("Pago anulado"); cargar(); }} />
      <NuevoUsuario abierto={nuevo} onCerrar={() => setNuevo(false)} onCreado={(c) => { setNuevo(false); setCredenciales(c); cargar(); }} />
      <EditarPersona persona={editar} onCerrar={() => setEditar(null)} onGuardado={() => { setEditar(null); setExito("Datos actualizados"); cargar(); }} />
      <CambiarClave persona={clave} onCerrar={() => setClave(null)} onCambiada={(c) => { setClave(null); setCredenciales(c); }} />
      <PagoPlanilla abierto={pagar} personas={activos} onCerrar={() => setPagar(false)} onGuardado={() => { setPagar(false); setExito("Pago registrado"); cargar(); }} />

      <Modal abierto={!!credenciales} titulo="Credenciales listas para entregar" descripcion="Entrégale estos datos a la persona. Por seguridad, la contraseña no se vuelve a mostrar." onCerrar={() => setCredenciales(null)}
        pie={<Boton onClick={() => setCredenciales(null)}>Listo</Boton>}>
        {credenciales && <TarjetaCredenciales {...credenciales} />}
      </Modal>
    </>
  );
}

function TarjetaCredenciales({ nombre, correo, clave, rol }: { nombre: string; correo: string; clave: string; rol: Rol }) {
  const [copiado, setCopiado] = useState(false);
  const texto = `Bodega Rivera — acceso al sistema\nNombre: ${nombre}\nRol: ${NOMBRE_ROL[rol]}\nCorreo: ${correo}\nContraseña: ${clave}\nEntrar en: ${location.origin}/login`;
  return (
    <div className="space-y-4">
      <div className="rounded-xl border border-marca-200 bg-marca-50 p-5">
        <div className="mb-3 flex items-center gap-2 text-marca-900"><ShieldCheck className="size-5" /><span className="font-semibold">{nombre}</span><Etiqueta tono={TONO_ROL[rol]}>{NOMBRE_ROL[rol]}</Etiqueta></div>
        <dl className="space-y-2 text-sm">
          <div className="flex justify-between gap-3"><dt className="text-slate-600">Correo</dt><dd className="font-mono font-medium">{correo}</dd></div>
          <div className="flex justify-between gap-3"><dt className="text-slate-600">Contraseña</dt><dd className="font-mono text-base font-semibold tracking-wider">{clave}</dd></div>
        </dl>
      </div>
      <Boton variante="secundario" className="w-full" icono={<Copy className="size-4" />}
        onClick={async () => { await navigator.clipboard.writeText(texto); setCopiado(true); }}>
        {copiado ? "¡Copiado! Pégalo en WhatsApp o en un mensaje" : "Copiar credenciales"}
      </Boton>
    </div>
  );
}

function SelectorRol({ valor, onCambio }: { valor: Rol; onCambio: (r: Rol) => void }) {
  return (
    <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
      {(["cajera", "atencion_cliente", "administradora"] as Rol[]).map((r) => (
        <button type="button" key={r} onClick={() => onCambio(r)}
          className={cx("rounded-xl border-2 p-3 text-left transition", valor === r ? "border-marca-700 bg-marca-50 shadow-md shadow-marca-900/10" : "border-slate-200 hover:border-slate-300")}>
          <p className="text-sm font-semibold">{NOMBRE_ROL[r]}</p>
          <p className="mt-0.5 text-xs text-slate-500">{DESC_ROL[r]}</p>
        </button>
      ))}
    </div>
  );
}

const NUEVO = { nombre: "", correo: "", clave: "", rol: "cajera" as Rol, identidad: "", telefono: "", salario: "", fecha_ingreso: "" };

function NuevoUsuario({ abierto, onCerrar, onCreado }: { abierto: boolean; onCerrar: () => void; onCreado: (c: { nombre: string; correo: string; clave: string; rol: Rol }) => void }) {
  const [f, setF] = useState(NUEVO);
  const [error, setError] = useState("");
  const [guardando, setGuardando] = useState(false);
  useEffect(() => { if (abierto) { setF({ ...NUEVO, clave: generarClave(), fecha_ingreso: hoy() }); setError(""); } }, [abierto]);
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement>) => setF({ ...f, [k]: e.target.value });

  async function guardar(e: React.FormEvent) {
    e.preventDefault(); setError(""); setGuardando(true);
    try {
      await enviar("/personal", { ...f, salario: f.salario === "" ? null : Number(f.salario) });
      onCreado({ nombre: f.nombre, correo: f.correo.trim().toLowerCase(), clave: f.clave, rol: f.rol });
    } catch (er) { setError((er as Error).message); } finally { setGuardando(false); }
  }

  return (
    <Modal abierto={abierto} titulo="Nuevo usuario" descripcion="Se crea su acceso (correo y contraseña) y queda registrado en el personal." onCerrar={onCerrar} ancho="max-w-2xl">
      <form onSubmit={guardar} className="space-y-5">
        <div><p className="mb-2 text-sm font-medium text-slate-700">Rol</p><SelectorRol valor={f.rol} onCambio={(rol) => setF({ ...f, rol })} /></div>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Campo etiqueta="Nombre completo" className="sm:col-span-2"><Entrada required value={f.nombre} onChange={set("nombre")} /></Campo>
          <Campo etiqueta="Correo (será su usuario)"><Entrada required type="email" value={f.correo} onChange={set("correo")} placeholder="caja1@bodegarivera.com" /></Campo>
          <Campo etiqueta="Contraseña inicial" ayuda="Mínimo 10 caracteres, con letras y números. Puedes cambiarla después.">
            <div className="flex gap-2">
              <Entrada required minLength={10} value={f.clave} onChange={set("clave")} className="font-mono" />
              <Boton type="button" variante="secundario" title="Generar otra" onClick={() => setF({ ...f, clave: generarClave() })} icono={<RefreshCw className="size-4" />} />
            </div>
          </Campo>
          <Campo etiqueta="Número de identidad" ayuda="13 números, sin guiones"><Entrada inputMode="numeric" maxLength={15} value={f.identidad} onChange={set("identidad")} /></Campo>
          <Campo etiqueta="Teléfono"><Entrada value={f.telefono} onChange={set("telefono")} /></Campo>
          <Campo etiqueta="Salario mensual (L)"><Entrada type="number" min="0" step="0.01" value={f.salario} onChange={set("salario")} /></Campo>
          <Campo etiqueta="Fecha de ingreso"><Entrada type="date" value={f.fecha_ingreso} onChange={set("fecha_ingreso")} /></Campo>
        </div>
        {error && <Aviso>{error}</Aviso>}
        <div className="flex justify-end gap-2 border-t border-slate-100 pt-4">
          <Boton type="button" variante="secundario" onClick={onCerrar}>Cancelar</Boton>
          <Boton type="submit" cargando={guardando} icono={<UserPlus className="size-4" />}>Crear usuario</Boton>
        </div>
      </form>
    </Modal>
  );
}

function EditarPersona({ persona, onCerrar, onGuardado }: { persona: Persona | null; onCerrar: () => void; onGuardado: () => void }) {
  const [f, setF] = useState({ nombre: "", rol: "cajera" as Rol, identidad: "", telefono: "", salario: "", fecha_ingreso: "" });
  const [error, setError] = useState("");
  useEffect(() => {
    setError("");
    if (persona) setF({ nombre: persona.nombre, rol: persona.rol, identidad: persona.identidad ?? "", telefono: persona.telefono ?? "", salario: persona.salario ? String(persona.salario) : "", fecha_ingreso: persona.fecha_ingreso });
  }, [persona]);
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement>) => setF({ ...f, [k]: e.target.value });
  async function guardar(e: React.FormEvent) {
    e.preventDefault(); setError("");
    try { await enviar(`/personal/${persona!.id}`, { ...f, salario: f.salario === "" ? null : Number(f.salario) }, "PATCH"); onGuardado(); }
    catch (er) { setError((er as Error).message); }
  }
  return (
    <Modal abierto={!!persona} titulo="Editar datos" descripcion={persona?.correo ?? ""} onCerrar={onCerrar} ancho="max-w-2xl">
      <form onSubmit={guardar} className="space-y-5">
        <div><p className="mb-2 text-sm font-medium text-slate-700">Rol</p><SelectorRol valor={f.rol} onCambio={(rol) => setF({ ...f, rol })} /></div>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Campo etiqueta="Nombre completo" className="sm:col-span-2"><Entrada required value={f.nombre} onChange={set("nombre")} /></Campo>
          <Campo etiqueta="Número de identidad" ayuda="13 números, sin guiones"><Entrada inputMode="numeric" maxLength={15} value={f.identidad} onChange={set("identidad")} /></Campo>
          <Campo etiqueta="Teléfono"><Entrada value={f.telefono} onChange={set("telefono")} /></Campo>
          <Campo etiqueta="Salario mensual (L)"><Entrada type="number" min="0" step="0.01" value={f.salario} onChange={set("salario")} /></Campo>
          <Campo etiqueta="Fecha de ingreso"><Entrada type="date" value={f.fecha_ingreso} onChange={set("fecha_ingreso")} /></Campo>
        </div>
        {error && <Aviso>{error}</Aviso>}
        <div className="flex justify-end gap-2 border-t border-slate-100 pt-4"><Boton type="button" variante="secundario" onClick={onCerrar}>Cancelar</Boton><Boton type="submit">Guardar</Boton></div>
      </form>
    </Modal>
  );
}

function CambiarClave({ persona, onCerrar, onCambiada }: { persona: Persona | null; onCerrar: () => void; onCambiada: (c: { nombre: string; correo: string; clave: string; rol: Rol }) => void }) {
  const [clave, setClave] = useState("");
  const [error, setError] = useState("");
  useEffect(() => { if (persona) { setClave(generarClave()); setError(""); } }, [persona]);
  async function guardar(e: React.FormEvent) {
    e.preventDefault(); setError("");
    try { await enviar(`/personal/${persona!.id}/clave`, { clave }); onCambiada({ nombre: persona!.nombre, correo: persona!.correo ?? "", clave, rol: persona!.rol }); }
    catch (er) { setError((er as Error).message); }
  }
  return (
    <Modal abierto={!!persona} titulo="Cambiar contraseña" descripcion={persona?.nombre} onCerrar={onCerrar}>
      <form onSubmit={guardar} className="space-y-4">
        <Campo etiqueta="Nueva contraseña" ayuda="Mínimo 10 caracteres, con letras y números">
          <div className="flex gap-2">
            <Entrada required minLength={10} value={clave} onChange={(e) => setClave(e.target.value)} className="font-mono" />
            <Boton type="button" variante="secundario" onClick={() => setClave(generarClave())} icono={<RefreshCw className="size-4" />} />
          </div>
        </Campo>
        {error && <Aviso>{error}</Aviso>}
        <div className="flex justify-end gap-2"><Boton type="button" variante="secundario" onClick={onCerrar}>Cancelar</Boton><Boton type="submit" icono={<KeyRound className="size-4" />}>Cambiar</Boton></div>
      </form>
    </Modal>
  );
}

function PagoPlanilla({ abierto, personas, onCerrar, onGuardado }: { abierto: boolean; personas: Persona[]; onCerrar: () => void; onGuardado: () => void }) {
  const [f, setF] = useState({ personal_id: "", periodo: "", monto: "", fecha_pago: "", nota: "" });
  const [error, setError] = useState("");
  useEffect(() => { if (abierto) { setF({ personal_id: "", periodo: hoy().slice(0, 7), monto: "", fecha_pago: hoy(), nota: "" }); setError(""); } }, [abierto]);
  async function guardar(e: React.FormEvent) {
    e.preventDefault(); setError("");
    try { await enviar("/personal/planilla/pagos", { ...f, monto: Number(f.monto) }); onGuardado(); } catch (er) { setError((er as Error).message); }
  }
  return (
    <Modal abierto={abierto} titulo="Registrar pago de planilla" onCerrar={onCerrar}>
      <form onSubmit={guardar} className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <Campo etiqueta="Persona" className="sm:col-span-2">
          <Selector required value={f.personal_id} onChange={(e) => {
            const p = personas.find((x) => x.id === e.target.value);
            setF({ ...f, personal_id: e.target.value, monto: p?.salario ? String(p.salario) : f.monto });
          }}>
            <option value="">Elegir…</option>
            {personas.map((p) => <option key={p.id} value={p.id}>{p.nombre} · {NOMBRE_ROL[p.rol]}</option>)}
          </Selector>
        </Campo>
        <Campo etiqueta="Período" ayuda="Ej. 2026-12 o 2026-12 Q1"><Entrada required value={f.periodo} onChange={(e) => setF({ ...f, periodo: e.target.value })} /></Campo>
        <Campo etiqueta="Monto (L)"><Entrada required type="number" min="0.01" step="0.01" value={f.monto} onChange={(e) => setF({ ...f, monto: e.target.value })} /></Campo>
        <Campo etiqueta="Fecha de pago"><Entrada type="date" value={f.fecha_pago} onChange={(e) => setF({ ...f, fecha_pago: e.target.value })} /></Campo>
        <Campo etiqueta="Nota"><Entrada value={f.nota} onChange={(e) => setF({ ...f, nota: e.target.value })} /></Campo>
        {error && <div className="sm:col-span-2"><Aviso>{error}</Aviso></div>}
        <div className="flex justify-end gap-2 sm:col-span-2"><Boton type="button" variante="secundario" onClick={onCerrar}>Cancelar</Boton><Boton type="submit">Registrar</Boton></div>
      </form>
    </Modal>
  );
}
