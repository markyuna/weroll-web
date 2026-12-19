// Archivo: components/location-share-toggle.tsx
// Client component: el botón de privacidad "Compartir / Ocultar mi
// ubicación" con los buddies, más el interruptor "Mostrar cuando estoy en
// línea". Ocultar la ubicación llama a set_location_sharing(false), que
// borra la posición guardada: nadie puede ver una posición vieja.
"use client";

import { useMemo, useState, useTransition } from "react";
import { useTranslations } from "next-intl";
import { useRouter } from "@/i18n/navigation";
import { createClient } from "@/lib/supabase/client";
import { SHARE_LOCATION_EVENT } from "./social-presence";

function getPosition(): Promise<GeolocationPosition> {
  return new Promise((resolve, reject) => {
    if (!("geolocation" in navigator)) {
      reject(new Error("unsupported"));
      return;
    }
    navigator.geolocation.getCurrentPosition(resolve, reject, {
      enableHighAccuracy: true,
      timeout: 15_000,
      maximumAge: 0,
    });
  });
}

export function LocationShareToggle({
  userId,
  initialSharing,
  initialShowOnline,
  compact = false,
}: {
  userId: string;
  initialSharing: boolean;
  initialShowOnline: boolean;
  /** Solo el botón de ubicación, sin el interruptor de presencia. */
  compact?: boolean;
}) {
  const t = useTranslations("Social");
  const router = useRouter();
  const supabase = useMemo(() => createClient(), []);
  const [sharing, setSharing] = useState(initialSharing);
  const [showOnline, setShowOnline] = useState(initialShowOnline);
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);

  function announce(value: boolean) {
    window.dispatchEvent(new CustomEvent(SHARE_LOCATION_EVENT, { detail: value }));
  }

  function toggleSharing() {
    setError(null);
    const next = !sharing;
    startTransition(async () => {
      if (next) {
        // Pedimos la posición ANTES de activar: si el permiso se deniega,
        // no dejamos la opción encendida sin datos.
        let position: GeolocationPosition;
        try {
          position = await getPosition();
        } catch {
          setError(t("locationPermissionError"));
          return;
        }
        const { error: rpcError } = await supabase.rpc("set_location_sharing", { p_enabled: true });
        if (rpcError) {
          setError(t("saveError"));
          return;
        }
        await supabase.from("friend_locations").upsert(
          {
            user_id: userId,
            latitude: position.coords.latitude,
            longitude: position.coords.longitude,
            accuracy_m: Math.round(position.coords.accuracy),
          },
          { onConflict: "user_id" }
        );
      } else {
        const { error: rpcError } = await supabase.rpc("set_location_sharing", { p_enabled: false });
        if (rpcError) {
          setError(t("saveError"));
          return;
        }
      }
      setSharing(next);
      announce(next);
      router.refresh();
    });
  }

  function toggleShowOnline() {
    setError(null);
    const next = !showOnline;
    startTransition(async () => {
      const { error: rpcError } = await supabase.rpc("set_show_online", { p_enabled: next });
      if (rpcError) {
        setError(t("saveError"));
        return;
      }
      setShowOnline(next);
    });
  }

  return (
    <div className="space-y-3">
      <div
        className={`flex flex-wrap items-center justify-between gap-3 rounded-card border p-4 transition ${
          sharing ? "border-emerald-500/40 bg-emerald-500/5" : "border-zinc-800 bg-zinc-900/60"
        }`}
      >
        <div className="min-w-0">
          <p className={`font-medium ${sharing ? "text-emerald-300" : "text-zinc-200"}`}>
            {sharing ? `📍 ${t("sharingOn")}` : `🙈 ${t("sharingOff")}`}
          </p>
          <p className="text-xs text-zinc-400 mt-0.5">{sharing ? t("sharingOnHint") : t("sharingOffHint")}</p>
        </div>
        <button
          type="button"
          disabled={pending}
          onClick={toggleSharing}
          aria-pressed={sharing}
          className={
            sharing
              ? "rounded-lg border border-red-400/40 text-red-300 font-semibold px-4 py-2 text-sm hover:bg-red-400/10 transition disabled:opacity-50"
              : "rounded-lg bg-emerald-400 text-zinc-950 font-semibold px-4 py-2 text-sm hover:bg-emerald-300 transition disabled:opacity-50"
          }
        >
          {sharing ? t("hideLocation") : t("shareLocation")}
        </button>
      </div>

      {!compact && (
        <label className="flex cursor-pointer items-center justify-between gap-3 rounded-card border border-zinc-800 bg-zinc-900/60 p-4">
          <span className="min-w-0">
            <span className="block font-medium text-zinc-200">{t("showOnlineLabel")}</span>
            <span className="block text-xs text-zinc-400 mt-0.5">{t("showOnlineHint")}</span>
          </span>
          <button
            type="button"
            role="switch"
            aria-checked={showOnline}
            disabled={pending}
            onClick={toggleShowOnline}
            className={`relative h-6 w-11 shrink-0 rounded-full transition disabled:opacity-50 ${
              showOnline ? "bg-emerald-400" : "bg-zinc-700"
            }`}
          >
            <span
              className={`absolute top-0.5 h-5 w-5 rounded-full bg-white shadow transition-all ${
                showOnline ? "left-[22px]" : "left-0.5"
              }`}
            />
          </button>
        </label>
      )}

      {error && <p className="text-sm text-red-400">{error}</p>}
    </div>
  );
}
