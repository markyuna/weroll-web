// Archivo: components/activity-tracker.tsx
// Client component: hook useActivityTracking (GPS del navegador) + UI de
// iniciar/parar. Igual que useLiveSessions en components/live-sessions.tsx,
// el hook vive junto a su UI en el mismo archivo.
"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useTranslations } from "next-intl";
import { haversineDistanceKm, totalDistanceKm, type LatLng } from "@/lib/geo";
import { ACTIVITY_SKATE_TYPES, formatDistance, formatDuration, type TrackPoint } from "@/lib/activities";
import { createActivity } from "@/app/[locale]/actividades/nueva/actions";

// Captura por umbral de tiempo O de distancia: si el usuario está parado,
// no queremos un punto cada 7s solo por ruido de GPS estacionario; si se
// mueve rápido, no queremos esperar 7s completos para el siguiente punto.
const CAPTURE_INTERVAL_MS = 7_000;
const MIN_CAPTURE_DISTANCE_M = 15;

export type TrackingStatus = "idle" | "tracking" | "error";
export type TrackingError = "unsupported" | "location";

export function useActivityTracking() {
  const [status, setStatus] = useState<TrackingStatus>("idle");
  const [points, setPoints] = useState<TrackPoint[]>([]);
  const [error, setError] = useState<TrackingError | null>(null);
  const watchIdRef = useRef<number | null>(null);
  const lastCaptureRef = useRef<TrackPoint | null>(null);

  const start = useCallback(() => {
    if (!("geolocation" in navigator)) {
      setError("unsupported");
      setStatus("error");
      return;
    }

    setPoints([]);
    setError(null);
    lastCaptureRef.current = null;

    const watchId = navigator.geolocation.watchPosition(
      (position) => {
        const timestamp = Date.now();
        const lat = position.coords.latitude;
        const lng = position.coords.longitude;
        const last = lastCaptureRef.current;

        if (last) {
          const elapsed = timestamp - last.timestamp;
          const distanceM = haversineDistanceKm([last.lat, last.lng], [lat, lng]) * 1000;
          if (elapsed < CAPTURE_INTERVAL_MS && distanceM < MIN_CAPTURE_DISTANCE_M) return;
        }

        const point: TrackPoint = { lat, lng, timestamp };
        lastCaptureRef.current = point;
        setPoints((prev) => [...prev, point]);
      },
      () => {
        setError("location");
        setStatus("error");
      },
      { enableHighAccuracy: true, maximumAge: 0 }
    );

    watchIdRef.current = watchId;
    setStatus("tracking");
  }, []);

  const stop = useCallback(() => {
    if (watchIdRef.current != null) {
      navigator.geolocation.clearWatch(watchIdRef.current);
      watchIdRef.current = null;
    }
    setStatus("idle");
  }, []);

  // Por si el componente se desmonta con el tracking activo.
  useEffect(() => {
    return () => {
      if (watchIdRef.current != null) navigator.geolocation.clearWatch(watchIdRef.current);
    };
  }, []);

  return { status, points, error, start, stop };
}

type SpotOption = { id: string; name: string; city: string | null };

