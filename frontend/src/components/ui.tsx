"use client";

import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { X, Loader2, Inbox, AlertCircle, CheckCircle2 } from "lucide-react";

export function cx(...c: (string | false | null | undefined)[]) {
  return c.filter(Boolean).join(" ");
}

/* ---------- Botones ---------- */
type Variante = "primario" | "acento" | "secundario" | "peligro" | "fantasma";
const VARIANTES: Record<Variante, string> = {
  primario: "bg-gradient-to-b from-marca-700 to-marca-900 text-white shadow-md shadow-marca-900/25 ring-1 ring-inset ring-white/10 hover:from-marca-600 hover:to-marca-800 hover:shadow-lg hover:shadow-marca-900/30",
  acento: "bg-gradient-to-b from-acento-500 to-acento-700 text-white shadow-md shadow-acento-800/25 ring-1 ring-inset ring-white/10 hover:from-acento-400 hover:to-acento-600 hover:shadow-lg hover:shadow-acento-800/30",
  secundario: "bg-white text-marca-900 ring-1 ring-inset ring-slate-200 shadow-sm shadow-marca-900/5 hover:bg-marca-50 hover:ring-marca-200",
  peligro: "bg-white text-red-600 ring-1 ring-inset ring-red-200 hover:bg-red-50",
  fantasma: "text-marca-800 hover:bg-marca-50",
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
        "inline-flex select-none items-center justify-center gap-2 rounded-xl font-semibold transition duration-200 hover:-translate-y-px active:translate-y-0 active:scale-[0.98] disabled:pointer-events-none disabled:opacity-50",
        tamano === "sm" && "rounded-lg px-2.5 py-1.5 text-xs",
        tamano === "md" && "px-3.5 py-2.5 text-sm sm:py-2",
        tamano === "lg" && "px-5 py-3.5 text-base",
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
    <section className={cx("rounded-2xl border border-slate-200/70 bg-white shadow-suave transition-shadow duration-300 hover:shadow-elevada", className)}>
      {(titulo || accion) && (
        <header className="flex items-center justify-between gap-3 border-b border-slate-100 px-5 py-4">
          <h2 className="flex items-center gap-2.5 text-[15px] font-bold text-marca-950">
            <span aria-hidden className="h-4 w-1 rounded-full bg-gradient-to-b from-acento-500 to-acento-700" />
            {titulo}
          </h2>
          {accion}
        </header>
      )}
      <div className={sinPadding ? "" : "p-5"}>{children}</div>
    </section>
  );
}

export function Encabezado({ titulo, descripcion, acciones }: { titulo: string; descripcion?: string; acciones?: ReactNode }) {
  return (
    <div className="mb-5 flex animate-aparecer flex-wrap items-end justify-between gap-3 sm:mb-7 sm:gap-4">
      <div>
        <h1 className="text-2xl font-extrabold tracking-tight text-marca-950 sm:text-[28px]">{titulo}</h1>
        {descripcion && <p className="mt-1 text-sm text-slate-500 sm:text-[15px]">{descripcion}</p>}
      </div>
      {acciones && <div className="flex flex-wrap items-center gap-2">{acciones}</div>}
    </div>
  );
}

export function Indicador({ etiqueta, valor, detalle, icono, tono = "marca" }: {
  etiqueta: string; valor: ReactNode; detalle?: ReactNode; icono?: ReactNode;
  tono?: "marca" | "acento" | "emerald" | "sky" | "amber" | "rose" | "violet" | "slate";
}) {
  // [icono, círculo decorativo, línea inferior]
  const tonos = {
    marca: ["from-marca-600 to-marca-900 shadow-marca-900/30", "bg-marca-500", "from-marca-500 to-marca-800"],
    acento: ["from-acento-500 to-acento-700 shadow-acento-800/30", "bg-acento-500", "from-acento-400 to-acento-700"],
    emerald: ["from-emerald-500 to-emerald-700 shadow-emerald-800/30", "bg-emerald-500", "from-emerald-400 to-emerald-600"],
    sky: ["from-sky-500 to-marca-700 shadow-sky-800/30", "bg-sky-500", "from-sky-400 to-marca-600"],
    amber: ["from-amber-400 to-orange-500 shadow-amber-700/30", "bg-amber-400", "from-amber-300 to-orange-500"],
    rose: ["from-acento-400 to-acento-700 shadow-acento-800/30", "bg-acento-500", "from-acento-400 to-acento-700"],
    violet: ["from-violet-500 to-indigo-700 shadow-violet-800/30", "bg-violet-500", "from-violet-400 to-indigo-600"],
    slate: ["from-slate-500 to-slate-700 shadow-slate-800/30", "bg-slate-400", "from-slate-300 to-slate-500"],
  }[tono];
  return (
    <div className="group relative min-w-0 overflow-hidden rounded-2xl border border-slate-200/70 bg-white p-4 shadow-suave transition duration-300 hover:-translate-y-0.5 hover:shadow-elevada sm:p-5">
      <span aria-hidden className={cx("pointer-events-none absolute -right-10 -top-10 size-28 rounded-full opacity-[0.12] blur-2xl transition-transform duration-500 group-hover:scale-125", tonos[1])} />
      <div className="relative flex items-start justify-between gap-2 sm:gap-3">
        <p className="text-xs font-semibold text-slate-500 sm:text-[13px]">{etiqueta}</p>
        {icono && <span className={cx("grid size-9 shrink-0 place-items-center rounded-xl bg-gradient-to-br text-white shadow-md sm:size-10 [&>svg]:size-4 sm:[&>svg]:size-5", tonos[0])}>{icono}</span>}
      </div>
      <p className="tabular relative mt-1 truncate text-xl font-extrabold tracking-tight text-marca-950 sm:mt-1.5 sm:text-[26px]">{valor}</p>
      {detalle && <p className="relative mt-1 line-clamp-2 text-[11px] text-slate-500 sm:text-xs">{detalle}</p>}
      <span aria-hidden className={cx("absolute inset-x-0 bottom-0 h-[3px] origin-left scale-x-0 bg-gradient-to-r transition-transform duration-500 group-hover:scale-x-100", tonos[2])} />
    </div>
  );
}

