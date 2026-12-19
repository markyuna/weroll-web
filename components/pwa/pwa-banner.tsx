// Archivo: components/pwa/pwa-banner.tsx
// Banner inferior que invita a:
//   1. Instalar WeRoll en la pantalla de inicio (móvil sin instalar):
//      Android/Chromium con botón nativo; iOS con instrucciones, porque
//      Safari no permite instalar desde JavaScript.
//   2. Activar las notificaciones push (sesión iniciada, permiso sin pedir,
//      y la app ya instalada o en escritorio).
// Cerrarlo lo oculta 14 días. Además re-sincroniza la suscripción push de
// este dispositivo con la cuenta actual, o la desvincula si no hay sesión.
"use client";

import { useEffect, useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import {
  detachPushSubscription,
  disablePush,
  enablePush,
  getCurrentSubscription,
  getInstallPrompt,
  isIos,
  isMobile,
  isPushSupported,
  isStandalone,
  onInstallPromptChange,
  promptInstall,
  syncPushSubscription,
} from "./pwa-client";

const DISMISS_KEY = "weroll:pwa-banner-dismissed";
const DISMISS_MS = 14 * 24 * 60 * 60 * 1000;

type Mode = "none" | "install-native" | "install-ios" | "enable-push";

function isDismissed(mode: Mode): boolean {
  try {
    const raw = localStorage.getItem(`${DISMISS_KEY}:${mode}`);
    return raw !== null && Date.now() - Number(raw) < DISMISS_MS;
  } catch {
    return false;
  }
}

export function PwaBanner({ userId, unreadCount }: { userId: string | null; unreadCount: number }) {
  const t = useTranslations("Pwa");
  const locale = useLocale();
  const [mode, setMode] = useState<Mode>("none");
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;

    async function evaluate() {
      if (userId) {
        syncPushSubscription(userId, locale).catch(() => {});
      } else {
        // Sin sesión: este dispositivo no debe seguir recibiendo los avisos
        // de la última cuenta que lo usó.
        detachPushSubscription().catch(() => {});
      }

      let next: Mode = "none";
      const standalone = isStandalone();
      const mobile = isMobile();

      if (
        userId &&
        isPushSupported() &&
        Notification.permission === "default" &&
        (standalone || !mobile) &&
        !(await getCurrentSubscription().catch(() => null))
      ) {
        next = "enable-push";
      } else if (mobile && !standalone) {
        if (getInstallPrompt()) next = "install-native";
        else if (isIos()) next = "install-ios";
      }

      if (next !== "none" && isDismissed(next)) next = "none";
      if (!cancelled) setMode(next);
    }

    evaluate();
    const unsubscribe = onInstallPromptChange(() => evaluate());
    return () => {
      cancelled = true;
      unsubscribe();
    };
  }, [userId, locale]);

  // Globo con el número de no leídas sobre el icono de la app instalada.
  useEffect(() => {
    const nav = navigator as Navigator & {
      setAppBadge?: (count?: number) => Promise<void>;
      clearAppBadge?: () => Promise<void>;
    };
    if (!nav.setAppBadge || !nav.clearAppBadge) return;
    (unreadCount > 0 ? nav.setAppBadge(unreadCount) : nav.clearAppBadge()).catch(() => {});
  }, [unreadCount]);

  function dismiss() {
    try {
      localStorage.setItem(`${DISMISS_KEY}:${mode}`, String(Date.now()));
    } catch {
      // Modo privado sin localStorage: se cierra solo en esta visita.
    }
    setMode("none");
  }

  async function handleInstall() {
    setBusy(true);
    const accepted = await promptInstall();
    setBusy(false);
    if (accepted) setMode("none");
  }

  async function handleEnablePush() {
    setBusy(true);
    const result = await enablePush(locale);
    setBusy(false);
    if (result === "enabled") {
      setFeedback(t("pushEnabled"));
      setTimeout(() => setMode("none"), 2500);
    } else if (result === "denied") {
      setFeedback(t("pushDenied"));
      setTimeout(() => setMode("none"), 4000);
    } else {
      await disablePush().catch(() => {});
      setFeedback(t("pushError"));
    }
  }

  if (mode === "none") return null;

  return (
    <div
      role="dialog"
      aria-live="polite"
      aria-label={mode === "enable-push" ? t("pushTitle") : t("installTitle")}
      className="fixed inset-x-3 bottom-3 z-[1060] mx-auto max-w-md rounded-2xl border border-zinc-800 bg-zinc-900/95 p-4 shadow-xl shadow-black/50 backdrop-blur-md animate-fade-up"
      style={{ marginBottom: "env(safe-area-inset-bottom)" }}
    >
      <div className="flex items-start gap-3">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/icons/icon-192.png" alt="" width={44} height={44} className="h-11 w-11 shrink-0 rounded-xl" />
        <div className="min-w-0 flex-1">
          <p className="text-sm font-semibold text-zinc-100">
            {mode === "enable-push" ? t("pushTitle") : t("installTitle")}
          </p>
          <p className="mt-0.5 text-xs text-zinc-400">
            {mode === "enable-push" ? t("pushBody") : t("installBody")}
          </p>

          {mode === "install-ios" && (
            <ol className="mt-2 space-y-1 text-xs text-zinc-300">
              <li>
                1. {t("iosStep1")}{" "}
                <ShareIcon />
              </li>
              <li>2. {t("iosStep2")}</li>
              <li>3. {t("iosStep3")}</li>
            </ol>
          )}

          {feedback && <p className="mt-2 text-xs text-amber-300">{feedback}</p>}

          <div className="mt-3 flex items-center gap-2">
            {mode === "install-native" && (
              <button
                type="button"
                onClick={handleInstall}
                disabled={busy}
                className="rounded-lg bg-amber-400 px-3 py-1.5 text-xs font-semibold text-zinc-950 transition hover:bg-amber-300 disabled:opacity-50"
              >
                {t("installButton")}
              </button>
            )}
            {mode === "enable-push" && !feedback && (
              <button
                type="button"
                onClick={handleEnablePush}
                disabled={busy}
                className="rounded-lg bg-amber-400 px-3 py-1.5 text-xs font-semibold text-zinc-950 transition hover:bg-amber-300 disabled:opacity-50"
              >
                {t("pushButton")}
              </button>
            )}
            <button
              type="button"
              onClick={dismiss}
              className="rounded-lg border border-zinc-700 px-3 py-1.5 text-xs font-medium text-zinc-400 transition hover:border-zinc-500"
            >
              {t("notNow")}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

// Icono "Compartir" de Safari (cuadrado con flecha hacia arriba).
function ShareIcon() {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      className="inline-block h-4 w-4 -translate-y-0.5 text-sky-400"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="M12 3v12" />
      <path d="m7 8 5-5 5 5" />
      <path d="M5 12v7a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-7" />
    </svg>
  );
}