export function ActivityTracker({ spots }: { spots: SpotOption[] }) {
  const t = useTranslations("ActivityTracker");
  const tSkateType = useTranslations("SkateType");
  const { status, points, error, start, stop } = useActivityTracking();
  // Date.now() no puede llamarse durante el render (impuro); se calcula solo
  // dentro del callback del interval, y el resultado ya formateado se guarda
  // en estado — no hay setState directo en el cuerpo del efecto, solo dentro
  // del callback del timer (el patrón permitido para sincronizar con reloj).
  const [elapsedLabel, setElapsedLabel] = useState("0:00");
  const formRef = useRef<HTMLFormElement>(null);

  useEffect(() => {
    if (status !== "tracking" || points.length === 0) return;
    const startedAt = points[0].timestamp;
    const timer = setInterval(() => {
      setElapsedLabel(formatDuration(Math.floor((Date.now() - startedAt) / 1000)));
    }, 1000);
    return () => clearInterval(timer);
  }, [status, points]);

  const liveDistanceKm =
    points.length > 1 ? totalDistanceKm(points.map((p): LatLng => [p.lat, p.lng])) : 0;

  function handleStop() {
    stop();
    // El submit real lo dispara el botón (type="submit"); stop() solo corta
    // el watchPosition antes de que el navegador procese el envío.
  }

  const inputClass =
    "w-full rounded-lg bg-zinc-950 border border-zinc-700 px-3 py-2 text-white focus:outline-none focus:ring-2 focus:ring-amber-400";

  return (
    <form ref={formRef} action={createActivity} className="space-y-5">
      <input type="hidden" name="points" value={JSON.stringify(points)} readOnly />

      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label htmlFor="skate_type" className="block text-sm text-zinc-300 mb-1">
            {t("skateTypeLabel")}
          </label>
          <select id="skate_type" name="skate_type" defaultValue="inline" className={inputClass}>
            {ACTIVITY_SKATE_TYPES.map((type) => (
              <option key={type} value={type}>
                {tSkateType(type)}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label htmlFor="visibility" className="block text-sm text-zinc-300 mb-1">
            {t("visibilityLabel")}
          </label>
          <select id="visibility" name="visibility" defaultValue="private" className={inputClass}>
            <option value="private">{t("visibilityPrivate")}</option>
            <option value="public">{t("visibilityPublic")}</option>
          </select>
        </div>

        {spots.length > 0 && (
          <div className="sm:col-span-2">
            <label htmlFor="spot_id" className="block text-sm text-zinc-300 mb-1">
              {t("spotLabel")}
            </label>
            <select id="spot_id" name="spot_id" className={inputClass}>
              <option value="">{t("spotNone")}</option>
              {spots.map((spot) => (
                <option key={spot.id} value={spot.id}>
                  {spot.name}
                  {spot.city ? ` — ${spot.city}` : ""}
                </option>
              ))}
            </select>
          </div>
        )}
      </div>

      {status === "idle" && points.length === 0 && (
        <button
          type="button"
          onClick={start}
          className="rounded-lg bg-gradient-brand text-zinc-950 font-semibold px-5 py-3 text-sm shadow-glow transition duration-300 hover:shadow-glow-strong hover:-translate-y-0.5 hover:brightness-110"
        >
          🛼 {t("startButton")}
        </button>
      )}

      {status === "tracking" && (
        <div className="rounded-xl border border-zinc-800 bg-zinc-900 p-5 space-y-4">
          <p className="text-sm text-amber-300 bg-amber-400/10 border border-amber-400/20 rounded-lg px-3 py-2">
            ⚠️ {t("keepAwakeWarning")}
          </p>

          <div className="flex items-center gap-6">
            <div>
              <p className="text-xs uppercase tracking-wide text-zinc-500">{t("elapsedLabel")}</p>
              <p className="text-2xl font-display text-white">{elapsedLabel}</p>
            </div>
            <div>
              <p className="text-xs uppercase tracking-wide text-zinc-500">{t("distanceLabel")}</p>
              <p className="text-2xl font-display text-white">{formatDistance(liveDistanceKm)}</p>
            </div>
          </div>

          <button
            type="submit"
            onClick={handleStop}
            disabled={points.length < 2}
            className="rounded-lg bg-red-500 text-white font-semibold px-5 py-3 text-sm transition hover:bg-red-400 disabled:opacity-50 disabled:cursor-not-allowed"
          >
            ⏹ {t("stopButton")}
          </button>
          {points.length < 2 && <p className="text-xs text-zinc-500">{t("waitingForGps")}</p>}
        </div>
      )}

      {status === "error" && (
        <p className="text-sm text-red-400">
          {error === "unsupported" ? t("errorUnsupported") : t("errorLocation")}
        </p>
      )}
    </form>
  );
}
