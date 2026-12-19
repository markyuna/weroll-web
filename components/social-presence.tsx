// Archivo: components/social-presence.tsx
// Client component invisible, montado en el header para usuarios con
// sesión. Hace dos cosas mientras la web está abierta:
//   1. Presencia: latido (rpc heartbeat) cada HEARTBEAT_INTERVAL_MS con la
//      pestaña visible; go_offline al ocultarla o cerrarla.
//   2. Ubicación: si el usuario comparte su ubicación con sus buddies,
//      sigue el GPS (watchPosition) y sube la posición exacta a
//      friend_locations, como mucho cada 10 s y solo si se movió >15 m (o
//      cada minuto aunque esté parado, para que no se vea "desactualizada").
// El botón de compartir/ocultar (LocationShareToggle) avisa con el evento
// de ventana SHARE_LOCATION_EVENT para que el cambio sea inmediato.
"use client";

import { useEffect, useMemo, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { haversineDistanceKm } from "@/lib/geo";
import { HEARTBEAT_INTERVAL_MS } from "@/lib/social";

export const SHARE_LOCATION_EVENT = "weroll:share-location";

const MIN_UPLOAD_INTERVAL_MS = 10_000;
const KEEPALIVE_UPLOAD_MS = 60_000;
const MIN_MOVE_M = 15;

export function SocialPresence({ userId, shareLocation }: { userId: string; shareLocation: boolean }) {
  const supabase = useMemo(() => createClient(), []);
  // El header (Server Component) vuelve a pasar el valor guardado tras un
  // router.refresh(); el evento cubre el instante entre medias. El valor del
  // evento solo manda mientras la prop no haya cambiado desde entonces.
  const [override, setOverride] = useState<{ value: boolean; base: boolean } | null>(null);
  const sharing = override && override.base === shareLocation ? override.value : shareLocation;

  useEffect(() => {
    function handle(e: Event) {
      setOverride({ value: Boolean((e as CustomEvent<boolean>).detail), base: shareLocation });
    }
    window.addEventListener(SHARE_LOCATION_EVENT, handle);
    return () => window.removeEventListener(SHARE_LOCATION_EVENT, handle);
  }, [shareLocation]);

  // 1. Presencia
  useEffect(() => {
    function beat() {
      if (document.visibilityState !== "visible") return;
      // Los builders de supabase-js son perezosos: sin then() no se envían.
      supabase.rpc("heartbeat").then(() => undefined);
    }
    function offline() {
      supabase.rpc("go_offline").then(() => undefined);
    }
    function handleVisibility() {
      if (document.visibilityState === "visible") beat();
      else offline();
    }

    beat();
    const timer = setInterval(beat, HEARTBEAT_INTERVAL_MS);
    document.addEventListener("visibilitychange", handleVisibility);
    window.addEventListener("pagehide", offline);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", handleVisibility);
      window.removeEventListener("pagehide", offline);
    };
  }, [supabase]);

  // 2. Ubicación en directo
  useEffect(() => {
    if (!sharing || typeof navigator === "undefined" || !("geolocation" in navigator)) return;

    let last: { lat: number; lng: number; at: number } | null = null;
    let uploading = false;

    async function handlePosition(position: GeolocationPosition) {
      const { latitude, longitude, accuracy } = position.coords;
      const now = Date.now();
      if (last) {
        const elapsed = now - last.at;
        const movedM = haversineDistanceKm([last.lat, last.lng], [latitude, longitude]) * 1000;
        if (elapsed < MIN_UPLOAD_INTERVAL_MS) return;
        if (movedM < MIN_MOVE_M && elapsed < KEEPALIVE_UPLOAD_MS) return;
      }
      if (uploading) return;
      uploading = true;
      const { error } = await supabase.from("friend_locations").upsert(
        {
          user_id: userId,
          latitude,
          longitude,
          accuracy_m: Number.isFinite(accuracy) ? Math.round(accuracy) : null,
        },
        { onConflict: "user_id" }
      );
      uploading = false;
      if (!error) last = { lat: latitude, lng: longitude, at: now };
    }
    // Permiso denegado o GPS no disponible: no hay nada que subir. El botón
    // de compartir es quien muestra el error al usuario.
    const ignoreError = () => undefined;
    const options: PositionOptions = { enableHighAccuracy: true, maximumAge: 10_000, timeout: 30_000 };

    const watchId = navigator.geolocation.watchPosition(handlePosition, ignoreError, options);
    // watchPosition solo avisa cuando hay movimiento: estando parado, una
    // lectura por minuto mantiene la posición "fresca" para los buddies.
    const keepalive = setInterval(() => {
      if (document.visibilityState === "visible") {
        navigator.geolocation.getCurrentPosition(handlePosition, ignoreError, options);
      }
    }, KEEPALIVE_UPLOAD_MS);

    return () => {
      navigator.geolocation.clearWatch(watchId);
      clearInterval(keepalive);
    };
  }, [sharing, supabase, userId]);

  return null;
}
