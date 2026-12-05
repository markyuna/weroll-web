// Archivo: lib/contact-form.ts
// Validación pura del formulario de contacto (sin dependencias de Next ni
// Supabase, para poder reutilizarla y probarla aislada). Los límites de
// longitud coinciden con los CHECK de
// supabase/migrations/20261205000100_harden_contact_messages.sql.

export const CONTACT_LIMITS = {
  name: 80,
  email: 254,
  phone: 30,
  weroll_nickname: 40,
  subject: 120,
  message: 5000,
} as const;

export type ContactField = keyof typeof CONTACT_LIMITS;

// Clave de traducción (namespace "Contact") para cada error de campo.
export type ContactFieldErrorKey =
  | "errorName"
  | "errorEmail"
  | "errorPhone"
  | "errorNickname"
  | "errorSubject"
  | "errorMessage"
  | "errorTooLong";

export type ContactInput = Record<ContactField, string>;

export type ContactValidation =
  | { ok: true; data: Omit<ContactInput, "phone"> & { phone: string | null } }
  | { ok: false; errors: Partial<Record<ContactField, ContactFieldErrorKey>> };

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

// Nombre del campo trampa: invisible para personas, los bots lo rellenan.
export const HONEYPOT_FIELD = "website";

export function readContactInput(formData: FormData): ContactInput {
  const get = (key: string) => String(formData.get(key) ?? "").trim();
  return {
    name: get("name"),
    email: get("email"),
    phone: get("phone"),
    weroll_nickname: get("weroll_nickname"),
    subject: get("subject"),
    message: get("message"),
  };
}

export function isHoneypotFilled(formData: FormData): boolean {
  return String(formData.get(HONEYPOT_FIELD) ?? "").trim() !== "";
}

export function validateContactInput(input: ContactInput): ContactValidation {
  const errors: Partial<Record<ContactField, ContactFieldErrorKey>> = {};

  if (input.name.length < 2) errors.name = "errorName";
  if (!EMAIL_REGEX.test(input.email)) errors.email = "errorEmail";
  if (input.phone && input.phone.replace(/\D/g, "").length < 8) errors.phone = "errorPhone";
  if (input.weroll_nickname.length < 2) errors.weroll_nickname = "errorNickname";
  if (input.subject.length < 3) errors.subject = "errorSubject";
  if (input.message.length < 10) errors.message = "errorMessage";

  for (const field of Object.keys(CONTACT_LIMITS) as ContactField[]) {
    if (!errors[field] && input[field].length > CONTACT_LIMITS[field]) {
      errors[field] = "errorTooLong";
    }
  }

  if (Object.keys(errors).length > 0) return { ok: false, errors };
  return { ok: true, data: { ...input, phone: input.phone || null } };
}
