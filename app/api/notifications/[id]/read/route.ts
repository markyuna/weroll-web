// Archivo: app/api/notifications/[id]/read/route.ts
// Marca una notificación como leída. Lo usa el service worker (public/sw.js)
// al tocar un push, donde no hay Server Actions: el fetch same-origin lleva
// las cookies de sesión, y RLS + el filtro por user_id limitan el update a
// las notificaciones propias.
import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";

export async function POST(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "unauthorized" }, { status: 401 });

  await supabase
    .from("notifications")
    .update({ read_at: new Date().toISOString() })
    .eq("id", id)
    .eq("user_id", user.id)
    .is("read_at", null);

  return NextResponse.json({ ok: true });
}