/* ---------- Etiquetas de estado ---------- */
type Tono = "verde" | "ambar" | "rojo" | "azul" | "gris" | "violeta";
const TONOS: Record<Tono, string> = {
  verde: "bg-emerald-50 text-emerald-700 ring-emerald-600/20",
  ambar: "bg-amber-50 text-amber-800 ring-amber-600/20",
  rojo: "bg-red-50 text-red-700 ring-red-600/20",
  azul: "bg-marca-50 text-marca-700 ring-marca-600/20",
  gris: "bg-slate-100 text-slate-600 ring-slate-500/20",
  violeta: "bg-violet-50 text-violet-700 ring-violet-600/20",
};
export function Etiqueta({ tono = "gris", children }: { tono?: Tono; children: ReactNode }) {
  return (
    <span className={cx("inline-flex items-center gap-1 whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-semibold ring-1 ring-inset", TONOS[tono])}>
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
      <span className="mb-1.5 block text-sm font-semibold text-marca-950/80">{etiqueta}</span>
      {children}
      {ayuda && <span className="mt-1 block text-xs text-slate-500">{ayuda}</span>}
    </label>
  );
}

const INPUT = "w-full rounded-xl border-0 bg-white px-3.5 py-2.5 text-base pointer-fine:py-2.5 pointer-fine:text-sm text-slate-900 shadow-sm shadow-marca-900/5 ring-1 ring-inset ring-slate-200 transition placeholder:text-slate-400 hover:ring-marca-200 focus:shadow-[0_0_0_4px_rgb(40_74_152/0.12)] focus:ring-2 focus:ring-marca-600 focus:outline-none disabled:bg-slate-50";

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
    <div className="fixed inset-0 z-50 flex animate-desvanecer items-end justify-center bg-marca-950/50 backdrop-blur-sm sm:items-center sm:p-4" onClick={(e) => e.target === e.currentTarget && onCerrar()}>
      <div ref={caja} tabIndex={-1} className={cx("flex max-h-[94dvh] w-full animate-subir flex-col overflow-hidden rounded-t-3xl bg-white shadow-2xl shadow-marca-950/30 outline-none sm:max-h-[90dvh] sm:animate-emerger sm:rounded-2xl", ancho)}
        role="dialog" aria-modal="true" aria-labelledby={`${id}-t`} aria-describedby={descripcion ? `${id}-d` : undefined}>
        <header className="relative flex shrink-0 items-start justify-between gap-4 border-b border-slate-100 px-5 py-4 sm:px-6">
          <span aria-hidden className="absolute inset-x-0 top-0 h-1 bg-gradient-to-r from-marca-900 via-marca-700 to-acento-600" />
          <div>
            <h2 id={`${id}-t`} className="text-lg font-bold text-marca-950">{titulo}</h2>
            {descripcion && <p id={`${id}-d`} className="mt-0.5 text-sm text-slate-500">{descripcion}</p>}
          </div>
          <button onClick={onCerrar} className="rounded-xl p-2 text-slate-400 transition hover:rotate-90 hover:bg-acento-50 hover:text-acento-600" aria-label="Cerrar ventana">
            <X className="size-5" />
          </button>
        </header>
        <div className="min-h-0 flex-1 overflow-y-auto px-5 py-5 sm:px-6">{children}</div>
        {pie && <footer className="flex shrink-0 flex-wrap justify-end gap-2 border-t border-slate-100 bg-slate-50/70 px-5 py-3.5 sm:px-6">{pie}</footer>}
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
          <Boton type="submit" cargando={cargando} variante={peligro ? "acento" : "primario"}>{boton}</Boton>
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
    info: "bg-marca-50 text-marca-800 ring-marca-200",
  };
  return (
    <div role={tipo === "error" ? "alert" : "status"} className={cx("mb-4 flex animate-aparecer items-start gap-2.5 rounded-xl px-4 py-3 text-sm ring-1 ring-inset", estilos[tipo])}>
      {tipo === "exito" ? <CheckCircle2 className="mt-0.5 size-4 shrink-0" /> : <AlertCircle className="mt-0.5 size-4 shrink-0" />}
      <div className="flex-1">{children}</div>
      {onCerrar && <button onClick={onCerrar} className="opacity-60 hover:opacity-100" aria-label="Cerrar aviso"><X className="size-4" /></button>}
    </div>
  );
}

