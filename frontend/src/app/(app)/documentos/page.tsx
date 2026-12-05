"use client";

import { useCallback, useEffect, useState } from "react";
import { Archive, ArchiveRestore, Download, FileText, Pencil, Plus, Upload } from "lucide-react";
import { api, enviar } from "@/lib/api";
import { supabase } from "@/lib/supabase";
import { fecha, hoy, sumarDias } from "@/lib/formato";
import { AreaTexto, Aviso, Confirmar, Boton, Buscador, Campo, Cargando, Encabezado, Entrada, Etiqueta, Modal, Selector, Tabla, Tarjeta, Td, Vacio } from "@/components/ui";

interface Documento {
  id: number; titulo: string; tipo: string; descripcion: string | null; archivo_ruta: string | null;
  fecha_documento: string | null; fecha_vencimiento: string | null; creado_en: string; personal: { nombre: string } | null;
}
const TIPOS = ["Permiso de operación", "Contrato", "Factura", "Recibo", "Impuestos / SAR", "Planilla", "Otro"];

function Vencimiento({ dia }: { dia: string | null }) {
  if (!dia) return <span className="text-slate-400">—</span>;
  const h = hoy();
  if (dia < h) return <Etiqueta tono="rojo">Vencido · {fecha(dia)}</Etiqueta>;
  if (dia <= sumarDias(h, 30)) return <Etiqueta tono="ambar">Vence {fecha(dia)}</Etiqueta>;
  return <Etiqueta tono="verde">{fecha(dia)}</Etiqueta>;
}

export default function Documentos() {
  const [docs, setDocs] = useState<Documento[] | null>(null);
  const [q, setQ] = useState("");
  const [tipo, setTipo] = useState("");
  const [error, setError] = useState("");
  const [exito, setExito] = useState("");
  const [form, setForm] = useState<Documento | "nuevo" | null>(null);
  const [archivados, setArchivados] = useState(false);
  const [archivar, setArchivar] = useState<Documento | null>(null);

  const cargar = useCallback(async () => {
    setDocs(null);
    try { setDocs(await api<Documento[]>(`/documentos${archivados ? "?archivados=1" : ""}`)); } catch (e) { setError((e as Error).message); }
  }, [archivados]);
  useEffect(() => { cargar(); }, [cargar]);

  async function descargar(d: Documento) {
    if (!d.archivo_ruta) return;
    const { data, error } = await supabase.storage.from("documentos").createSignedUrl(d.archivo_ruta, 120);
    if (error) return setError(`No se pudo abrir el archivo: ${error.message}`);
    window.open(data.signedUrl, "_blank");
  }
  async function restaurar(d: Documento) {
    try { await enviar(`/documentos/${d.id}/archivar`, { archivado: false }); setExito("Documento recuperado"); cargar(); } catch (e) { setError((e as Error).message); }
  }

  const lista = (docs ?? []).filter((d) => (!tipo || d.tipo === tipo) && (!q || `${d.titulo} ${d.descripcion ?? ""}`.toLowerCase().includes(q.toLowerCase())));

  return (
    <>
      <Encabezado titulo="Documentos administrativos" descripcion="Permisos, contratos y comprobantes archivados, con aviso de vencimiento."
        acciones={<Boton icono={<Plus className="size-4" />} onClick={() => setForm("nuevo")}>Nuevo documento</Boton>} />
      {exito && <Aviso tipo="exito" onCerrar={() => setExito("")}>{exito}</Aviso>}
      {error && <Aviso onCerrar={() => setError("")}>{error}</Aviso>}
      <Confirmar abierto={!!archivar} titulo="Archivar documento" boton="Archivar" onCerrar={() => setArchivar(null)}
        texto={`«${archivar?.titulo}» se quita de la lista, pero no se borra: lo puedes ver y recuperar en «Ver archivados».`}
        onConfirmar={async () => { await enviar(`/documentos/${archivar!.id}/archivar`, { archivado: true }); setExito("Documento archivado"); cargar(); }} />
      <Tarjeta sinPadding>
        <div className="flex flex-wrap gap-3 border-b border-slate-100 p-4">
          <Buscador valor={q} onCambio={setQ} placeholder="Buscar documento" className="w-full max-w-sm" />
          <Selector value={tipo} onChange={(e) => setTipo(e.target.value)} className="max-w-56">
            <option value="">Todos los tipos</option>{TIPOS.map((t) => <option key={t}>{t}</option>)}
          </Selector>
          <label className="ml-auto flex items-center gap-2 text-sm text-slate-700">
            <input type="checkbox" checked={archivados} onChange={(e) => setArchivados(e.target.checked)} className="size-4" /> Ver archivados
          </label>
        </div>
        {!docs ? <Cargando /> : (
          <Tabla columnas={["Documento", "Tipo", "Fecha", "Vencimiento", "Archivo", ""]}
            vacio={lista.length === 0 && <Vacio icono={<FileText />} titulo="No hay documentos" texto="Sube permisos, contratos o facturas para tenerlos a mano." />}>
            {lista.map((d) => (
              <tr key={d.id} className="hover:bg-slate-50">
                <Td><p className="font-medium">{d.titulo}</p>{d.descripcion && <p className="max-w-md truncate text-xs text-slate-500">{d.descripcion}</p>}</Td>
                <Td><Etiqueta tono="azul">{d.tipo}</Etiqueta></Td>
                <Td className="text-slate-600">{fecha(d.fecha_documento)}</Td>
                <Td><Vencimiento dia={d.fecha_vencimiento} /></Td>
                <Td>{d.archivo_ruta ? <Boton tamano="sm" variante="secundario" icono={<Download className="size-3.5" />} onClick={() => descargar(d)}>Abrir</Boton> : <span className="text-slate-400">Sin archivo</span>}</Td>
                <Td className="whitespace-nowrap text-right">
                  <Boton tamano="sm" variante="fantasma" icono={<Pencil className="size-3.5" />} onClick={() => setForm(d)}>Editar</Boton>
                  {archivados
                    ? <Boton tamano="sm" variante="fantasma" icono={<ArchiveRestore className="size-3.5" />} onClick={() => restaurar(d)}>Recuperar</Boton>
                    : <Boton tamano="sm" variante="fantasma" icono={<Archive className="size-3.5" />} onClick={() => setArchivar(d)}>Archivar</Boton>}
                </Td>
              </tr>
            ))}
          </Tabla>
        )}
      </Tarjeta>
      <FormDocumento doc={form} onCerrar={() => setForm(null)} onGuardado={(m) => { setForm(null); setExito(m); cargar(); }} />
    </>
  );
}

