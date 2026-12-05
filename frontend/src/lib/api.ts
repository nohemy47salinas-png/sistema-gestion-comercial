import { supabase } from "./supabase";

const API_CONFIGURADA = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:3001";

/**
 * Dirección del backend. Si el sistema se abre desde otra computadora o tablet de la
 * misma red (ej. http://192.168.1.96:3000), "localhost" sería la propia tablet,
 * así que se usa la misma dirección de la página con el puerto del backend.
 */
function urlApi(): string {
  if (typeof window === "undefined") return API_CONFIGURADA;
  const configurada = new URL(API_CONFIGURADA);
  const local = ["localhost", "127.0.0.1"];
  if (local.includes(configurada.hostname) && !local.includes(window.location.hostname)) {
    return `${window.location.protocol}//${window.location.hostname}:${configurada.port || "3001"}`;
  }
  return API_CONFIGURADA;
}

/** Llama al backend (NestJS) enviando el token del usuario conectado. */
export async function api<T>(ruta: string, opciones: RequestInit = {}): Promise<T> {
  const { data } = await supabase.auth.getSession();
  const token = data.session?.access_token;
  let res: Response;
  try {
    res = await fetch(`${urlApi()}${ruta}`, {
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
