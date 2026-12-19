// Archivo: components/friends-map.tsx
// Client component (Leaflet, sin SSR; se carga con friends-map-loader):
// mapa con la ubicación exacta de los buddies que la comparten, en tiempo
// real (Supabase Realtime sobre friend_locations; la RLS decide qué filas
// recibe cada uno) y una lista debajo con la distancia a cada uno.
"use client";

import { Fragment, useEffect, useMemo, useRef, useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { MapContainer, TileLayer, Marker, Popup, Circle, useMap } from "react-leaflet";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import { Link } from "@/i18n/navigation";
import { createClient } from "@/lib/supabase/client";
import { haversineDistanceKm } from "@/lib/geo";
import { formatRelativeTime } from "@/lib/relative-time";
import { getFriendLocations, LOCATION_STALE_MS, type FriendLocation } from "@/lib/social";
import type { BuddyProfile } from "@/lib/buddy-requests";
import { avatarMapIcon } from "./avatar-map-icon";
import { Avatar } from "./avatar";
import { WithOnlineDot } from "./online-dot";
import { usePresence } from "./use-presence";

const DEFAULT_CENTER: [number, number] = [46.6, 2.4];
const REFRESH_MS = 60_000;

type MeProfile = { username: string; avatar_url: string | null };

function FitToLocations({ locations, focus }: { locations: FriendLocation[]; focus: FriendLocation | null }) {
  const map = useMap();
  const fitted = useRef(false);

  useEffect(() => {
    if (fitted.current || locations.length === 0) return;
    fitted.current = true;
    if (locations.length === 1) {
      map.setView([locations[0].latitude, locations[0].longitude], 15);
      return;
    }
    map.fitBounds(L.latLngBounds(locations.map((l) => [l.latitude, l.longitude] as [number, number])), {
      padding: [40, 40],
      maxZoom: 16,
    });
  }, [map, locations]);

  useEffect(() => {
    if (focus) map.flyTo([focus.latitude, focus.longitude], 16, { duration: 0.8 });
  }, [map, focus]);

  return null;
}

export function FriendsMap({
  userId,
  me,
  buddies,
  initialLocations,
}: {
  userId: string;
  me: MeProfile;
  buddies: BuddyProfile[];
  initialLocations: FriendLocation[];
}) {
  const t = useTranslations("Social");
  const locale = useLocale();
  const supabase = useMemo(() => createClient(), []);
  const [locations, setLocations] = useState<FriendLocation[]>(initialLocations);
  const [focus, setFocus] = useState<FriendLocation | null>(null);
  const [now, setNow] = useState(() => Date.now());
  const buddyById = useMemo(() => new Map(buddies.map((b) => [b.id, b])), [buddies]);
  const presence = usePresence(buddies.map((b) => b.id));

  useEffect(() => {
    async function refresh() {
      setLocations(await getFriendLocations(supabase));
      setNow(Date.now());
    }
    const timer = setInterval(refresh, REFRESH_MS);

    const channel = supabase
      .channel("friend-locations")
      .on("postgres_changes", { event: "*", schema: "public", table: "friend_locations" }, (payload) => {
        if (payload.eventType === "DELETE") {
          const oldRow = payload.old as Partial<FriendLocation>;
          setLocations((prev) => prev.filter((l) => l.user_id !== oldRow.user_id));
          return;
        }
        const row = payload.new as FriendLocation;
        setLocations((prev) => [...prev.filter((l) => l.user_id !== row.user_id), row]);
        setNow(Date.now());
      })
      .subscribe();

    return () => {
      clearInterval(timer);
      supabase.removeChannel(channel);
    };
  }, [supabase]);

  const myLocation = locations.find((l) => l.user_id === userId) ?? null;
  const friendLocations = locations
    .filter((l) => l.user_id !== userId && buddyById.has(l.user_id))
    .map((l) => ({
      location: l,
      buddy: buddyById.get(l.user_id)!,
      stale: now - new Date(l.updated_at).getTime() > LOCATION_STALE_MS,
      distanceKm: myLocation
        ? haversineDistanceKm([myLocation.latitude, myLocation.longitude], [l.latitude, l.longitude])
        : null,
    }))
    .sort((a, b) => (a.distanceKm ?? Infinity) - (b.distanceKm ?? Infinity));

  function formatDistance(km: number): string {
    return km < 1 ? `${Math.round(km * 1000)} m` : `${km.toFixed(1)} km`;
  }

  return (
    <div>
      <div className="relative z-0 h-[60vh] min-h-80 overflow-hidden rounded-card border border-zinc-800">
        <MapContainer center={DEFAULT_CENTER} zoom={5} scrollWheelZoom className="h-full w-full">
          <TileLayer
            attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
            url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
          />
          <FitToLocations locations={locations} focus={focus} />

          {myLocation && (
            <Marker
              position={[myLocation.latitude, myLocation.longitude]}
              icon={avatarMapIcon(me.username, me.avatar_url, { borderColor: "#fbbf24" })}
              zIndexOffset={900}
            >
              <Popup className="weroll-popup">
                <p className="font-semibold text-amber-400">{t("you")}</p>
                <p className="text-sm text-zinc-400 mt-1">
                  {t("updated", { time: formatRelativeTime(myLocation.updated_at, locale) })}
                </p>
              </Popup>
            </Marker>
          )}

          {friendLocations.map(({ location, buddy, stale, distanceKm }) => (
            <Fragment key={location.user_id}>
              {location.accuracy_m != null && location.accuracy_m > 20 && !stale && (
                <Circle
                  center={[location.latitude, location.longitude]}
                  radius={location.accuracy_m}
                  pathOptions={{ color: "#4ade80", weight: 1, fillOpacity: 0.08 }}
                />
              )}
              <Marker
                position={[location.latitude, location.longitude]}
                icon={avatarMapIcon(buddy.username, buddy.avatar_url, {
                  borderColor: presence.get(buddy.id)?.isOnline ? "#4ade80" : "#71717a",
                  faded: stale,
                })}
                zIndexOffset={800}
              >
                <Popup className="weroll-popup">
                  <div className="min-w-40">
                    <Link href={`/u/${buddy.username}`} className="font-semibold text-amber-400 hover:underline">
                      {buddy.display_name || buddy.username}
                    </Link>
                    <p className="text-sm text-zinc-400 mt-1">
                      {t("updated", { time: formatRelativeTime(location.updated_at, locale) })}
                      {stale && ` · ${t("stale")}`}
                    </p>
                    {distanceKm != null && (
                      <p className="text-sm text-zinc-300 mt-1">{t("distanceFromYou", { distance: formatDistance(distanceKm) })}</p>
                    )}
                    <div className="mt-2 flex gap-3 text-sm">
                      <Link href={`/chat/directo/${buddy.username}`} className="font-medium text-emerald-400 hover:underline">
                        💬 {t("message")}
                      </Link>
                      <a
                        href={`https://www.google.com/maps/dir/?api=1&destination=${location.latitude},${location.longitude}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="font-medium text-sky-400 hover:underline"
                      >
                        🧭 {t("directions")}
                      </a>
                    </div>
                  </div>
                </Popup>
              </Marker>
            </Fragment>
          ))}
        </MapContainer>
      </div>

      <h2 className="mt-8 mb-3 text-sm font-semibold uppercase tracking-wide text-amber-400">
        {t("sharingBuddiesTitle", { count: friendLocations.length })}
      </h2>
      {friendLocations.length === 0 ? (
        <p className="text-sm text-zinc-400">{t("noBuddiesSharing")}</p>
      ) : (
        <ul className="space-y-2">
          {friendLocations.map(({ location, buddy, stale, distanceKm }) => {
            const online = presence.get(buddy.id)?.isOnline ?? false;
            return (
              <li
                key={location.user_id}
                className="flex items-center gap-3 rounded-card border border-zinc-800 bg-zinc-900/60 p-3"
              >
                <WithOnlineDot online={online} label={online ? t("online") : t("offline")}>
                  <Avatar username={buddy.username} avatarUrl={buddy.avatar_url} size={40} />
                </WithOnlineDot>
                <div className="min-w-0 flex-1">
                  <p className="truncate font-medium text-white">{buddy.display_name || buddy.username}</p>
                  <p className="truncate text-xs text-zinc-400">
                    {distanceKm != null ? `${formatDistance(distanceKm)} · ` : ""}
                    {formatRelativeTime(location.updated_at, locale)}
                    {stale && ` · ${t("stale")}`}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setFocus({ ...location })}
                  className="rounded-lg border border-zinc-700 px-3 py-1.5 text-xs font-medium text-zinc-200 transition hover:border-amber-400 hover:text-amber-400"
                >
                  {t("showOnMap")}
                </button>
                <Link
                  href={`/chat/directo/${buddy.username}`}
                  aria-label={t("message")}
                  className="rounded-lg border border-zinc-700 px-3 py-1.5 text-xs font-medium text-zinc-200 transition hover:border-emerald-400 hover:text-emerald-400"
                >
                  💬
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
