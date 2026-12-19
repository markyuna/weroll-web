// Archivo: components/friends-map-loader.tsx
// Client component: dynamic import con ssr:false del mapa de amigos
// (Leaflet no soporta SSR y ssr:false no se permite en Server Components).
"use client";

import dynamic from "next/dynamic";

export const FriendsMapLoader = dynamic(() => import("./friends-map").then((mod) => mod.FriendsMap), {
  ssr: false,
  loading: () => <div className="skeleton h-[60vh] min-h-80 rounded-card border border-zinc-800" />,
});
