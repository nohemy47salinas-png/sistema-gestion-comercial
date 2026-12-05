"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { supabase } from "@/lib/supabase";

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
      router.push("/productos");
    } catch (e) {
      console.error("Error al iniciar sesión:", e);
      setError(SIN_CONEXION);
    } finally {
      setCargando(false);
    }
  }

  return (
    <main className="flex flex-1 items-center justify-center p-6">
      <form onSubmit={entrar} className="w-full max-w-sm space-y-4 rounded-xl bg-white p-8 shadow">
        <h1 className="text-2xl font-semibold">Bodega Rivera</h1>
        <p className="text-sm text-slate-500">Inicia sesión con tu usuario</p>
        <label className="block">
          <span className="text-sm font-medium">Correo</span>
          <input type="email" required value={correo} onChange={(e) => setCorreo(e.target.value)}
            className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2" />
        </label>
        <label className="block">
          <span className="text-sm font-medium">Contraseña</span>
          <input type="password" required value={clave} onChange={(e) => setClave(e.target.value)}
            className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2" />
        </label>
        {error && <p className="text-sm text-red-600">{error}</p>}
        <button disabled={cargando}
          className="w-full rounded-lg bg-emerald-600 py-2 font-medium text-white hover:bg-emerald-700 disabled:opacity-50">
          {cargando ? "Entrando..." : "Entrar"}
        </button>
      </form>
    </main>
  );
}
