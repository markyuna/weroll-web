// Archivo: components/google-sign-in-button.tsx
// Botón "Continuar con Google" (OAuth de Supabase). Redirige a Google y
// vuelve por /api/auth/callback, que crea la sesión y el perfil si falta.
"use client";

import { useState } from "react";
import { useSearchParams } from "next/navigation";
import { useLocale, useTranslations } from "next-intl";
import { createClient } from "@/lib/supabase/client";

export function GoogleSignInButton() {
  const t = useTranslations("GoogleAuth");
  const locale = useLocale();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(false);

  async function handleClick() {
    setLoading(true);
    setError(false);

    const callback = new URL("/api/auth/callback", window.location.origin);
    callback.searchParams.set("locale", locale);
    const next = new URLSearchParams(window.location.search).get("next");
    if (next) callback.searchParams.set("next", next);

    const { error } = await createClient().auth.signInWithOAuth({
      provider: "google",
      options: { redirectTo: callback.toString() },
    });

    // Si todo va bien el navegador ya se está yendo a Google.
    if (error) {
      setLoading(false);
      setError(true);
    }
  }

  return (
    <div>
      <button
        type="button"
        onClick={handleClick}
        disabled={loading}
        className="w-full flex items-center justify-center gap-2 rounded-lg bg-white text-zinc-900 font-semibold py-2 transition hover:bg-zinc-200 disabled:opacity-50"
      >
        <GoogleIcon />
        {loading ? t("redirecting") : t("continue")}
      </button>
      {error && <p className="mt-2 text-sm text-red-400">{t("error")}</p>}
    </div>
  );
}

// /api/auth/callback vuelve a /login?error=google si algo falla. Usa
// useSearchParams, así que hay que envolverlo en <Suspense>.
export function GoogleCallbackError() {
  const t = useTranslations("GoogleAuth");
  if (useSearchParams().get("error") !== "google") return null;
  return <p className="mt-2 text-sm text-red-400">{t("callbackError")}</p>;
}

export function AuthDivider() {
  const t = useTranslations("GoogleAuth");
  return (
    <div className="my-6 flex items-center gap-3 text-xs uppercase text-zinc-500">
      <span className="h-px flex-1 bg-zinc-800" />
      {t("or")}
      <span className="h-px flex-1 bg-zinc-800" />
    </div>
  );
}

function GoogleIcon() {
  return (
    <svg aria-hidden="true" viewBox="0 0 48 48" className="h-5 w-5">
      <path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z" />
      <path fill="#FF3D00" d="M6.3 14.7l6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z" />
      <path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-8l-6.5 5C9.5 39.6 16.2 44 24 44z" />
      <path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z" />
    </svg>
  );
}
