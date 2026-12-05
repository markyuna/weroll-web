// Archivo: components/checkin-button.tsx
// Client components del check-in:
//   - CheckinButton: el asistente confirma con el código del QR. Es un botón
//     (y no un check-in automático al abrir la URL) para que las vistas
//     previas de enlaces de WhatsApp/Telegram no hagan check-in por nadie.
//   - AttendeeCheckinToggle: el organizador marca/desmarca a mano.
"use client";

import { useState, useTransition } from "react";
import { useTranslations } from "next-intl";
import { useRouter } from "@/i18n/navigation";
import { checkInToEvent, setAttendeeCheckin } from "@/lib/checkin-actions";
import { CHECKIN_XP, type CheckinResult } from "@/lib/checkin";

export function CheckinButton({ eventId, code }: { eventId: string; code: string }) {
  const t = useTranslations("Checkin");
  const [result, setResult] = useState<CheckinResult | null>(null);
  const [pending, startTransition] = useTransition();

  if (result === "ok" || result === "already") {
    return (
      <div role="status" className="text-center">
        <p className="text-5xl" aria-hidden>
          ✅
        </p>
        <p className="mt-3 text-xl font-display text-white">
          {result === "ok" ? t("successTitle") : t("alreadyTitle")}
        </p>
        {result === "ok" && <p className="mt-1 text-amber-400 font-medium">{t("successXp", { xp: CHECKIN_XP })}</p>}
      </div>
    );
  }

  return (
    <div className="text-center">
      <button
        type="button"
        disabled={pending}
        onClick={() =>
          startTransition(async () => {
            setResult(await checkInToEvent(eventId, code));
          })
        }
        className="w-full rounded-xl bg-gradient-brand px-6 py-4 text-lg font-semibold text-zinc-950 shadow-glow transition hover:brightness-110 disabled:opacity-60"
      >
        {pending ? t("checkingIn") : t("checkinButton")}
      </button>
      {result && (
        <p role="alert" className="mt-4 text-sm text-red-400">
          {t(`errors.${result}`)}
        </p>
      )}
    </div>
  );
}

export function AttendeeCheckinToggle({
  eventId,
  profileId,
  checkedIn,
}: {
  eventId: string;
  profileId: string;
  checkedIn: boolean;
}) {
  const t = useTranslations("Checkin");
  const router = useRouter();
  const [error, setError] = useState(false);
  const [pending, startTransition] = useTransition();

  return (
    <span className="inline-flex items-center gap-2">
      {error && <span className="text-xs text-red-400">{t("toggleError")}</span>}
      <button
        type="button"
        disabled={pending}
        aria-pressed={checkedIn}
        onClick={() => {
          setError(false);
          startTransition(async () => {
            const res = await setAttendeeCheckin(eventId, profileId, !checkedIn);
            if (res.error) {
              setError(true);
              return;
            }
            router.refresh();
          });
        }}
        className={`rounded-lg border px-3 py-1 text-xs font-medium transition disabled:opacity-60 ${
          checkedIn
            ? "border-emerald-500/40 bg-emerald-500/10 text-emerald-300 hover:bg-emerald-500/20"
            : "border-zinc-700 text-zinc-300 hover:border-amber-400/60 hover:text-amber-300"
        }`}
      >
        {checkedIn ? `✓ ${t("present")}` : t("markPresent")}
      </button>
    </span>
  );
}
