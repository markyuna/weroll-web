// Archivo: components/google-sign-in-button.tsx
// Botón "Continuar con Google".
// - Con NEXT_PUBLIC_GOOGLE_CLIENT_ID: botón oficial de Google Identity
//   Services. El usuario elige su cuenta en un popup de Google sin salir de
//   la web, recibimos un ID token y /api/auth/google crea la sesión. Google
//   muestra nuestro dominio (o el nombre "WeRoll" si la marca está
//   verificada) en vez de xxxx.supabase.co.
// - Sin él (o si el script de Google no carga): OAuth de Supabase, que
//   redirige a Google y vuelve por /api/auth/callback.
"use client";

import { useCallback, useRef, useState } from "react";
import Script from "next/script";
import { useSearchParams } from "next/navigation";
import { useLocale, useTranslations } from "next-intl";
import { createClient } from "@/lib/supabase/client";

const GOOGLE_CLIENT_ID = process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID;

export function GoogleSignInButton() {
  return GOOGLE_CLIENT_ID ? (
    <GoogleIdentityButton clientId={GOOGLE_CLIENT_ID} />
  ) : (
    <SupabaseOAuthButton />
  );
}

// Tipos mínimos de https://accounts.google.com/gsi/client
type GoogleCredentialResponse = { credential?: string };
type GoogleAccountsId = {
  initialize(config: {
    client_id: string;
    callback: (response: GoogleCredentialResponse) => void;
    nonce?: string;
    ux_mode?: "popup" | "redirect";
    use_fedcm_for_button?: boolean;
  }): void;
  renderButton(
    parent: HTMLElement,
    options: {
      type?: "standard" | "icon";
      theme?: "outline" | "filled_blue" | "filled_black";
      size?: "large" | "medium" | "small";
      text?: "signin_with" | "signup_with" | "continue_with" | "signin";
      shape?: "rectangular" | "pill" | "circle" | "square";
      logo_alignment?: "left" | "center";
      width?: number;
      locale?: string;
    },
  ): void;
};
declare global {
  interface Window {
    google?: { accounts: { id: GoogleAccountsId } };
  }
}

// Google firma el ID token con el hash SHA-256 del nonce; a Supabase le
// pasamos el nonce en claro y comprueba que coinciden (evita reusar tokens).
async function createNonce(): Promise<{ raw: string; hashed: string }> {
  const toHex = (bytes: Uint8Array) =>
    Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
  const raw = toHex(crypto.getRandomValues(new Uint8Array(32)));
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(raw));
  return { raw, hashed: toHex(new Uint8Array(digest)) };
}

function GoogleIdentityButton({ clientId }: { clientId: string }) {
  const t = useTranslations("GoogleAuth");
  const locale = useLocale();
  const containerRef = useRef<HTMLDivElement>(null);
  const [rendered, setRendered] = useState(false);
  const [scriptFailed, setScriptFailed] = useState(false);
  const [signingIn, setSigningIn] = useState(false);
  const [error, setError] = useState(false);

  const handleCredential = useCallback(
    async (credential: string, nonce: string) => {
      setSigningIn(true);
      setError(false);
      try {
        const res = await fetch("/api/auth/google", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            credential,
            nonce,
            locale,
            next: new URLSearchParams(window.location.search).get("next"),
          }),
        });
        const { redirect } = (await res.json()) as { redirect?: string };
        if (!res.ok || !redirect) throw new Error(`HTTP ${res.status}`);
        // Navegación completa para que los Server Components lean la sesión.
        window.location.assign(redirect);
      } catch {
        setSigningIn(false);
        setError(true);
      }
    },
    [locale],
  );

  // onReady se llama al cargar el script y en cada montaje posterior.
  const handleReady = useCallback(async () => {
    const gsi = window.google?.accounts.id;
    const container = containerRef.current;
    if (!gsi || !container) return;

    const nonce = await createNonce();
    gsi.initialize({
      client_id: clientId,
      nonce: nonce.hashed,
      ux_mode: "popup",
      use_fedcm_for_button: true,
      callback: ({ credential }) => {
        if (credential) void handleCredential(credential, nonce.raw);
        else setError(true);
      },
    });
    container.replaceChildren();
    gsi.renderButton(container, {
      type: "standard",
      theme: "outline",
      size: "large",
      text: "continue_with",
      shape: "rectangular",
      logo_alignment: "center",
      // Google admite entre 200 y 400 px.
      width: Math.min(400, Math.max(200, Math.floor(container.clientWidth))),
      locale,
    });
    setRendered(true);
  }, [clientId, handleCredential, locale]);

  if (scriptFailed) return <SupabaseOAuthButton />;

  return (
    <div>
      <Script
        src="https://accounts.google.com/gsi/client"
        strategy="afterInteractive"
        onReady={() => void handleReady()}
        onError={() => setScriptFailed(true)}
      />
      <div className="relative min-h-11">
        <div
          ref={containerRef}
          className={`flex w-full justify-center ${signingIn ? "pointer-events-none opacity-50" : ""}`}
        />
        {!rendered && (
          <div
            aria-hidden="true"
            className="absolute inset-0 animate-pulse rounded bg-white/90"
          />
        )}
      </div>
      {signingIn && <p className="mt-2 text-sm text-zinc-400">{t("signingIn")}</p>}
      {error && <p className="mt-2 text-sm text-red-400">{t("callbackError")}</p>}
    </div>
  );
}

function SupabaseOAuthButton() {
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
