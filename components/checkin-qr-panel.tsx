// Archivo: components/checkin-qr-panel.tsx
// Client component: QR de check-in que ve el organizador. Pide el código
// vigente cada 20 s (cambia cada 2 min en la base) y refresca la lista de
// asistentes para que se vea quién va entrando.
"use client";

import { useCallback, useEffect, useState } from "react";
import QRCode from "qrcode";
import { useTranslations } from "next-intl";
import { useRouter } from "@/i18n/navigation";
import { getCheckinCode, type CheckinCodeResult } from "@/lib/checkin-actions";
import { checkinPath } from "@/lib/checkin";

const POLL_MS = 20_000;

export function CheckinQrPanel({ eventId }: { eventId: string }) {
  const t = useTranslations("Checkin");
  const router = useRouter();
  const [state, setState] = useState<CheckinCodeResult | null>(null);
  const [svg, setSvg] = useState<string | null>(null);

  const load = useCallback(async () => {
    const result = await getCheckinCode(eventId);
    setState(result);
    if ("code" in result) {
      const url = `${window.location.origin}${checkinPath(eventId, result.code)}`;
      setSvg(await QRCode.toString(url, { type: "svg", margin: 1, errorCorrectionLevel: "M" }));
    } else {
      setSvg(null);
    }
  }, [eventId]);

  useEffect(() => {
    // Primera carga + sondeo: el código rota y la lista de presentes cambia.
    // eslint-disable-next-line react-hooks/set-state-in-effect -- sincroniza con el servidor
    void load();
    const id = window.setInterval(() => {
      void load();
      router.refresh();
    }, POLL_MS);
    return () => window.clearInterval(id);
  }, [load, router]);

  if (!state) {
    return <div className="mx-auto aspect-square w-full max-w-xs animate-pulse rounded-card bg-zinc-800" />;
  }

  if ("error" in state) {
    return (
      <p role="alert" className="rounded-card border border-zinc-800 bg-zinc-900/60 p-5 text-center text-sm text-zinc-300">
        {t(`qrErrors.${state.error}`)}
      </p>
    );
  }

  return (
    <div className="text-center">
      <div
        className="mx-auto w-full max-w-xs rounded-card bg-white p-3 [&_svg]:h-auto [&_svg]:w-full"
        role="img"
        aria-label={t("qrAlt")}
        // SVG generado localmente por la librería qrcode a partir de nuestra URL.
        dangerouslySetInnerHTML={svg ? { __html: svg } : undefined}
      />
      <p className="mt-4 text-3xl font-display text-white tabular-nums">
        {t("checkedInCount", { count: state.checkedInCount })}
      </p>
      <p className="mt-1 text-xs text-zinc-500">{t("qrRotates")}</p>
    </div>
  );
}
