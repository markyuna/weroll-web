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
            <label htmlFor="email" className="block text-sm text-zinc-300 mb-1">
              {t("email")}
            </label>
            <input
              id="email"
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="w-full rounded-lg bg-zinc-900 border border-zinc-700 px-3 py-2 text-white focus:outline-none focus:ring-2 focus:ring-amber-400"
            />
          </div>

          <div>
            <label htmlFor="password" className="block text-sm text-zinc-300 mb-1">
              {t("password")}
            </label>
            <input
              id="password"
              type="password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="w-full rounded-lg bg-zinc-900 border border-zinc-700 px-3 py-2 text-white focus:outline-none focus:ring-2 focus:ring-amber-400"
            />
          </div>

          {error && <p className="text-sm text-red-400">{error}</p>}

          <button
            type="submit"
            disabled={loading}
            className="w-full rounded-lg bg-gradient-brand text-zinc-950 font-semibold py-2 transition hover:brightness-110 disabled:opacity-50"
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
