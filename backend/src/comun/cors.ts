/** Equipos de la red local (tablet, celular) que abren el sistema en el puerto 3000. */
const RED_LOCAL = /^https?:\/\/(localhost|127\.0\.0\.1|192\.168\.\d+\.\d+|10\.\d+\.\d+\.\d+|172\.(1[6-9]|2\d|3[01])\.\d+\.\d+):3000$/;

/**
 * Orígenes que pueden llamar a la API.
 * FRONTEND_URL acepta varias direcciones separadas por coma (por ejemplo, el dominio publicado).
 * En producción la red local solo se permite si se pide expresamente.
 */
export function origenesPermitidos(frontendUrl: string | undefined, redLocal: boolean): (string | RegExp)[] {
  const lista: (string | RegExp)[] = (frontendUrl ?? 'http://localhost:3000')
    .split(',').map((u) => u.trim().replace(/\/+$/, '')).filter(Boolean);
  if (redLocal) lista.push(RED_LOCAL);
  return lista;
}
