// Archivo: app/api/auth/google/route.ts
// Login con el botón de Google Identity Services. El navegador obtiene de
// Google un ID token (JWT) sin salir de nuestra web y nos lo manda aquí;
// Supabase lo verifica (firma, audiencia = nuestro Client ID y nonce) y
// crea la sesión en cookies. Así Google muestra nuestro dominio en vez del
// de Supabase. Responde con la ruta a la que debe ir el navegador.
import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import {
  finishGoogleSignIn,
  loginErrorPath,
  resolveLocale,
  safeNextPath,
} from "@/lib/auth/finish-sign-in";

type Body = { credential?: unknown; nonce?: unknown; locale?: unknown; next?: unknown };

export async function POST(request: Request) {
  const body = (await request.json().catch(() => ({}))) as Body;
  const locale = resolveLocale(typeof body.locale === "string" ? body.locale : null);
  const next = safeNextPath(typeof body.next === "string" ? body.next : null);
  const fail = (status: number) =>
    NextResponse.json({ redirect: loginErrorPath(locale) }, { status });

  if (typeof body.credential !== "string" || typeof body.nonce !== "string") {
    return fail(400);
  }

  const supabase = await createClient();
  const { data, error } = await supabase.auth.signInWithIdToken({
    provider: "google",
    token: body.credential,
    nonce: body.nonce,
  });
  if (error || !data.user) {
    console.error("[auth/google] signInWithIdToken:", error?.message);
    return fail(401);
  }

  const redirect = await finishGoogleSignIn(supabase, data.user, locale, next);
  return NextResponse.json({ redirect });
}
