"use client";

import { useCallback, useEffect, useState } from "react";
import { Pencil, UserPlus, Users } from "lucide-react";
import { api } from "@/lib/api";
import type { Cliente } from "@/lib/tipos";
import { NuevoCliente } from "@/components/pedidos";
import { Aviso, Boton, Buscador, Cargando, Encabezado, Tabla, Tarjeta, Td, Vacio } from "@/components/ui";

export default function Clientes() {
  const [clientes, setClientes] = useState<Cliente[] | null>(null);
  const [q, setQ] = useState("");
  const [nuevo, setNuevo] = useState(false);
  const [editando, setEditando] = useState<Cliente | null>(null);
  const [error, setError] = useState("");

  const cargar = useCallback(async () => {
    try { setClientes(await api<Cliente[]>(`/clientes${q ? `?q=${encodeURIComponent(q)}` : ""}`)); }
    catch (e) { setError((e as Error).message); }
  }, [q]);
  useEffect(() => { const t = setTimeout(cargar, 250); return () => clearTimeout(t); }, [cargar]);

  return (
    <>
      <Encabezado titulo="Clientes" descripcion="Clientes frecuentes y con RTN para facturar."
        acciones={<Boton icono={<UserPlus className="size-4" />} onClick={() => setNuevo(true)}>Nuevo cliente</Boton>} />
      {error && <Aviso>{error}</Aviso>}
      <Tarjeta sinPadding>
        <div className="border-b border-slate-100 p-4"><Buscador valor={q} onCambio={setQ} placeholder="Buscar por nombre, teléfono o RTN" className="max-w-md" /></div>
        {!clientes ? <Cargando /> : (
          <Tabla columnas={["Nombre", "Teléfono", "RTN", "Pedidos", ""]}
            vacio={clientes.length === 0 && <Vacio icono={<Users />} titulo="No hay clientes registrados" />}>
            {clientes.map((c) => (
              <tr key={c.id} className="hover:bg-slate-50">
                <Td className="font-medium">{c.nombre}</Td>
                <Td className="text-slate-600">{c.telefono ?? "—"}</Td>
                <Td className="text-slate-600">{c.rtn ?? "—"}</Td>
                <Td className="tabular">{c.pedidos?.[0]?.count ?? 0}</Td>
                <Td className="text-right"><Boton tamano="sm" variante="fantasma" icono={<Pencil className="size-3.5" />} onClick={() => setEditando(c)}>Editar</Boton></Td>
              </tr>
            ))}
          </Tabla>
        )}
      </Tarjeta>
      <NuevoCliente abierto={nuevo || !!editando} cliente={editando} onCerrar={() => { setNuevo(false); setEditando(null); }} onCreado={() => cargar()} />
    </>
  );
}
