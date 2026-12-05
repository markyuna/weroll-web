// Archivo: lib/supabase/admin.ts
// Cliente Supabase con la clave secreta (bypassea RLS y permite leer
// auth.users). Solo para Server Actions/Route Handlers — nunca importar
// desde un Client Component ni exponer esta clave al navegador.
//
// Acepta la clave clásica (SUPABASE_SERVICE_ROLE_KEY) o la nueva clave
// secreta sb_secret_… (SUPABASE_SECRET_KEY, la que crea la integración de
// Supabase en Vercel): ambas tienen permisos de service_role.
import { createClient as createSupabaseClient } from "@supabase/supabase-js";

export function createAdminClient() {
  const url = process.env.SUPABASE_URL ?? process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY ?? process.env.SUPABASE_SECRET_KEY;
  if (!url || !serviceRoleKey) {
    throw new Error(
      "Faltan SUPABASE_URL o SUPABASE_SERVICE_ROLE_KEY/SUPABASE_SECRET_KEY en el entorno del servidor."
    );
  }
  return createSupabaseClient(url, serviceRoleKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
}
