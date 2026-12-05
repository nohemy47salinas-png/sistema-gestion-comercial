"use client";

import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { X, Loader2, Inbox, AlertCircle, CheckCircle2 } from "lucide-react";

export function cx(...c: (string | false | null | undefined)[]) {
  return c.filter(Boolean).join(" ");
}

/* ---------- Botones ---------- */
type Variante = "primario" | "secundario" | "peligro" | "fantasma";
const VARIANTES: Record<Variante, string> = {
  primario: "bg-emerald-600 text-white hover:bg-emerald-700 shadow-sm shadow-emerald-900/10",
  secundario: "bg-white text-slate-700 ring-1 ring-inset ring-slate-300 hover:bg-slate-50",
  peligro: "bg-white text-red-600 ring-1 ring-inset ring-red-200 hover:bg-red-50",
  fantasma: "text-slate-600 hover:bg-slate-100",
};

export function Boton({
  variante = "primario", cargando, icono, children, className, tamano = "md", ...props
}: React.ButtonHTMLAttributes<HTMLButtonElement> & {
  variante?: Variante; cargando?: boolean; icono?: ReactNode; tamano?: "sm" | "md" | "lg";
}) {
  return (
    <button
      {...props}
      disabled={props.disabled || cargando}
      className={cx(
        "inline-flex items-center justify-center gap-2 rounded-lg font-medium transition disabled:cursor-not-allowed disabled:opacity-50",
        tamano === "sm" && "px-2.5 py-1.5 text-xs",
        tamano === "md" && "px-3.5 py-2.5 text-sm sm:py-2",
        tamano === "lg" && "px-5 py-3 text-base",
        VARIANTES[variante],
        className,
      )}
    >
      {cargando ? <Loader2 className="size-4 animate-spin" /> : icono}
      {children}
    </button>
  );
}

/* ---------- Tarjetas ---------- */
export function Tarjeta({ children, className, titulo, accion, sinPadding }: {
  children: ReactNode; className?: string; titulo?: ReactNode; accion?: ReactNode; sinPadding?: boolean;
}) {
  return (
    <section className={cx("rounded-xl border border-slate-200 bg-white shadow-sm", className)}>
      {(titulo || accion) && (
        <header className="flex items-center justify-between gap-3 border-b border-slate-100 px-5 py-3.5">
          <h2 className="text-sm font-semibold text-slate-800">{titulo}</h2>
          {accion}
        </header>
      )}
      <div className={sinPadding ? "" : "p-5"}>{children}</div>
    </section>
  );
}

export function Encabezado({ titulo, descripcion, acciones }: { titulo: string; descripcion?: string; acciones?: ReactNode }) {
  return (
    <div className="mb-5 flex flex-wrap items-end justify-between gap-3 sm:mb-6 sm:gap-4">
      <div>
        <h1 className="text-xl font-semibold tracking-tight text-slate-900 sm:text-2xl">{titulo}</h1>
        {descripcion && <p className="mt-1 text-sm text-slate-500">{descripcion}</p>}
      </div>
      {acciones && <div className="flex flex-wrap items-center gap-2">{acciones}</div>}
    </div>
  );
}

export function Indicador({ etiqueta, valor, detalle, icono, tono = "emerald" }: {
  etiqueta: string; valor: ReactNode; detalle?: ReactNode; icono?: ReactNode;
  tono?: "emerald" | "sky" | "amber" | "rose" | "violet" | "slate";
}) {
  const tonos = {
    emerald: "bg-emerald-50 text-emerald-700", sky: "bg-sky-50 text-sky-700", amber: "bg-amber-50 text-amber-700",
    rose: "bg-rose-50 text-rose-700", violet: "bg-violet-50 text-violet-700", slate: "bg-slate-100 text-slate-700",
  };
  return (
    <div className="min-w-0 rounded-xl border border-slate-200 bg-white p-3.5 shadow-sm sm:p-5">
      <div className="flex items-start justify-between gap-2 sm:gap-3">
        <p className="text-xs font-medium text-slate-500 sm:text-sm">{etiqueta}</p>
        {icono && <span className={cx("grid size-8 shrink-0 place-items-center rounded-lg sm:size-9 [&>svg]:size-4 sm:[&>svg]:size-[18px]", tonos[tono])}>{icono}</span>}
      </div>
      <p className="tabular mt-1.5 truncate text-lg font-semibold tracking-tight text-slate-900 sm:mt-2 sm:text-2xl">{valor}</p>
      {detalle && <p className="mt-1 line-clamp-2 text-[11px] text-slate-500 sm:text-xs">{detalle}</p>}
    </div>
  );
}