function FormDocumento({ doc, onCerrar, onGuardado }: { doc: Documento | "nuevo" | null; onCerrar: () => void; onGuardado: (m: string) => void }) {
  const [f, setF] = useState({ titulo: "", tipo: TIPOS[0], descripcion: "", fecha_documento: "", fecha_vencimiento: "" });
  const [archivo, setArchivo] = useState<File | null>(null);
  const [error, setError] = useState("");
  const [guardando, setGuardando] = useState(false);
  const nuevo = doc === "nuevo";
  useEffect(() => {
    setError(""); setArchivo(null);
    if (!doc || doc === "nuevo") return setF({ titulo: "", tipo: TIPOS[0], descripcion: "", fecha_documento: hoy(), fecha_vencimiento: "" });
    setF({ titulo: doc.titulo, tipo: doc.tipo, descripcion: doc.descripcion ?? "", fecha_documento: doc.fecha_documento ?? "", fecha_vencimiento: doc.fecha_vencimiento ?? "" });
  }, [doc]);

  async function guardar(e: React.FormEvent) {
    e.preventDefault(); setError("");
    if (archivo && archivo.size > 20 * 1024 * 1024) return setError("El archivo pesa más de 20 MB");
    setGuardando(true);
    try {
      let archivo_ruta: string | undefined;
      if (archivo) {
        const limpio = archivo.name.normalize("NFD").replace(/[^\w.-]+/g, "_");
        archivo_ruta = `${hoy().slice(0, 7)}/${Date.now()}_${limpio}`;
        const { error: e2 } = await supabase.storage.from("documentos").upload(archivo_ruta, archivo);
        if (e2) throw new Error(`No se pudo subir el archivo: ${e2.message}`);
        if (!nuevo && (doc as Documento).archivo_ruta) await supabase.storage.from("documentos").remove([(doc as Documento).archivo_ruta!]);
      }
      const cuerpo = { ...f, ...(archivo_ruta ? { archivo_ruta } : {}) };
      if (nuevo) await enviar("/documentos", cuerpo); else await enviar(`/documentos/${(doc as Documento).id}`, cuerpo, "PATCH");
      onGuardado(nuevo ? "Documento archivado" : "Documento actualizado");
    } catch (er) { setError((er as Error).message); } finally { setGuardando(false); }
  }
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => setF({ ...f, [k]: e.target.value });

  return (
    <Modal abierto={!!doc} titulo={nuevo ? "Nuevo documento" : "Editar documento"} onCerrar={onCerrar} ancho="max-w-2xl">
      <form onSubmit={guardar} className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <Campo etiqueta="Título" className="sm:col-span-2"><Entrada required value={f.titulo} onChange={set("titulo")} placeholder="Ej. Permiso de operación 2026" /></Campo>
        <Campo etiqueta="Tipo"><Selector value={f.tipo} onChange={set("tipo")}>{TIPOS.map((t) => <option key={t}>{t}</option>)}</Selector></Campo>
        <Campo etiqueta="Fecha del documento"><Entrada type="date" value={f.fecha_documento} onChange={set("fecha_documento")} /></Campo>
        <Campo etiqueta="Fecha de vencimiento" ayuda="Opcional. Te avisamos 30 días antes."><Entrada type="date" value={f.fecha_vencimiento} onChange={set("fecha_vencimiento")} /></Campo>
        <Campo etiqueta={nuevo ? "Archivo (PDF o foto)" : "Reemplazar archivo"}>
          <label className="flex cursor-pointer items-center gap-2 rounded-lg border border-dashed border-slate-300 px-3 py-2 text-sm text-slate-600 hover:bg-slate-50">
            <Upload className="size-4" /><span className="truncate">{archivo ? archivo.name : "Elegir archivo…"}</span>
            <input type="file" className="hidden" accept=".pdf,image/*,.doc,.docx,.xls,.xlsx" onChange={(e) => setArchivo(e.target.files?.[0] ?? null)} />
          </label>
        </Campo>
        <Campo etiqueta="Descripción" className="sm:col-span-2"><AreaTexto value={f.descripcion} onChange={set("descripcion")} /></Campo>
        {error && <div className="sm:col-span-2"><Aviso>{error}</Aviso></div>}
        <div className="flex justify-end gap-2 sm:col-span-2"><Boton type="button" variante="secundario" onClick={onCerrar}>Cancelar</Boton><Boton type="submit" cargando={guardando}>Guardar</Boton></div>
      </form>
    </Modal>
  );
}
