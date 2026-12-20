// Archivo: app/[locale]/eventos/[id]/rsvp-buttons.tsx
// Client component: único elemento interactivo de la página de detalle.
// Hace upsert en event_attendees para el usuario logueado.
"use client";

import { useState, useTransition } from "react";
import { useTranslations } from "next-intl";
import { useRouter, Link } from "@/i18n/navigation";
import { createClient } from "@/lib/supabase/client";
import { leaveEvent } from "./leave-actions";
import { toast } from "@/lib/toast";

type RsvpStatus = "asistire" | "tal_vez" | "no_asistire";

const OPTIONS: RsvpStatus[] = ["asistire", "tal_vez", "no_asistire"];

const ICONS: Record<RsvpStatus, string> = { asistire: "✓", tal_vez: "?", no_asistire: "✕" };

/** Estilo de la opción elegida: "Asistiré" es el CTA dorado; el resto, tonos suaves. */
const ACTIVE_STYLES: Record<RsvpStatus, string> = {
  asistire: "btn-premium",
  tal_vez: "border border-amber-400/60 bg-amber-400/15 text-amber-200 shadow-[0_0_24px_-8px_rgb(251_191_36/0.6)]",
  no_asistire: "border border-zinc-500 bg-zinc-800 text-zinc-100",
};

export function RsvpButtons({
  eventId,
  userId,
  initialStatus,
  materializeOccurrence = null,
}: {
  eventId: string;
  userId: string | null;
  initialStatus: RsvpStatus | null;
  /**
   * ISO de una instancia virtual de un evento recurrente: al hacer RSVP se
   * materializa primero como evento real (vía RPC) y la asistencia se guarda
   * sobre ese evento hijo.
   */
  materializeOccurrence?: string | null;
}) {
  const t = useTranslations("Rsvp");
  const router = useRouter();
  const supabase = createClient();
  const [status, setStatus] = useState<RsvpStatus | null>(initialStatus);
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);

  if (!userId) {
    return (
      <p className="text-sm text-zinc-400">
        <Link href="/login" className="text-amber-400 hover:underline">
          {t("loginPromptLink")}
        </Link>{" "}
        {t("loginPromptSuffix")}
      </p>
    );
  }

  function handleRsvp(next: RsvpStatus) {
    setError(null);
    startTransition(async () => {
      let targetEventId = eventId;

      if (materializeOccurrence) {
        const { data: instanceId, error: rpcError } = await supabase.rpc(
          "materialize_event_instance",
          { p_parent_id: eventId, p_starts_at: materializeOccurrence }
        );
        if (rpcError || typeof instanceId !== "string") {
          setError(t("error"));
          return;
        }
        targetEventId = instanceId;
      }

      const { error: upsertError } = await supabase
        .from("event_attendees")
        .upsert(
          { event_id: targetEventId, profile_id: userId, status: next },
          { onConflict: "event_id,profile_id" }
        );

      if (upsertError) {
        setError(t("error"));
        return;
      }

      toast.success(t(`toast.${next}`));

      if (materializeOccurrence) {
        // La instancia ya es un evento real: seguimos allí.
        router.push(`/eventos/${targetEventId}`);
        return;
      }

      setStatus(next);
      router.refresh();
    });
  }

  function handleLeave() {
    if (!window.confirm(t("leaveConfirm"))) return;
    setError(null);
    startTransition(async () => {
      const result = await leaveEvent(eventId);
      if (result.error) {
        setError(t("error"));
        return;
      }
      toast.info(t("toast.left"));
      setStatus(null);
      router.refresh();
    });
  }

  return (
    <div>
      <div className="grid grid-cols-3 gap-2" role="group">
        {OPTIONS.map((opt) => {
          const active = status === opt;
          return (
            <button
              key={opt}
              type="button"
              disabled={pending}
              aria-pressed={active}
              onClick={() => handleRsvp(opt)}
              className={`flex min-w-0 flex-col items-center justify-center gap-1 rounded-xl px-2 py-3 text-sm font-semibold disabled:opacity-50 ${
                active ? ACTIVE_STYLES[opt] : "btn-ghost border border-zinc-700 text-zinc-300 hover:border-amber-400 hover:text-amber-300"
              }`}
            >
              <span
                aria-hidden
                className={`flex h-7 w-7 items-center justify-center rounded-full text-sm font-bold transition-transform duration-300 ${
                  active ? "scale-110 bg-zinc-950/15" : "bg-zinc-800/80"
                }`}
              >
                {ICONS[opt]}
              </span>
              <span className="truncate">{t(opt)}</span>
            </button>
          );
        })}
      </div>
      {status !== null && !materializeOccurrence && (
        <button
          type="button"
          disabled={pending}
          onClick={handleLeave}
          className="mt-3 text-xs text-zinc-500 transition hover:text-red-400 hover:underline disabled:opacity-50"
        >
          {t("leaveEvent")}
        </button>
      )}
      {error && <p className="text-sm text-red-400 mt-2">{error}</p>}
    </div>
  );
}
