// Archivo: components/chat-list-auto-refresh.tsx
// Client component invisible para /chat: al llegar un mensaje nuevo a
// cualquiera de mis conversaciones (Realtime; la RLS filtra cuáles), vuelve
// a renderizar la lista en el servidor para actualizar previews y contadores.
"use client";

import { useEffect, useMemo, useRef } from "react";
import { useRouter } from "@/i18n/navigation";
import { createClient } from "@/lib/supabase/client";

export function ChatListAutoRefresh() {
  const router = useRouter();
  const supabase = useMemo(() => createClient(), []);
  const pending = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    const channel = supabase
      .channel("chat-list")
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "messages" }, () => {
        // Agrupa ráfagas de mensajes en un único refresh.
        if (pending.current) clearTimeout(pending.current);
        pending.current = setTimeout(() => router.refresh(), 600);
      })
      .subscribe();
    return () => {
      if (pending.current) clearTimeout(pending.current);
      supabase.removeChannel(channel);
    };
  }, [supabase, router]);

  return null;
}