export function Vacio({ titulo, texto, icono, accion }: { titulo: string; texto?: string; icono?: ReactNode; accion?: ReactNode }) {
  return (
    <div className="flex animate-aparecer flex-col items-center justify-center px-6 py-12 text-center">
      <span className="relative grid size-14 place-items-center rounded-2xl bg-gradient-to-br from-marca-50 to-marca-100 text-marca-600 ring-1 ring-marca-100 [&>svg]:size-6">
        {icono ?? <Inbox />}
        <span aria-hidden className="absolute -right-1 -top-1 size-3 rounded-full bg-acento-500 ring-2 ring-white" />
      </span>
      <p className="mt-4 text-sm font-bold text-marca-950">{titulo}</p>
      {texto && <p className="mt-1 max-w-sm text-sm text-slate-500">{texto}</p>}
      {accion && <div className="mt-4">{accion}</div>}
    </div>
  );
}

export function Cargando() {
  return (
    <div role="status" className="flex animate-desvanecer flex-col items-center justify-center gap-3 py-20 text-sm font-medium text-marca-800/70">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src="/carrito.png" alt="" className="h-9 w-auto animate-carrito" />
      <span className="flex items-center gap-2"><Loader2 className="size-4 animate-spin" /> Cargando…</span>
    </div>
  );
}

/* ---------- Tablas ---------- */
export function Tabla({ columnas, children, vacio }: { columnas: ReactNode[]; children: ReactNode; vacio?: ReactNode }) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-left text-sm">
        <thead>
          <tr className="border-b border-slate-200 bg-marca-50/50 text-[11px] font-bold uppercase tracking-wider text-marca-900/60">
            {columnas.map((c, i) => <th key={i} className="whitespace-nowrap px-4 py-3 font-bold sm:px-5">{c}</th>)}
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100 [&>tr]:transition-colors [&>tr:hover]:bg-marca-50/50">{children}</tbody>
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
    <div role="tablist" className="mb-5 flex max-w-full gap-1 overflow-x-auto rounded-2xl bg-white p-1.5 shadow-suave ring-1 ring-slate-200/70 sm:inline-flex">
      {opciones.map((o) => (
        <button key={o.valor} role="tab" aria-selected={valor === o.valor} onClick={() => onCambio(o.valor)}
          className={cx(
            "flex flex-1 items-center justify-center gap-2 whitespace-nowrap rounded-xl px-4 py-2.5 text-sm font-semibold transition duration-200 sm:flex-none sm:py-2",
            valor === o.valor
              ? "bg-gradient-to-b from-marca-700 to-marca-900 text-white shadow-md shadow-marca-900/25"
              : "text-slate-500 hover:bg-marca-50 hover:text-marca-900",
          )}>
          {o.etiqueta}
          {o.contador !== undefined && (
            <span className={cx("min-w-5 rounded-full px-1.5 text-center text-xs font-bold", valor === o.valor ? "bg-acento-600 text-white" : "bg-acento-50 text-acento-700")}>{o.contador}</span>
          )}
        </button>
      ))}
    </div>
  );
}

export function Buscador({ valor, onCambio, placeholder = "Buscar…", className }: { valor: string; onCambio: (v: string) => void; placeholder?: string; className?: string }) {
  return (
    <div className={cx("relative", className)}>
      <svg className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-marca-400" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><circle cx="11" cy="11" r="7" /><path d="m20 20-3.5-3.5" /></svg>
      <input type="search" value={valor} onChange={(e) => onCambio(e.target.value)} placeholder={placeholder} aria-label={placeholder}
        className={cx(INPUT, "pl-10")} />
    </div>
  );
}
