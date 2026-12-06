"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowRight, BarChart3, Boxes, Eye, EyeOff, LockKeyhole, Mail, ShieldCheck, ShoppingCart, Wallet } from "lucide-react";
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
  const [verClave, setVerClave] = useState(false);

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
    <main className="grid min-h-screen lg:grid-cols-[1.1fr_1fr]">
      <section className="relative hidden overflow-hidden bg-gradient-to-br from-marca-800 via-marca-900 to-[#06122b] p-12 text-white lg:flex lg:flex-col lg:justify-between">
        <div aria-hidden className="trama-puntos absolute inset-0" />
        <span aria-hidden className="pointer-events-none absolute -right-24 -top-24 size-[26rem] rounded-full bg-marca-500/25 blur-3xl" />
        <span aria-hidden className="pointer-events-none absolute -bottom-32 -left-20 size-[28rem] rounded-full bg-acento-600/20 blur-3xl" />
        {/* Líneas de velocidad, como las del carrito del logo */}
        <div aria-hidden className="pointer-events-none absolute right-0 top-1/2 flex -translate-y-1/2 flex-col items-end gap-4 opacity-25">
          <span className="h-2 w-40 rounded-full bg-acento-500" /><span className="h-2 w-64 rounded-full bg-acento-500" /><span className="h-2 w-28 rounded-full bg-acento-500" />
        </div>

        <p className="relative inline-flex w-fit items-center gap-2 rounded-full bg-white/10 px-3 py-1.5 text-xs font-semibold text-white/80 ring-1 ring-white/15">
          <ShieldCheck className="size-3.5 text-acento-300" /> Sistema de gestión comercial
        </p>

        <div className="relative animate-aparecer">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/logo-blanco.png" alt="Bodega Rivera · Tu Bodega de Confianza" className="w-full max-w-md drop-shadow-[0_12px_30px_rgba(0,0,0,0.35)]" />
          <h1 className="mt-10 max-w-md text-3xl font-extrabold leading-tight tracking-tight xl:text-4xl">Tu bodega, ordenada en un solo lugar.</h1>
          <p className="mt-3 max-w-md text-white/70">Pedidos, cobros, cierre de caja, inventario, compras, personal y reportes, con permisos por rol.</p>
          <ul className="escalonado mt-8 grid max-w-md grid-cols-2 gap-3 text-sm">
            {[["Punto de venta", ShoppingCart], ["Cierre de caja", Wallet], ["Inventario al día", Boxes], ["Reportes de ganancia", BarChart3]].map(([t, Icono]) => {
              const I = Icono as typeof Boxes;
              return (
                <li key={t as string} className="flex items-center gap-2.5 rounded-xl bg-white/[0.07] px-3 py-2.5 font-medium ring-1 ring-white/10 backdrop-blur transition hover:bg-white/[0.12]">
                  <span className="grid size-7 place-items-center rounded-lg bg-gradient-to-br from-acento-500 to-acento-700"><I className="size-4" /></span> {t as string}
                </li>
              );
            })}
          </ul>
        </div>
        <p className="relative text-xs text-white/45">Bodega Rivera · Tu Bodega de Confianza</p>
      </section>

      <section className="relative flex items-center justify-center overflow-hidden p-6 sm:p-12">
        <span aria-hidden className="pointer-events-none absolute -right-32 -top-32 size-80 rounded-full bg-marca-200/40 blur-3xl lg:hidden" />
        <form onSubmit={entrar} className="relative w-full max-w-sm animate-emerger">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/logo-color.png" alt="Bodega Rivera · Tu Bodega de Confianza" className="mx-auto mb-8 w-56 lg:hidden" />
          <div className="rounded-3xl border border-slate-200/70 bg-white/90 p-6 shadow-elevada backdrop-blur sm:p-8">
            <span className="grid size-12 place-items-center rounded-2xl bg-gradient-to-br from-marca-700 to-marca-950 shadow-lg shadow-marca-900/30">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src="/carrito-blanco.png" alt="" className="w-8" />
            </span>
            <h2 className="mt-5 text-2xl font-extrabold tracking-tight text-marca-950">¡Hola de nuevo!</h2>
            <p className="mt-1 text-sm text-slate-500">Entra con el correo y la contraseña que te dio la administradora.</p>
            <div className="mt-7 space-y-4">
              <Campo etiqueta="Correo">
                <div className="relative">
                  <Mail className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-marca-400" />
                  <Entrada type="email" required autoComplete="email" value={correo} onChange={(e) => setCorreo(e.target.value)} placeholder="nombre@correo.com" className="pl-10" />
                </div>
              </Campo>
              <Campo etiqueta="Contraseña">
                <div className="relative">
                  <LockKeyhole className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-marca-400" />
                  <Entrada type={verClave ? "text" : "password"} required autoComplete="current-password" value={clave} onChange={(e) => setClave(e.target.value)} placeholder="••••••••" className="px-10" />
                  <button type="button" onClick={() => setVerClave(!verClave)} aria-label={verClave ? "Ocultar contraseña" : "Mostrar contraseña"}
                    className="absolute right-1.5 top-1/2 -translate-y-1/2 rounded-lg p-2 text-slate-400 transition hover:bg-marca-50 hover:text-marca-700">
                    {verClave ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
                  </button>
                </div>
              </Campo>
              {error && <Aviso>{error}</Aviso>}
              <Boton type="submit" cargando={cargando} tamano="lg" className="w-full" icono={!cargando && <ArrowRight className="order-last size-5" />}>
                {cargando ? "Entrando…" : "Entrar al sistema"}
              </Boton>
            </div>
          </div>
          <p className="mt-6 text-center text-xs text-slate-400">¿Olvidaste tu contraseña? Pídele a la administradora que la cambie.</p>
        </form>
      </section>
    </main>
  );
}
