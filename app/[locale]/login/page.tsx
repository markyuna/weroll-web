// Archivo: app/[locale]/login/page.tsx
// Página de inicio de sesión con email y contraseña
"use client";

import { Suspense, useState } from "react";
import Image from "next/image";
import { useTranslations } from "next-intl";
import { useRouter, Link } from "@/i18n/navigation";
import { createClient } from "@/lib/supabase/client";
import { GoogleSignInButton, GoogleCallbackError, AuthDivider } from "@/components/google-sign-in-button";

export default function LoginPage() {
  const t = useTranslations("Login");
  const router = useRouter();
  const supabase = createClient();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function handleLogin(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);

    const { error } = await supabase.auth.signInWithPassword({
      email,
      password,
    });

    setLoading(false);

    if (error) {
      setError(t("errorInvalid"));
      return;
    }

    // ?next=/ruta (p. ej. el check-in de un QR): solo rutas internas.
    const next = new URLSearchParams(window.location.search).get("next");
    const safeNext = next && /^\/(?![/\\])/.test(next) ? next : "/";
    router.push(safeNext);
    router.refresh();
  }

  return (
    <main className="min-h-screen flex items-center justify-center bg-zinc-950 px-4">
      <div className="w-full max-w-sm">
        <h1 className="font-display -skew-x-6 text-4xl uppercase text-white mb-1 flex items-center gap-2">
          We<span className="text-amber-400">Roll</span>
          <Image src="/icon_roll.png" alt="WeRoll" width={426} height={363} className="h-10 w-auto" />
        </h1>
        <p className="text-zinc-400 mb-8">{t("subtitle")}</p>

        <GoogleSignInButton />
        <Suspense fallback={null}>
          <GoogleCallbackError />
        </Suspense>
        <AuthDivider />

        <form onSubmit={handleLogin} className="space-y-4">
          <div>
            <label htmlFor="email" className="field-label">
              {t("email")}
            </label>
            <input
              id="email"
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="field w-full"
            />
          </div>

          <div>
            <label htmlFor="password" className="field-label">
              {t("password")}
            </label>
            <input
              id="password"
              type="password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="field w-full"
            />
          </div>

          {error && <p role="alert" className="form-alert">{error}</p>}

          <button
            type="submit"
            disabled={loading}
            className="btn-premium w-full rounded-lg py-2 disabled:opacity-50"
          >
            {loading ? t("submitting") : t("submit")}
          </button>
        </form>

        <p className="text-sm text-zinc-400 mt-6">
          {t("noAccount")}{" "}
          <Link href="/registro" className="text-amber-400 hover:underline">
            {t("signupLink")}
          </Link>
        </p>
      </div>
    </main>
  );
}
