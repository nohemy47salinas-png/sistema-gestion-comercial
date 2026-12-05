import { supabase } from "./supabase";

const API_URL = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:3001";

/** Llama al backend (NestJS) enviando el token del usuario conectado. */
export async function api<T>(ruta: string, opciones: RequestInit = {}): Promise<T> {
  const { data } = await supabase.auth.getSession();
  const token = data.session?.access_token;
  let res: Response;
  try {
    res = await fetch(`${API_URL}${ruta}`, {
      ...opciones,
      headers: {
        "Content-Type": "application/json",
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
        ...opciones.headers,
      },
    });
  } catch {
    throw new Error(
      "No se pudo conectar con el backend. Revisa que la ventana del backend esté abierta (npm run start:dev).",
    );
  }
  const cuerpo = await res.json().catch(() => null);
  if (res.status === 401 && typeof window !== "undefined") {
    await supabase.auth.signOut();
    window.location.assign("/login"); // eslint-disable-line @next/next/no-location-assign-relative-destination
  }
  if (!res.ok) {
    const m = cuerpo?.message;
    throw new Error(Array.isArray(m) ? m.join(". ") : m ?? `Error ${res.status}`);
  }
  return cuerpo as T;
}

export const enviar = <T,>(ruta: string, cuerpo: unknown, metodo = "POST") =>
  api<T>(ruta, { method: metodo, body: JSON.stringify(cuerpo) });
