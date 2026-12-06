import type { NextConfig } from "next";

// Cabeceras de seguridad para todas las páginas: no se puede meter el sistema dentro de
// otra página (evita engaños de "clic"), el navegador no adivina tipos de archivo y no se
// envía la dirección completa a otros sitios.
const cabecerasSeguridad = [
  { key: "Content-Security-Policy", value: "frame-ancestors 'none'; object-src 'none'; base-uri 'self'; form-action 'self'" },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(), payment=()" },
];

const nextConfig: NextConfig = {
  poweredByHeader: false,
  async headers() {
    return [{ source: "/:path*", headers: cabecerasSeguridad }];
  },
  // Permite abrir el sistema desde la tablet o el celular en la misma red (ej. http://192.168.1.96:3000)
  allowedDevOrigins: ["192.168.*.*", "10.*.*.*", "172.*.*.*"],
  devIndicators: false,
  cacheComponents: true,
  partialPrefetching: true,
  // Las pantallas cargan sus datos en el navegador, así que no aplica la revisión de
  // "navegación instantánea": solo se revisan las pantallas que la pidan con `instant`.
  // Sin esto, el modo de desarrollo marca un error en cada pantalla.
  experimental: { instantInsights: { validationLevel: "manual-warning" } },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
