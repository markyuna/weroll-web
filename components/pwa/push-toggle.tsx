// Archivo: components/pwa/push-toggle.tsx
// Tarjeta de /notificaciones para activar o desactivar las notificaciones
// push en ESTE dispositivo, con un botón de prueba. Explica cada caso en el
// que no se puede: navegador sin soporte, iPhone sin instalar la app
// (iOS solo permite push a apps añadidas a la pantalla de inicio) o
// permiso bloqueado en los ajustes.
"use client";

import { useEffect, useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { sendTestPushToMe } from "@/lib/push-actions";
import {
  disablePush,
  enablePush,
  getCurrentSubscription,
  isIos,
  isPushSupported,
  isStandalone,
} from "./pwa-client";

type State = "loading" | "unsupported" | "ios-install" | "denied" | "off" | "on";

export function PushToggle() {
  const t = useTranslations("Pwa");
  const locale = useLocale();
  const [state, setState] = useState<State>("loading");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      let next: State;
      if (isIos() && !isStandalone()) next = "ios-install";
      else if (!isPushSupported()) next = "unsupported";
      else if (Notification.permission === "denied") next = "denied";
      else next = (await getCurrentSubscription().catch(() => null)) ? "on" : "off";
      if (!cancelled) setState(next);
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  async function handleEnable() {
    setBusy(true);
    setMessage(null);
    const result = await enablePush(locale);
    setBusy(false);
    if (result === "enabled") setState("on");
    else if (result === "denied") setState("denied");
    else {
      await disablePush().catch(() => {});
      setMessage(t("pushError"));
    }
  }

  async function handleDisable() {
    setBusy(true);
    setMessage(null);
    await disablePush();
    setBusy(false);
    setState("off");
  }

  async function handleTest() {
    setBusy(true);
    setMessage(null);
    const result = await sendTestPushToMe(locale);
    setBusy(false);
    setMessage(result.sent > 0 ? t("testSent") : t("pushError"));
  }

  if (state === "loading") return null;

  const description: Record<State, string> = {
    loading: "",
    unsupported: t("toggleUnsupported"),
    "ios-install": t("toggleIosInstall"),
    denied: t("toggleDenied"),
    off: t("toggleOff"),
    on: t("toggleOn"),
  };

  return (
    <section className="mb-6 rounded-xl border border-zinc-800 bg-zinc-900/60 p-4">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 className="text-sm font-semibold text-zinc-100">
            {state === "on" ? "🔔 " : "🔕 "}
            {t("toggleTitle")}
          </h2>
          <p className="mt-1 text-xs text-zinc-400">{description[state]}</p>
        </div>
        {state === "off" && (
          <button
            type="button"
            onClick={handleEnable}
            disabled={busy}
            className="shrink-0 rounded-lg bg-amber-400 px-3 py-1.5 text-xs font-semibold text-zinc-950 transition hover:bg-amber-300 disabled:opacity-50"
          >
            {t("pushButton")}
          </button>
        )}
        {state === "on" && (
          <button
            type="button"
            onClick={handleDisable}
            disabled={busy}
            className="shrink-0 rounded-lg border border-zinc-700 px-3 py-1.5 text-xs font-medium text-zinc-300 transition hover:border-zinc-500 disabled:opacity-50"
          >
            {t("disableButton")}
          </button>
        )}
      </div>

      {state === "on" && (
        <button
          type="button"
          onClick={handleTest}
          disabled={busy}
          className="mt-3 text-xs font-medium text-amber-300 underline-offset-2 hover:underline disabled:opacity-50"
        >
          {t("testButton")}
        </button>
      )}
      {message && <p className="mt-2 text-xs text-amber-300">{message}</p>}
    </section>
  );
}
