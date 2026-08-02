"use client";

// Nivel de intensidad visual "Nocturno Urbano" por página (elevación de
// diseño sitewide): home mantiene grano/ticker/pulso, el resto de la app
// se apaga en distintos grados. Ver app/globals.css para las reglas que
// consumen data-intensity en <body>.
//
// No renderiza nada: usePathname necesita colgar de un descendiente normal
// del árbol de React (el contexto de router de Next se inyecta como hijo de
// <body>, no como envoltorio), así que el atributo se setea imperativamente
// sobre document.body en vez de que este componente sea <body>.
import { useLayoutEffect } from "react";
import { usePathname } from "@/i18n/navigation";

export type Intensity = "full" | "accent" | "zero";

// Formularios y configuración: sin grano, sin glow, sin animación.
const ZERO_ROUTES = [
  "/eventos/nuevo",
  "/grupos/nuevo",
  "/actividades/nueva",
  "/perfil",
  "/notificaciones",
  "/login",
  "/registro",
  "/contacto",
];

// Navegación y contenido: sin grano, sin loops, glow como sombra estática.
const ACCENT_ROUTES = [
  "/eventos",
  "/grupos",
  "/spots",
  "/actividades",
  "/u",
  "/about",
  "/retos",
  "/buddies",
  "/bienvenida",
];

function matchesRoute(pathname: string, route: string) {
  return pathname === route || pathname.startsWith(`${route}/`);
}

function getIntensity(pathname: string): Intensity {
  if (pathname === "/") return "full";
  // /eventos/[id]/editar es un formulario: mismo nivel que /eventos/nuevo.
  if (/^\/eventos\/[^/]+\/editar$/.test(pathname)) return "zero";
  if (ZERO_ROUTES.some((route) => matchesRoute(pathname, route))) return "zero";
  if (ACCENT_ROUTES.some((route) => matchesRoute(pathname, route))) return "accent";
  return "accent";
}

export function IntensityShell() {
  const pathname = usePathname();
  const intensity = getIntensity(pathname);

  useLayoutEffect(() => {
    document.body.dataset.intensity = intensity;
  }, [intensity]);

  return null;
}
