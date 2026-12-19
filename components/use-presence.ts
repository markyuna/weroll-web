// Archivo: components/use-presence.ts
// Hook cliente: estado en línea de una lista de usuarios, refrescado cada
// PRESENCE_POLL_MS mientras la pestaña está visible. La rpc get_presence
// solo devuelve a quien tengo permiso de ver; el resto queda sin entrada
// (se pinta como desconectado).
"use client";

import { useEffect, useMemo, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { fetchPresence, PRESENCE_POLL_MS, type PresenceInfo } from "@/lib/social";

export function usePresence(userIds: string[]): Map<string, PresenceInfo> {
  const supabase = useMemo(() => createClient(), []);
  const [presence, setPresence] = useState<Map<string, PresenceInfo>>(() => new Map());
  // Clave estable: el array suele crearse de nuevo en cada render del padre.
  const key = [...new Set(userIds)].sort().join(",");

  useEffect(() => {
    const ids = key ? key.split(",") : [];
    if (ids.length === 0) return;
    let cancelled = false;

    async function refresh() {
      if (document.visibilityState !== "visible") return;
      const next = await fetchPresence(supabase, ids);
      if (!cancelled) setPresence(next);
    }

    refresh();
    const timer = setInterval(refresh, PRESENCE_POLL_MS);
    document.addEventListener("visibilitychange", refresh);
    return () => {
      cancelled = true;
      clearInterval(timer);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, [supabase, key]);

  return presence;
}
