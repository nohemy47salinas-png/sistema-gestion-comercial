import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Permite abrir el sistema desde la tablet o el celular en la misma red (ej. http://192.168.1.96:3000)
  allowedDevOrigins: ["192.168.*.*", "10.*.*.*", "172.*.*.*"],
  devIndicators: false,
  cacheComponents: true,
  partialPrefetching: true,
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