/* ---------- Etiquetas de estado ---------- */
type Tono = "verde" | "ambar" | "rojo" | "azul" | "gris" | "violeta";
const TONOS: Record<Tono, string> = {
  verde: "bg-emerald-50 text-emerald-700 ring-emerald-600/20",
  ambar: "bg-amber-50 text-amber-800 ring-amber-600/20",
  rojo: "bg-red-50 text-red-700 ring-red-600/20",
  azul: "bg-sky-50 text-sky-700 ring-sky-600/20",
  gris: "bg-slate-100 text-slate-600 ring-slate-500/20",
  violeta: "bg-violet-50 text-violet-700 ring-violet-600/20",
};
export function Etiqueta({ tono = "gris", children }: { tono?: Tono; children: ReactNode }) {
  return (
    <span className={cx("inline-flex items-center gap-1 whitespace-nowrap rounded-full px-2 py-0.5 text-xs font-medium ring-1 ring-inset", TONOS[tono])}>
      {children}
    </span>
  );
}

export const ESTADO_PEDIDO: Record<string, [string, Tono]> = {
  pendiente: ["Pendiente de cobro", "ambar"],
  cobrado: ["Cobrado", "verde"],
  cancelado: ["Cancelado", "gris"],
  anulado: ["Factura anulada", "rojo"],
};
export const ESTADO_CIERRE: Record<string, [string, Tono]> = {
  abierto: ["Caja abierta", "azul"],
  pendiente_revision: ["Pendiente de revisión", "ambar"],
  revisado: ["Revisado", "verde"],
  con_observaciones: ["Con observaciones", "rojo"],
};

/* ---------- Formularios ---------- */
export function Campo({ etiqueta, ayuda, children, className }: { etiqueta: string; ayuda?: string; children: ReactNode; className?: string }) {
  return (
    <label className={cx("block", className)}>
      <span className="mb-1.5 block text-sm font-medium text-slate-700">{etiqueta}</span>
      {children}
      {ayuda && <span className="mt-1 block text-xs text-slate-500">{ayuda}</span>}
    </label>
  );
}

const INPUT = "w-full rounded-lg border-0 bg-white px-3 py-2.5 text-base pointer-fine:py-2 pointer-fine:text-sm text-slate-900 ring-1 ring-inset ring-slate-300 placeholder:text-slate-400 focus:ring-2 focus:ring-emerald-600 focus:outline-none disabled:bg-slate-50";

export function Entrada(props: React.InputHTMLAttributes<HTMLInputElement>) {
  return <input {...props} className={cx(INPUT, props.className)} />;
}
export function Selector(props: React.SelectHTMLAttributes<HTMLSelectElement>) {
  return <select {...props} className={cx(INPUT, "pr-8", props.className)} />;
}
export function AreaTexto(props: React.TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return <textarea rows={3} {...props} className={cx(INPUT, props.className)} />;
}

/* ---------- Ventana emergente ---------- */
const ENFOCABLES = 'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

