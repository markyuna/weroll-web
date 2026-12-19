// Archivo: app/api/auth/callback/route.ts
// Callback de OAuth (Google) de Supabase. Google vuelve aquí con ?code=…;
// lo cambiamos por una sesión (cookies) y, si es la primera vez que entra,
// le creamos su fila en profiles con un username generado a partir de su
// nombre o email. Vive bajo /api para que el proxy de next-intl no lo
// redirija a /{locale}/…: el idioma llega en ?locale=.
import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { routing } from "@/i18n/routing";

const MAX_USERNAME_ATTEMPTS = 5;

export async function GET(request: Request) {
  const { searchParams, origin } = new URL(request.url);
  const code = searchParams.get("code");
  const localeParam = searchParams.get("locale");
  const locale = (routing.locales as readonly string[]).includes(localeParam ?? "")
    ? localeParam!
    : routing.defaultLocale;
  // ?next=/ruta: solo rutas internas (mismo criterio que la página de login).
  const next = searchParams.get("next");
  const safeNext = next && /^\/(?![/\\])/.test(next) ? next : "/";

  const loginError = NextResponse.redirect(`${origin}/${locale}/login?error=google`);

  if (!code) return loginError;

  const supabase = await createClient();
  const { data, error } = await supabase.auth.exchangeCodeForSession(code);
  if (error || !data.user) {
    console.error("[auth/callback] exchangeCodeForSession:", error?.message);
    return loginError;
  }

  const user = data.user;
  const { data: existing } = await supabase
    .from("profiles")
    .select("id")
    .eq("id", user.id)
    .maybeSingle();

  if (existing) {
    return NextResponse.redirect(`${origin}/${locale}${safeNext === "/" ? "" : safeNext}`);
  }

  // Primera vez: crear el perfil con los datos que manda Google.
  const meta = user.user_metadata ?? {};
  const displayName: string | null = meta.full_name ?? meta.name ?? null;
  const avatarUrl: string | null = meta.avatar_url ?? meta.picture ?? null;
  const base = usernameBase(displayName, user.email);

  for (let attempt = 0; attempt < MAX_USERNAME_ATTEMPTS; attempt++) {
    const username = attempt === 0 ? base : `${base.slice(0, 15)}${randomDigits(4)}`;
    const { error: insertError } = await supabase.from("profiles").insert({
      id: user.id,
      username,
      display_name: displayName,
      avatar_url: avatarUrl,
    });

    if (!insertError) {
      return NextResponse.redirect(`${origin}/${locale}/bienvenida`);
    }
    if (insertError.code !== "23505") {
      console.error("[auth/callback] insert profile:", insertError.message);
      break;
    }
    // 23505: username ocupado… o el perfil se creó en paralelo (doble clic).
    const { data: raced } = await supabase
      .from("profiles")
      .select("id")
      .eq("id", user.id)
      .maybeSingle();
    if (raced) return NextResponse.redirect(`${origin}/${locale}/bienvenida`);
  }

  // Sesión creada pero sin perfil: mejor no dejarla a medias.
  await supabase.auth.signOut();
  return loginError;
}

// "María José" / maria.jose@gmail.com -> "mariajose" (minúsculas, sin
// acentos, solo a-z0-9_, entre 3 y 20 caracteres).
function usernameBase(name: string | null, email: string | undefined): string {
  const source = email?.split("@")[0] || name || "";
  const cleaned = source
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9_]/g, "")
    .slice(0, 20);
  return cleaned.length >= 3 ? cleaned : `roller${randomDigits(4)}`;
}

function randomDigits(n: number): string {
  return Math.floor(Math.random() * 10 ** n)
    .toString()
    .padStart(n, "0");
}
