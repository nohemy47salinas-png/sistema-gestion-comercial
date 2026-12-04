"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { supabase } from "@/lib/supabase";
import { api } from "@/lib/api";

interface Producto {
  id: number;
  nombre: string;
  precio_individual: number;
  precio_mayor: number;
  cantidad_minima_mayor: number;
  existencias: { cantidad: number } | null;
}

export default function Productos() {
  const router = useRouter();
  const [productos, setProductos] = useState<Producto[]>([]);
  const [error, setError] = useState("");
  const [form, setForm] = useState({ nombre: "", precio_individual: "", precio_mayor: "" });

  const cargar = useCallback(async () => {
    try {
      setProductos(await api<Producto[]>("/productos"));
    } catch (e) {
      setError((e as Error).message);
    }
  }, []);

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => {
      if (!data.session) router.replace("/login");
      else cargar();
    });
  }, [router, cargar]);

  async function guardar(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    try {
      await api("/productos", {
        method: "POST",
        body: JSON.stringify({
          nombre: form.nombre,
          precio_individual: Number(form.precio_individual),
          precio_mayor: Number(form.precio_mayor),
        }),
      });
      setForm({ nombre: "", precio_individual: "", precio_mayor: "" });
      cargar();
    } catch (e) {
      setError((e as Error).message);
    }
  }

  async function salir() {
    await supabase.auth.signOut();
    router.replace("/login");
  }

  return (
    <main className="mx-auto w-full max-w-4xl space-y-6 p-6">
      <header className="flex items-center justify-between">
        <h1 className="text-2xl font-semibold">Productos y precios</h1>
        <button onClick={salir} className="text-sm text-slate-600 hover:underline">Cerrar sesión</button>
      </header>

      <form onSubmit={guardar} className="grid gap-3 rounded-xl bg-white p-4 shadow sm:grid-cols-4">
        <input required placeholder="Nombre" value={form.nombre}
          onChange={(e) => setForm({ ...form, nombre: e.target.value })}
          className="rounded-lg border border-slate-300 px-3 py-2" />
        <input required type="number" step="0.01" min="0.01" placeholder="Precio individual"
          value={form.precio_individual}
          onChange={(e) => setForm({ ...form, precio_individual: e.target.value })}
          className="rounded-lg border border-slate-300 px-3 py-2" />
        <input required type="number" step="0.01" min="0.01" placeholder="Precio por mayor"
          value={form.precio_mayor}
          onChange={(e) => setForm({ ...form, precio_mayor: e.target.value })}
          className="rounded-lg border border-slate-300 px-3 py-2" />
        <button className="rounded-lg bg-emerald-600 py-2 font-medium text-white hover:bg-emerald-700">
          Agregar
        </button>
      </form>

      {error && <p className="text-sm text-red-600">{error}</p>}

      <table className="w-full overflow-hidden rounded-xl bg-white text-left shadow">
        <thead className="bg-slate-100 text-sm text-slate-600">
          <tr>
            <th className="p-3">Producto</th>
            <th className="p-3">Precio individual</th>
            <th className="p-3">Precio por mayor</th>
            <th className="p-3">Existencias</th>
          </tr>
        </thead>
        <tbody>
          {productos.map((p) => (
            <tr key={p.id} className="border-t border-slate-100">
              <td className="p-3">{p.nombre}</td>
              <td className="p-3">L {Number(p.precio_individual).toFixed(2)}</td>
              <td className="p-3">
                L {Number(p.precio_mayor).toFixed(2)}
                <span className="text-xs text-slate-500"> (desde {p.cantidad_minima_mayor})</span>
              </td>
              <td className="p-3">{p.existencias?.cantidad ?? 0}</td>
            </tr>
          ))}
          {productos.length === 0 && (
            <tr><td colSpan={4} className="p-6 text-center text-slate-500">Aún no hay productos</td></tr>
          )}
        </tbody>
      </table>
    </main>
  );
}
