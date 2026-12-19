// Archivo: app/manifest.ts
// Web App Manifest: permite instalar WeRoll en la pantalla de inicio del
// móvil (Android: "Instalar app"; iOS: Compartir → "Añadir a pantalla de
// inicio") y abrirla a pantalla completa, sin barra del navegador. En iOS
// es además requisito para poder recibir notificaciones push (iOS 16.4+).
import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    id: "/",
    name: "WeRoll",
    short_name: "WeRoll",
    description: "Randonnées, spots y buddies para patinar en comunidad.",
    start_url: "/?source=pwa",
    scope: "/",
    display: "standalone",
    orientation: "portrait",
    background_color: "#09090b",
    theme_color: "#09090b",
    lang: "es",
    categories: ["sports", "social", "lifestyle"],
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/icons/icon-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
    shortcuts: [
      { name: "Randonnées", url: "/eventos", icons: [{ src: "/icons/icon-192.png", sizes: "192x192" }] },
      { name: "Spots", url: "/spots", icons: [{ src: "/icons/icon-192.png", sizes: "192x192" }] },
      { name: "Notificaciones", url: "/notificaciones", icons: [{ src: "/icons/icon-192.png", sizes: "192x192" }] },
    ],
  };
}
