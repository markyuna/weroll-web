// Archivo: lib/push-actions.ts
// Server Actions para dar de alta / baja el dispositivo actual en Web Push.
// El alta va por la rpc register_push_subscription (SECURITY DEFINER) porque
// un mismo endpoint puede pasar de un usuario a otro si cambian de cuenta en
// el mismo móvil, y RLS no deja tocar la fila de otro.
"use server";

import { getTranslations } from "next-intl/server";
import { createClient } from "@/lib/supabase/server";
import { sendTestPush } from "@/lib/push";
import { toPushLocale } from "@/lib/push-content";

export type PushSubscriptionInput = {
  endpoint: string;
  keys: { p256dh: string; auth: string };
};

export async function savePushSubscription(
  subscription: PushSubscriptionInput,
  locale: string,
  timeZone: string | null,
  userAgent: string | null
): Promise<{ error?: string }> {
  if (
    typeof subscription?.endpoint !== "string" ||
    typeof subscription.keys?.p256dh !== "string" ||
    typeof subscription.keys?.auth !== "string"
  ) {
    return { error: "invalid" };
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { error: "not_authenticated" };

  const { error } = await supabase.rpc("register_push_subscription", {
    p_endpoint: subscription.endpoint,
    p_p256dh: subscription.keys.p256dh,
    p_auth: subscription.keys.auth,
    p_locale: locale,
    p_time_zone: timeZone,
    p_user_agent: userAgent,
  });
  if (error) {
    console.error("No se pudo guardar la suscripción push:", error.message);
    return { error: "submit" };
  }
  return {};
}

/** Desvincula un endpoint de su cuenta. Funciona también sin sesión. */
export async function deletePushSubscription(endpoint: string): Promise<void> {
  if (typeof endpoint !== "string" || !endpoint) return;
  const supabase = await createClient();
  const { error } = await supabase.rpc("unregister_push_subscription", { p_endpoint: endpoint });
  if (error) console.error("No se pudo borrar la suscripción push:", error.message);
}

export async function sendTestPushToMe(locale: string): Promise<{ sent: number; error?: string }> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { sent: 0, error: "not_authenticated" };

  const pushLocale = toPushLocale(locale);
  const t = await getTranslations({ locale: pushLocale, namespace: "Push" });
  try {
    return await sendTestPush(user.id, {
      title: t("testTitle"),
      body: t("testBody"),
      url: `/${pushLocale}/notificaciones`,
    });
  } catch (err) {
    console.error("No se pudo enviar el push de prueba:", err instanceof Error ? err.message : err);
    return { sent: 0, error: "submit" };
  }
}
