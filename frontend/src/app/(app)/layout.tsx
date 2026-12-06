"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { CalendarDays, LogOut, Menu, ShieldAlert, X } from "lucide-react";
import { supabase } from "@/lib/supabase";
import { api } from "@/lib/api";
import { SesionContext, type Perfil } from "@/lib/sesion";
import { MENU, itemDeRuta } from "@/components/navegacion";
import { Aviso, Boton, Cargando, cx } from "@/components/ui";
import { NOMBRE_ROL, iniciales } from "@/lib/formato";

export default function LayoutApp({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const ruta = usePathname();
  const [perfil, setPerfil] = useState<Perfil | null>(null);
  const [error, setError] = useState("");
  const [menuAbierto, setMenuAbierto] = useState(false);

  useEffect(() => {
    supabase.auth.getSession().then(async ({ data }) => {
      if (!data.session) return router.replace("/login");
      try {
        setPerfil(await api<Perfil>("/auth/yo"));
      } catch (e) {
        setError((e as Error).message);
      }
    });
  }, [router]);

  useEffect(() => setMenuAbierto(false), [ruta]);

  async function salir() {
    await supabase.auth.signOut();
    router.replace("/login");
  }

  if (error) {
    return (
      <main className="mx-auto max-w-xl p-8">
        <Aviso>{error}</Aviso>
        <div className="flex gap-2">
          <Boton onClick={() => location.reload()}>Reintentar</Boton>
          <Boton variante="secundario" onClick={salir}>Cerrar sesión</Boton>
        </div>
      </main>
    );
  }
  if (!perfil) return <Cargando />;

  const actual = itemDeRuta(ruta);
  const permitido = !actual || actual.roles.includes(perfil.rol);

  const seccionActual = MENU.find((s) => s.items.some((it) => it.ruta === actual?.ruta))?.titulo;
  const hoyTexto = new Date().toLocaleDateString("es-HN", { weekday: "long", day: "numeric", month: "long", timeZone: "America/Tegucigalpa" });

  const menu = (
    <nav className="relative flex h-full flex-col overflow-hidden bg-gradient-to-b from-marca-900 via-marca-950 to-[#06122b] text-white">
      <div aria-hidden className="trama-puntos pointer-events-none absolute inset-0" />
      <span aria-hidden className="pointer-events-none absolute -right-24 top-24 size-64 rounded-full bg-marca-500/20 blur-3xl" />
      <span aria-hidden className="pointer-events-none absolute -left-20 bottom-10 size-56 rounded-full bg-acento-600/15 blur-3xl" />
      <Link href="/inicio" className="relative mx-4 mt-5 mb-3 block rounded-2xl px-3 py-3 transition hover:bg-white/5" aria-label="Bodega Rivera, ir al inicio">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/logo-blanco.png" alt="Bodega Rivera · Tu Bodega de Confianza" className="mx-auto h-auto w-full max-w-[188px] drop-shadow-[0_6px_16px_rgba(0,0,0,0.35)]" />
      </Link>
      <div className="relative mx-5 mb-3 h-px bg-gradient-to-r from-transparent via-white/15 to-transparent" />
      <div className="barra-fina relative flex-1 space-y-5 overflow-y-auto px-3 pb-4">
        {MENU.map((s, i) => {
          const items = s.items.filter((it) => it.roles.includes(perfil.rol));
          if (items.length === 0) return null;
          return (
            <div key={i}>
              {s.titulo && <p className="mb-1.5 px-3 text-[10.5px] font-bold uppercase tracking-[0.14em] text-white/35">{s.titulo}</p>}
              <ul className="space-y-0.5">
                {items.map((it) => {
                  const activo = actual?.ruta === it.ruta;
                  return (
                    <li key={it.ruta}>
                      <Link href={it.ruta} aria-current={activo ? "page" : undefined}
                        className={cx(
                          "group relative flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition duration-200 xl:py-2",
                          activo
                            ? "bg-white text-marca-950 shadow-lg shadow-black/20"
                            : "text-white/70 hover:bg-white/[0.07] hover:text-white",
                        )}>
                        {activo && <span aria-hidden className="absolute -left-3 top-1/2 h-6 w-1.5 -translate-y-1/2 rounded-r-full bg-acento-500" />}
                        <span className={cx("grid size-8 shrink-0 place-items-center rounded-lg transition",
                          activo ? "bg-gradient-to-br from-acento-500 to-acento-700 text-white shadow-md shadow-acento-900/30" : "bg-white/[0.06] text-white/70 group-hover:bg-white/10 group-hover:text-white")}>
                          <it.icono className="size-[17px]" />
                        </span>
                        <span className={cx("transition-transform duration-200", !activo && "group-hover:translate-x-0.5")}>{it.etiqueta}</span>
                      </Link>
                    </li>
                  );
                })}
              </ul>
            </div>
          );
        })}
      </div>
      <div className="relative border-t border-white/10 p-3">
        <div className="flex items-center gap-3 rounded-xl bg-white/[0.06] px-2.5 py-2.5 ring-1 ring-white/10">
          <span className="grid size-9 shrink-0 place-items-center rounded-full bg-gradient-to-br from-acento-500 to-acento-700 text-xs font-bold text-white ring-2 ring-white/20">{iniciales(perfil.nombre)}</span>
          <div className="min-w-0 flex-1 leading-tight">
            <p className="truncate text-sm font-semibold text-white">{perfil.nombre}</p>
            <p className="truncate text-xs text-white/50">{NOMBRE_ROL[perfil.rol]}</p>
          </div>
          <button onClick={salir} title="Cerrar sesión" aria-label="Cerrar sesión" className="rounded-lg p-2 text-white/50 transition hover:bg-acento-600 hover:text-white">
            <LogOut className="size-4" />
          </button>
        </div>
      </div>
    </nav>
  );

  return (
    <SesionContext.Provider value={perfil}>
      <div className="flex min-h-screen">
        <aside className="no-imprimir fixed inset-y-0 left-0 z-30 hidden w-[17rem] shadow-2xl shadow-marca-950/20 xl:block">{menu}</aside>
        {menuAbierto && (
          <div className="fixed inset-0 z-40 xl:hidden">
            <div className="absolute inset-0 animate-desvanecer bg-marca-950/50 backdrop-blur-sm" onClick={() => setMenuAbierto(false)} />
            <aside className="absolute inset-y-0 left-0 w-72 max-w-[85vw] animate-[deslizar_0.3s_cubic-bezier(0.2,0.7,0.2,1)_backwards] shadow-2xl">
              <button onClick={() => setMenuAbierto(false)} aria-label="Cerrar menú" className="absolute right-3 top-4 z-10 rounded-lg p-1.5 text-white/60 hover:bg-white/10 hover:text-white"><X className="size-5" /></button>
              {menu}
            </aside>
          </div>
        )}
        <div className="flex min-w-0 flex-1 flex-col xl:pl-[17rem]">
          <header className="no-imprimir sticky top-0 z-20 border-b border-slate-200/70 bg-white/80 backdrop-blur-xl">
            <div className="flex h-14 items-center gap-3 px-3 sm:h-16 sm:px-5 xl:px-8">
              <button onClick={() => setMenuAbierto(true)} aria-label="Abrir menú" className="rounded-xl p-2.5 text-marca-900 transition hover:bg-marca-50 xl:hidden"><Menu className="size-5" /></button>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src="/carrito.png" alt="" className="h-5 w-auto sm:h-6 xl:hidden" />
              <div className="min-w-0 leading-tight">
                {seccionActual && <p className="hidden text-[11px] font-bold uppercase tracking-wider text-acento-600 sm:block">{seccionActual}</p>}
                <p className="truncate text-[15px] font-bold text-marca-950">{actual?.etiqueta ?? "Bodega Rivera"}</p>
              </div>
              <span className="ml-auto hidden items-center gap-2 rounded-full bg-marca-50 px-3 py-1.5 text-xs font-semibold text-marca-800 ring-1 ring-marca-100 first-letter:uppercase md:flex">
                <CalendarDays className="size-3.5" /> {hoyTexto.charAt(0).toUpperCase() + hoyTexto.slice(1)}
              </span>
              <div className="flex items-center gap-2.5 max-md:ml-auto">
                <div className="hidden text-right leading-tight sm:block">
                  <p className="text-sm font-semibold text-marca-950">{perfil.nombre.split(" ")[0]}</p>
                  <p className="text-[11px] text-slate-500">{NOMBRE_ROL[perfil.rol]}</p>
                </div>
                <span className="grid size-9 shrink-0 place-items-center rounded-full bg-gradient-to-br from-marca-700 to-marca-950 text-xs font-bold text-white ring-2 ring-white shadow-md shadow-marca-900/20">{iniciales(perfil.nombre)}</span>
              </div>
            </div>
            <div aria-hidden className="h-[3px] bg-gradient-to-r from-marca-900 via-marca-600 to-acento-600" />
          </header>
          <main key={ruta} className="mx-auto w-full max-w-[1400px] flex-1 animate-aparecer p-3 sm:p-5 xl:p-8">
            {permitido ? children : (
              <div className="mx-auto mt-16 max-w-md text-center">
                <span className="mx-auto grid size-16 place-items-center rounded-2xl bg-acento-50 text-acento-600 ring-1 ring-acento-100"><ShieldAlert className="size-8" /></span>
                <h1 className="mt-4 text-lg font-bold text-marca-950">Esta sección no está disponible para tu rol</h1>
                <p className="mt-1 text-sm text-slate-500">Si necesitas acceso, habla con la administradora.</p>
                <Link href="/inicio" className="mt-5 inline-block"><Boton>Volver al inicio</Boton></Link>
              </div>
            )}
          </main>
          <footer className="no-imprimir px-8 pb-6 text-center text-xs text-slate-400">Bodega Rivera · Tu Bodega de Confianza</footer>
        </div>
      </div>
    </SesionContext.Provider>
  );
}
