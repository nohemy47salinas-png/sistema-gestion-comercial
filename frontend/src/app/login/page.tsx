"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { CheckCircle2, Store } from "lucide-react";
import { supabase } from "@/lib/supabase";
import { Aviso, Boton, Campo, Entrada } from "@/components/ui";

const SIN_CONEXION =
  "No se pudo conectar con Supabase. Revisa tu internet y el archivo frontend/.env.local " +
  "(NEXT_PUBLIC_SUPABASE_URL y NEXT_PUBLIC_SUPABASE_ANON_KEY), y vuelve a ejecutar npm run dev.";

/** Traduce el error de Supabase a un mensaje claro en español. */
function mensajeDeError(error: { message?: string; status?: number; code?: string; name?: string }) {
  const texto = (error.message ?? "").toLowerCase();
  if (error.code === "invalid_credentials" || texto.includes("invalid login credentials"))
    return "Correo o contraseña incorrectos";
  if (error.code === "email_not_confirmed" || texto.includes("email not confirmed"))
    return "Tu correo todavía no está confirmado en Supabase";
  if (texto.includes("invalid api key") || texto.includes("no api key"))
    return "La clave de Supabase no es válida. Revisa NEXT_PUBLIC_SUPABASE_ANON_KEY en frontend/.env.local";
  if (error.name === "AuthRetryableFetchError" || !error.status || texto.includes("fetch"))
    return SIN_CONEXION;
  return `No se pudo iniciar sesión: ${error.message ?? "error desconocido"}`;
}

export default function Login() {
  const router = useRouter();
  const [correo, setCorreo] = useState("");
  const [clave, setClave] = useState("");
  const [error, setError] = useState("");
  const [cargando, setCargando] = useState(false);

  async function entrar(e: React.FormEvent) {
    e.preventDefault();
    setCargando(true);
    setError("");
    try {
      const { error } = await supabase.auth.signInWithPassword({ email: correo.trim(), password: clave });
      if (error) {
        console.error("Error al iniciar sesión:", error);
        return setError(mensajeDeError(error));
      }
      router.push("/inicio");
    } catch (e) {
      console.error("Error al iniciar sesión:", e);
      setError(SIN_CONEXION);
    } finally {
      setCargando(false);
    }
  }

  return (
    <main className="grid min-h-screen lg:grid-cols-2">
      <section className="relative hidden overflow-hidden bg-gradient-to-br from-emerald-600 via-emerald-700 to-teal-800 p-12 text-white lg:flex lg:flex-col lg:justify-between">
        <div className="flex items-center gap-3">
          <span className="grid size-11 place-items-center rounded-xl bg-white/15 ring-1 ring-white/25"><Store className="size-6" /></span>
          <span className="text-lg font-semibold">Bodega Rivera</span>
        </div>
        <div>
          <h1 className="max-w-md text-4xl font-semibold leading-tight tracking-tight">Tu bodega, ordenada en un solo lugar.</h1>
          <p className="mt-4 max-w-md text-emerald-50/90">Pedidos, cobros, cierre de caja, inventario, compras, personal y reportes, con permisos por rol.</p>
          <ul className="mt-8 grid max-w-md grid-cols-2 gap-3 text-sm">
            {["Punto de venta", "Cierre de caja", "Inventario al día", "Reportes de ganancia"].map((t) => (
              <li key={t} className="flex items-center gap-2 rounded-lg bg-white/10 px-3 py-2 ring-1 ring-white/15">
                <CheckCircle2 className="size-4 text-emerald-200" /> {t}
              </li>
            ))}
          </ul>
        </div>
        <p className="text-xs text-emerald-100/70">Sistema de gestión comercial</p>
        <div className="pointer-events-none absolute -right-24 -top-24 size-96 rounded-full bg-white/5" />
        <div className="pointer-events-none absolute -bottom-32 -left-20 size-[28rem] rounded-full bg-teal-400/10" />
      </section>

      <section className="flex items-center justify-center bg-white p-6 sm:p-12">
        <form onSubmit={entrar} className="w-full max-w-sm">
          <div className="mb-8 flex items-center gap-3 lg:hidden">
            <span className="grid size-10 place-items-center rounded-xl bg-emerald-600 text-white"><Store className="size-5" /></span>
            <span className="text-lg font-semibold">Bodega Rivera</span>
          </div>
          <h2 className="text-2xl font-semibold tracking-tight">Iniciar sesión</h2>
          <p className="mt-1 text-sm text-slate-500">Entra con el correo y la contraseña que te dio la administradora.</p>
          <div className="mt-8 space-y-4">
            <Campo etiqueta="Correo">
              <Entrada type="email" required autoComplete="email" value={correo} onChange={(e) => setCorreo(e.target.value)} placeholder="nombre@correo.com" />
            </Campo>
            <Campo etiqueta="Contraseña">
              <Entrada type="password" required autoComplete="current-password" value={clave} onChange={(e) => setClave(e.target.value)} placeholder="••••••••" />
            </Campo>
            {error && <Aviso>{error}</Aviso>}
            <Boton type="submit" cargando={cargando} tamano="lg" className="w-full">
              {cargando ? "Entrando…" : "Entrar"}
            </Boton>
          </div>
        </form>
      </section>
    </main>
  );
}
