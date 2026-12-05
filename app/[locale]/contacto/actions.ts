"use server";

import { createHmac } from "node:crypto";
import { headers } from "next/headers";
import { getLocale, getTranslations } from "next-intl/server";
import { createClient } from "@/lib/supabase/server";
import { notifyContactMessage } from "@/lib/notify-contact";
import {
  CONTACT_LIMITS,
  isHoneypotFilled,
  readContactInput,
  validateContactInput,
  type ContactField,
} from "@/lib/contact-form";

export type ContactFormErrors = Partial<Record<ContactField | "submit", string>>;

export type ContactFormResult =
  | { success: true }
  | { success: false; errors: ContactFormErrors };

// Hash de la IP del remitente para el límite de envíos por IP: se guarda el
// HMAC, nunca la IP en claro. CONTACT_RATE_LIMIT_SALT es opcional; sin ella
// el hash sigue sirviendo para limitar, solo es más fácil de revertir.
async function getIpHash(): Promise<string | null> {
  const h = await headers();
  const ip = h.get("x-forwarded-for")?.split(",")[0]?.trim() || h.get("x-real-ip")?.trim();
  if (!ip) return null;
  const salt = process.env.CONTACT_RATE_LIMIT_SALT ?? "weroll-contact";
  return createHmac("sha256", salt).update(ip).digest("hex");
}

export async function submitContactForm(formData: FormData): Promise<ContactFormResult> {
  const locale = await getLocale();
  const t = await getTranslations({ locale, namespace: "Contact" });

  // Bot: respondemos "éxito" para no darle pistas, pero no guardamos nada
  // ni enviamos emails.
  if (isHoneypotFilled(formData)) {
    return { success: true };
  }

  const validation = validateContactInput(readContactInput(formData));
  if (!validation.ok) {
    const errors: ContactFormErrors = {};
    for (const [field, key] of Object.entries(validation.errors) as [ContactField, string][]) {
      errors[field] = key === "errorTooLong" ? t("errorTooLong", { max: CONTACT_LIMITS[field] }) : t(key);
    }
    return { success: false, errors };
  }

  const data = validation.data;
  const supabase = await createClient();
  const { error: dbError } = await supabase.from("contact_messages").insert({
    ...data,
    ip_hash: await getIpHash(),
  });

  if (dbError) {
    // Lanzado por el trigger enforce_contact_rate_limit.
    if (dbError.message.includes("contact_rate_limited")) {
      return { success: false, errors: { submit: t("errorRateLimited") } };
    }
    console.error("Supabase error al guardar mensaje de contacto:", dbError.message);
    return { success: false, errors: { submit: t("errorSubmit") } };
  }

  // El mensaje ya está guardado: el envío de emails es best-effort y nunca
  // debe hacer fallar la petición (Resend en modo sandbox, sin dominio
  // verificado, puede no entregar a direcciones externas).
  await notifyContactMessage({
    locale,
    name: data.name,
    email: data.email,
    phone: data.phone,
    werollNickname: data.weroll_nickname,
    subject: data.subject,
    message: data.message,
  });

  return { success: true };
}
