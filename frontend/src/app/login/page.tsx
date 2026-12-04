"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { supabase } from "@/lib/supabase";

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
    const { error } = await supabase.auth.signInWithPassword({ email: correo, password: clave });
    setCargando(false);
    if (error) return setError("Correo o contraseña incorrectos");
    router.push("/productos");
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
