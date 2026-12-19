// Archivo: app/api/auth/callback/route.ts
// Callback de OAuth (Google) de Supabase. Google vuelve aquí con ?code=…;
// lo cambiamos por una sesión (cookies) y, si es la primera vez que entra,
// le creamos su perfil (lib/auth/finish-sign-in.ts). Vive bajo /api para
// que el proxy de next-intl no lo redirija a /{locale}/…: el idioma llega
// en ?locale=. Solo se usa si NEXT_PUBLIC_GOOGLE_CLIENT_ID no está
// definido; si lo está, el login va por /api/auth/google.
import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import {
  finishGoogleSignIn,
  loginErrorPath,
  resolveLocale,
  safeNextPath,
} from "@/lib/auth/finish-sign-in";

export async function GET(request: Request) {
  const { searchParams, origin } = new URL(request.url);
  const code = searchParams.get("code");
  const locale = resolveLocale(searchParams.get("locale"));
  const next = safeNextPath(searchParams.get("next"));

  if (!code) return NextResponse.redirect(`${origin}${loginErrorPath(locale)}`);

  const supabase = await createClient();
  const { data, error } = await supabase.auth.exchangeCodeForSession(code);
  if (error || !data.user) {
    console.error("[auth/callback] exchangeCodeForSession:", error?.message);
    return NextResponse.redirect(`${origin}${loginErrorPath(locale)}`);
  }

  const path = await finishGoogleSignIn(supabase, data.user, locale, next);
  return NextResponse.redirect(`${origin}${path}`);
}