export function Modal({ abierto, titulo, descripcion, onCerrar, children, ancho = "max-w-lg", pie }: {
  abierto: boolean; titulo: string; descripcion?: string; onCerrar: () => void; children: ReactNode; ancho?: string; pie?: ReactNode;
}) {
  const id = useId();
  const caja = useRef<HTMLDivElement>(null);
  const cerrar = useRef(onCerrar);
  useEffect(() => { cerrar.current = onCerrar; }, [onCerrar]);
  useEffect(() => {
    if (!abierto) return;
    const anterior = document.activeElement as HTMLElement | null;
    // Pone el foco dentro de la ventana (en el primer campo, o en la ventana misma).
    const primero = caja.current?.querySelector<HTMLElement>("[autofocus], input, select, textarea") ?? caja.current;
    primero?.focus();
    const teclas = (e: KeyboardEvent) => {
      if (e.key === "Escape") { e.stopPropagation(); cerrar.current(); return; }
      if (e.key !== "Tab" || !caja.current) return;
      // Mantiene el tabulador dentro de la ventana.
      const lista = [...caja.current.querySelectorAll<HTMLElement>(ENFOCABLES)];
      if (lista.length === 0) return;
      const [a, z] = [lista[0], lista[lista.length - 1]];
      if (e.shiftKey && document.activeElement === a) { e.preventDefault(); z.focus(); }
      else if (!e.shiftKey && document.activeElement === z) { e.preventDefault(); a.focus(); }
    };
    window.addEventListener("keydown", teclas);
    document.body.style.overflow = "hidden";
    return () => { window.removeEventListener("keydown", teclas); document.body.style.overflow = ""; anterior?.focus?.(); };
  }, [abierto]);
  if (!abierto) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-slate-900/40 backdrop-blur-[2px] sm:items-center sm:p-4" onClick={(e) => e.target === e.currentTarget && onCerrar()}>
      <div ref={caja} tabIndex={-1} className={cx("flex max-h-[94dvh] w-full flex-col rounded-t-2xl bg-white shadow-2xl outline-none sm:max-h-[90dvh] sm:rounded-2xl", ancho)}
        role="dialog" aria-modal="true" aria-labelledby={`${id}-t`} aria-describedby={descripcion ? `${id}-d` : undefined}>
        <header className="flex shrink-0 items-start justify-between gap-4 border-b border-slate-100 px-5 py-4 sm:px-6">
          <div>
            <h2 id={`${id}-t`} className="text-lg font-semibold text-slate-900">{titulo}</h2>
            {descripcion && <p id={`${id}-d`} className="mt-0.5 text-sm text-slate-500">{descripcion}</p>}
          </div>
          <button onClick={onCerrar} className="rounded-lg p-2 text-slate-500 hover:bg-slate-100 hover:text-slate-700" aria-label="Cerrar ventana">
            <X className="size-5" />
          </button>
        </header>
        <div className="min-h-0 flex-1 overflow-y-auto px-5 py-5 sm:px-6">{children}</div>
        {pie && <footer className="flex shrink-0 flex-wrap justify-end gap-2 border-t border-slate-100 bg-slate-50/60 px-5 py-3.5 sm:rounded-b-2xl sm:px-6">{pie}</footer>}
      </div>
    </div>
  );
}

/**
 * Ventana para confirmar una acción importante (en lugar de la ventanita del navegador).
 * Con `pedirMotivo`, exige escribir el motivo (anulaciones, devoluciones).
 */
export function Confirmar({ abierto, titulo, texto, boton = "Confirmar", peligro, pedirMotivo, onCerrar, onConfirmar }: {
  abierto: boolean; titulo: string; texto?: ReactNode; boton?: string; peligro?: boolean; pedirMotivo?: boolean;
  onCerrar: () => void; onConfirmar: (motivo: string) => Promise<void> | void;
}) {
  const [motivo, setMotivo] = useState("");
  const [error, setError] = useState("");
  const [cargando, setCargando] = useState(false);
  useEffect(() => { if (abierto) { setMotivo(""); setError(""); } }, [abierto]);
  async function aceptar(e: React.FormEvent) {
    e.preventDefault();
    if (pedirMotivo && motivo.trim().length < 5) return setError("Escribe el motivo (al menos 5 letras)");
    setCargando(true); setError("");
    try { await onConfirmar(motivo.trim()); onCerrar(); } catch (er) { setError((er as Error).message); } finally { setCargando(false); }
  }
  return (
    <Modal abierto={abierto} titulo={titulo} onCerrar={onCerrar}>
      <form onSubmit={aceptar} className="space-y-4">
        {texto && <div className="text-sm text-slate-600">{texto}</div>}
        {pedirMotivo && <Campo etiqueta="Motivo"><AreaTexto required autoFocus value={motivo} onChange={(e) => setMotivo(e.target.value)} /></Campo>}
        {error && <Aviso>{error}</Aviso>}
        <div className="flex justify-end gap-2">
          <Boton type="button" variante="secundario" onClick={onCerrar}>Volver</Boton>
          <Boton type="submit" cargando={cargando} className={peligro ? "!bg-red-600 hover:!bg-red-700" : ""}>{boton}</Boton>
        </div>
      </form>
    </Modal>
  );
}

