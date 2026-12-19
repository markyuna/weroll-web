// Archivo: components/pwa/service-worker-register.tsx
// Registra public/sw.js en cuanto carga la página (necesario para instalar
// la app y para recibir push). No pinta nada.
"use client";

import { useEffect } from "react";
import { registerServiceWorker } from "./pwa-client";

export function ServiceWorkerRegister() {
  useEffect(() => {
    // En desarrollo el SW interfiere con el hot reload salvo que se pruebe
    // a propósito (NEXT_PUBLIC_ENABLE_SW_IN_DEV=1).
    if (process.env.NODE_ENV !== "production" && process.env.NEXT_PUBLIC_ENABLE_SW_IN_DEV !== "1") return;
    registerServiceWorker();
  }, []);
  return null;
}
