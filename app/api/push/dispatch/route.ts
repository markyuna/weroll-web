// Archivo: app/api/push/dispatch/route.ts
// Webhook interno: lo llama el trigger SQL dispatch_push_notifications()
// (vía pg_net) con los ids de las notificaciones recién insertadas, y envía
// el push correspondiente a cada dispositivo suscrito.
//
// Protegido con un secreto compartido (PUSH_DISPATCH_SECRET aquí y
// push_dispatch_secret en Supabase Vault). Aunque alguien lo adivinara,
// solo podría reenviar pushes de notificaciones ya existentes y no leídas.
import { timingSafeEqual } from "node:crypto";
import { NextResponse } from "next/server";
import { sendPushForNotifications } from "@/lib/push";

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const MAX_IDS = 500;

function isAuthorized(request: Request): boolean {
  const secret = process.env.PUSH_DISPATCH_SECRET;
  if (!secret) return false;
  const header = request.headers.get("authorization") ?? "";
  const expected = Buffer.from(`Bearer ${secret}`);
  const received = Buffer.from(header);
  return expected.length === received.length && timingSafeEqual(expected, received);
}

export async function POST(request: Request) {
  if (!isAuthorized(request)) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }

  let ids: string[] = [];
  try {
    const body = (await request.json()) as { ids?: unknown };
    if (Array.isArray(body.ids)) {
      ids = body.ids.filter((id): id is string => typeof id === "string" && UUID_RE.test(id)).slice(0, MAX_IDS);
    }
  } catch {
    return NextResponse.json({ error: "bad_request" }, { status: 400 });
  }

  const result = await sendPushForNotifications(ids);
  return NextResponse.json(result);
}
