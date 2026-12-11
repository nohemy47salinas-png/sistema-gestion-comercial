import type { Metadata, Viewport } from "next";
import { Sora, Geist_Mono } from "next/font/google";
import "./globals.css";

const sora = Sora({ variable: "--font-sora", subsets: ["latin"] });
const geistMono = Geist_Mono({ variable: "--font-geist-mono", subsets: ["latin"] });

export const metadata: Metadata = {
  title: "Bodega Rivera · Gestión comercial",
  description: "Sistema de gestión comercial de Bodega Rivera. Tu Bodega de Confianza.",
};

export const viewport: Viewport = { themeColor: "#0f2a5f" };

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="es" className={`${sora.variable} ${geistMono.variable} h-full antialiased`}>
      <body className="min-h-full text-slate-900">{children}</body>
    </html>
  );
}
