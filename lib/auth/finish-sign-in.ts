// Archivo: lib/auth/finish-sign-in.ts
// Paso común tras iniciar sesión con Google (por redirección OAuth o con el
// botón de Google Identity Services): si es la primera vez que entra, le
// creamos su fila en profiles con un username generado a partir de su
// nombre o email, y decidimos a dónde mandarlo.
import type { SupabaseClient, User } from "@supabase/supabase-js";
import { routing } from "@/i18n/routing";

const MAX_USERNAME_ATTEMPTS = 5;

export function resolveLocale(param: string | null | undefined): string {
  return (routing.locales as readonly string[]).includes(param ?? "")
    ? param!
    : routing.defaultLocale;
}

// ?next=/ruta: solo rutas internas (mismo criterio que la página de login).
export function safeNextPath(next: string | null | undefined): string {
  return next && /^\/(?![/\\])/.test(next) ? next : "/";
}

export function loginErrorPath(locale: string): string {
  return `/${locale}/login?error=google`;
}

/**
 * Devuelve la ruta (relativa al origen) a la que redirigir tras el login, o
 * la de error si no se pudo crear el perfil (en ese caso cierra la sesión
 * para no dejarla a medias).
 */
export async function finishGoogleSignIn(
  supabase: SupabaseClient,
  user: User,
  locale: string,
  next: string,
): Promise<string> {
  const { data: existing } = await supabase
    .from("profiles")
    .select("id")
    .eq("id", user.id)
    .maybeSingle();

  if (existing) return `/${locale}${next === "/" ? "" : next}`;

  // Primera vez: crear el perfil con los datos que manda Google.
  const meta = user.user_metadata ?? {};
  const displayName: string | null = meta.full_name ?? meta.name ?? null;
  const avatarUrl: string | null = meta.avatar_url ?? meta.picture ?? null;
  const base = usernameBase(displayName, user.email);
  const welcome = `/${locale}/bienvenida`;

  for (let attempt = 0; attempt < MAX_USERNAME_ATTEMPTS; attempt++) {
    const username = attempt === 0 ? base : `${base.slice(0, 15)}${randomDigits(4)}`;
    const { error: insertError } = await supabase.from("profiles").insert({
      id: user.id,
      username,
      display_name: displayName,
      avatar_url: avatarUrl,
    });

    if (!insertError) return welcome;
    if (insertError.code !== "23505") {
      console.error("[auth] insert profile:", insertError.message);
      break;
    }
    // 23505: username ocupado… o el perfil se creó en paralelo (doble clic).
    const { data: raced } = await supabase
      .from("profiles")
      .select("id")
      .eq("id", user.id)
      .maybeSingle();
    if (raced) return welcome;
  }

  // Sesión creada pero sin perfil: mejor no dejarla a medias.
  await supabase.auth.signOut();
  return loginErrorPath(locale);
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
