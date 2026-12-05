"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { LogOut, Menu, Store, ShieldAlert, X } from "lucide-react";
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

  const menu = (
    <nav className="flex h-full flex-col">
      <div className="flex items-center gap-3 px-5 py-5">
        <span className="grid size-10 place-items-center rounded-xl bg-gradient-to-br from-emerald-500 to-teal-600 text-white shadow-md shadow-emerald-900/20">
          <Store className="size-5" />
        </span>
        <div className="leading-tight">
          <p className="font-semibold text-slate-900">Bodega Rivera</p>
          <p className="text-xs text-slate-500">Gestión comercial</p>
        </div>
      </div>
      <div className="flex-1 space-y-5 overflow-y-auto px-3 pb-4">
        {MENU.map((s, i) => {
          const items = s.items.filter((it) => it.roles.includes(perfil.rol));
          if (items.length === 0) return null;
          return (
            <div key={i}>
              {s.titulo && <p className="mb-1.5 px-3 text-[11px] font-semibold uppercase tracking-wider text-slate-400">{s.titulo}</p>}
              <ul className="space-y-0.5">
                {items.map((it) => {
                  const activo = actual?.ruta === it.ruta;
                  return (
                    <li key={it.ruta}>
                      <Link href={it.ruta}
                        className={cx(
                          "flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition xl:py-2",
                          activo ? "bg-emerald-50 text-emerald-700" : "text-slate-600 hover:bg-slate-100 hover:text-slate-900",
                        )}>
                        <it.icono className={cx("size-[18px]", activo ? "text-emerald-600" : "text-slate-400")} />
                        {it.etiqueta}
                      </Link>
                    </li>
                  );
                })}
              </ul>
            </div>
          );
        })}
      </div>
      <div className="border-t border-slate-200 p-3">
        <div className="flex items-center gap-3 rounded-lg px-2 py-2">
          <span className="grid size-9 shrink-0 place-items-center rounded-full bg-slate-800 text-xs font-semibold text-white">{iniciales(perfil.nombre)}</span>
          <div className="min-w-0 flex-1 leading-tight">
            <p className="truncate text-sm font-medium text-slate-800">{perfil.nombre}</p>
            <p className="truncate text-xs text-slate-500">{NOMBRE_ROL[perfil.rol]}</p>
          </div>
          <button onClick={salir} title="Cerrar sesión" className="rounded-lg p-2 text-slate-400 hover:bg-slate-100 hover:text-slate-700">
            <LogOut className="size-4" />
          </button>
        </div>
      </div>
    </nav>
  );

  return (
    <SesionContext.Provider value={perfil}>
      <div className="flex min-h-screen">
        <aside className="no-imprimir fixed inset-y-0 left-0 z-30 hidden w-64 border-r border-slate-200 bg-white xl:block">{menu}</aside>
        {menuAbierto && (
          <div className="fixed inset-0 z-40 xl:hidden">
            <div className="absolute inset-0 bg-slate-900/40" onClick={() => setMenuAbierto(false)} />
            <aside className="absolute inset-y-0 left-0 w-72 max-w-[85vw] bg-white shadow-xl">
              <button onClick={() => setMenuAbierto(false)} className="absolute right-3 top-5 p-1 text-slate-400"><X className="size-5" /></button>
              {menu}
            </aside>
          </div>
        )}
        <div className="flex min-w-0 flex-1 flex-col xl:pl-64">
          <header className="no-imprimir sticky top-0 z-20 flex h-14 items-center gap-3 border-b border-slate-200 bg-white/90 px-3 backdrop-blur sm:px-4 xl:hidden">
            <button onClick={() => setMenuAbierto(true)} aria-label="Abrir menú" className="rounded-lg p-2.5 text-slate-600 hover:bg-slate-100"><Menu className="size-5" /></button>
            <span className="truncate font-semibold">{actual?.etiqueta ?? "Bodega Rivera"}</span>
            <span className="ml-auto hidden text-xs text-slate-500 sm:block">{perfil.nombre.split(" ")[0]} · {NOMBRE_ROL[perfil.rol]}</span>
            <span className="grid size-8 shrink-0 place-items-center rounded-full bg-slate-800 text-[11px] font-semibold text-white max-sm:ml-auto">{iniciales(perfil.nombre)}</span>
          </header>
          <main className="mx-auto w-full max-w-[1400px] flex-1 p-3 sm:p-5 xl:p-8">
            {permitido ? children : (
              <div className="mx-auto mt-16 max-w-md text-center">
                <ShieldAlert className="mx-auto size-10 text-slate-400" />
                <h1 className="mt-3 text-lg font-semibold">Esta sección no está disponible para tu rol</h1>
                <p className="mt-1 text-sm text-slate-500">Si necesitas acceso, habla con la administradora.</p>
                <Link href="/inicio" className="mt-4 inline-block text-sm font-medium text-emerald-700 hover:underline">Volver al inicio</Link>
              </div>
            )}
          </main>
        </div>
      </div>
    </SesionContext.Provider>
  );
}