/* ---------- Mensajes ---------- */
export function Aviso({ tipo = "error", children, onCerrar }: { tipo?: "error" | "exito" | "info"; children: ReactNode; onCerrar?: () => void }) {
  if (!children) return null;
  const estilos = {
    error: "bg-red-50 text-red-800 ring-red-200",
    exito: "bg-emerald-50 text-emerald-800 ring-emerald-200",
    info: "bg-sky-50 text-sky-800 ring-sky-200",
  };
  return (
    <div role={tipo === "error" ? "alert" : "status"} className={cx("mb-4 flex items-start gap-2.5 rounded-lg px-4 py-3 text-sm ring-1 ring-inset", estilos[tipo])}>
      {tipo === "exito" ? <CheckCircle2 className="mt-0.5 size-4 shrink-0" /> : <AlertCircle className="mt-0.5 size-4 shrink-0" />}
      <div className="flex-1">{children}</div>
      {onCerrar && <button onClick={onCerrar} className="opacity-60 hover:opacity-100" aria-label="Cerrar aviso"><X className="size-4" /></button>}
    </div>
  );
}

export function Vacio({ titulo, texto, icono, accion }: { titulo: string; texto?: string; icono?: ReactNode; accion?: ReactNode }) {
  return (
    <div className="flex flex-col items-center justify-center px-6 py-12 text-center">
      <span className="grid size-12 place-items-center rounded-full bg-slate-100 text-slate-400 [&>svg]:size-6">{icono ?? <Inbox />}</span>
      <p className="mt-3 text-sm font-semibold text-slate-700">{titulo}</p>
      {texto && <p className="mt-1 max-w-sm text-sm text-slate-500">{texto}</p>}
      {accion && <div className="mt-4">{accion}</div>}
    </div>
  );
}

export function Cargando() {
  return (
    <div role="status" className="flex items-center justify-center gap-2 py-16 text-sm text-slate-500">
      <Loader2 className="size-5 animate-spin" /> Cargando…
    </div>
  );
}

/* ---------- Tablas ---------- */
export function Tabla({ columnas, children, vacio }: { columnas: ReactNode[]; children: ReactNode; vacio?: ReactNode }) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-left text-sm">
        <thead>
          <tr className="border-b border-slate-200 bg-slate-50/80 text-xs font-medium uppercase tracking-wide text-slate-500">
            {columnas.map((c, i) => <th key={i} className="whitespace-nowrap px-4 py-3 font-medium sm:px-5">{c}</th>)}
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100">{children}</tbody>
      </table>
      {vacio}
    </div>
  );
}
export function Td({ children, className, ...p }: React.TdHTMLAttributes<HTMLTableCellElement>) {
  return <td {...p} className={cx("px-4 py-3 align-middle sm:px-5", className)}>{children}</td>;
}

/* ---------- Pestañas ---------- */
export function Pestanas<T extends string>({ opciones, valor, onCambio }: {
  opciones: { valor: T; etiqueta: string; contador?: number }[]; valor: T; onCambio: (v: T) => void;
}) {
  return (
    <div role="tablist" className="mb-5 flex gap-1 overflow-x-auto border-b border-slate-200">
      {opciones.map((o) => (
        <button key={o.valor} role="tab" aria-selected={valor === o.valor} onClick={() => onCambio(o.valor)}
          className={cx(
            "-mb-px flex items-center gap-2 whitespace-nowrap border-b-2 px-3.5 py-3 text-sm font-medium transition sm:py-2.5",
            valor === o.valor ? "border-emerald-600 text-emerald-700" : "border-transparent text-slate-500 hover:text-slate-800",
          )}>
          {o.etiqueta}
          {o.contador !== undefined && (
            <span className={cx("rounded-full px-1.5 text-xs", valor === o.valor ? "bg-emerald-100 text-emerald-700" : "bg-slate-100 text-slate-600")}>{o.contador}</span>
          )}
        </button>
      ))}
    </div>
  );
}

export function Buscador({ valor, onCambio, placeholder = "Buscar…", className }: { valor: string; onCambio: (v: string) => void; placeholder?: string; className?: string }) {
  return (
    <div className={cx("relative", className)}>
      <svg className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-slate-400" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><circle cx="11" cy="11" r="7" /><path d="m20 20-3.5-3.5" /></svg>
      <input type="search" value={valor} onChange={(e) => onCambio(e.target.value)} placeholder={placeholder} aria-label={placeholder}
        className={cx(INPUT, "pl-9")} />
    </div>
  );
}
