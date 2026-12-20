"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import { Link } from "@/i18n/navigation";
import { submitContactForm, type ContactFormErrors } from "./actions";
import { Toast } from "@/components/toast";
import { CONTACT_LIMITS, HONEYPOT_FIELD } from "@/lib/contact-form";

export default function ContactPage() {
  const t = useTranslations("Contact");
  const [isLoading, setIsLoading] = useState(false);
  const [success, setSuccess] = useState(false);
  const [errors, setErrors] = useState<ContactFormErrors>({});
  const [toast, setToast] = useState<{ message: string; type: "success" | "error" } | null>(null);

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setIsLoading(true);
    setErrors({});

    const form = e.currentTarget;
    const formData = new FormData(form);
    try {
      const result = await submitContactForm(formData);

      if (result.success) {
        setSuccess(true);
        setToast({ message: t("toastSuccess"), type: "success" });
        form.reset();
      } else {
        setErrors(result.errors);
        setToast({
          message: result.errors.submit || t("toastError"),
          type: "error",
        });
      }
    } catch {
      // Fallo de red o del servidor: sin esto el botón se quedaba en
      // "Enviando..." para siempre.
      setToast({ message: t("toastError"), type: "error" });
    } finally {
      setIsLoading(false);
    }
  }

  if (success) {
    return (
      <div className="min-h-screen bg-zinc-950 flex items-center justify-center px-6 py-20">
        <div className="text-center max-w-md">
          <div className="text-6xl mb-6">✅</div>
          <h1 className="font-display text-4xl text-white mb-4">{t("successTitle")}</h1>
          <p className="text-zinc-400 mb-8">{t("successBody")}</p>
          <Link
            href="/"
            className="btn-premium inline-block font-bold py-3 px-8 rounded-full"
          >
            {t("successBackHome")}
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-zinc-950 py-20 px-6">
      <div className="max-w-2xl mx-auto">
        {/* Header */}
        <div className="text-center mb-12">
          <h1 className="font-display text-5xl md:text-6xl font-bold text-white mb-4">
            {t("title")}
          </h1>
          <p className="text-zinc-400">{t("subtitle")}</p>
        </div>

        {/* Línea decorativa */}
        <div className="h-1 bg-gradient-to-r from-transparent via-amber-400 to-transparent mb-12" />

        {/* Formulario */}
        <form onSubmit={handleSubmit} className="space-y-6">
          {/* Campo trampa anti-bots: oculto para personas y lectores de
              pantalla; si llega relleno, el servidor descarta el envío. */}
          <div aria-hidden="true" className="absolute -left-[9999px] h-px w-px overflow-hidden">
            <label htmlFor={HONEYPOT_FIELD}>{t("honeypotLabel")}</label>
            <input type="text" id={HONEYPOT_FIELD} name={HONEYPOT_FIELD} tabIndex={-1} autoComplete="off" />
          </div>

          <div>
            <label htmlFor="name" className="field-label">
              {t("fieldName")} *
            </label>
            <input
              type="text"
              id="name"
              name="name"
              maxLength={CONTACT_LIMITS.name}
              aria-invalid={errors.name ? true : undefined}
              className="field w-full px-4 py-3"
              placeholder={t("fieldNamePlaceholder")}
              required
            />
            {errors.name && <p className="field-error-text">{errors.name}</p>}
          </div>

          <div>
            <label htmlFor="email" className="field-label">
              {t("fieldEmail")} *
            </label>
            <input
              type="email"
              id="email"
              name="email"
              maxLength={CONTACT_LIMITS.email}
              aria-invalid={errors.email ? true : undefined}
              className="field w-full px-4 py-3"
              placeholder={t("fieldEmailPlaceholder")}
              required
            />
            {errors.email && <p className="field-error-text">{errors.email}</p>}
          </div>

          <div>
            <label htmlFor="phone" className="field-label">
              {t("fieldPhone")}
            </label>
            <input
              type="tel"
              id="phone"
              name="phone"
              maxLength={CONTACT_LIMITS.phone}
              aria-invalid={errors.phone ? true : undefined}
              className="field w-full px-4 py-3"
              placeholder={t("fieldPhonePlaceholder")}
            />
            {errors.phone && <p className="field-error-text">{errors.phone}</p>}
          </div>

          <div>
            <label htmlFor="weroll_nickname" className="field-label">
              {t("fieldNickname")} *
            </label>
            <input
              type="text"
              id="weroll_nickname"
              name="weroll_nickname"
              maxLength={CONTACT_LIMITS.weroll_nickname}
              aria-invalid={errors.weroll_nickname ? true : undefined}
              className="field w-full px-4 py-3"
              placeholder={t("fieldNicknamePlaceholder")}
              required
            />
            {errors.weroll_nickname && (
              <p className="field-error-text">{errors.weroll_nickname}</p>
            )}
          </div>

          <div>
            <label htmlFor="subject" className="field-label">
              {t("fieldSubject")} *
            </label>
            <input
              type="text"
              id="subject"
              name="subject"
              maxLength={CONTACT_LIMITS.subject}
              aria-invalid={errors.subject ? true : undefined}
              className="field w-full px-4 py-3"
              placeholder={t("fieldSubjectPlaceholder")}
              required
            />
            {errors.subject && <p className="field-error-text">{errors.subject}</p>}
          </div>

          <div>
            <label htmlFor="message" className="field-label">
              {t("fieldMessage")} *
            </label>
            <textarea
              id="message"
              name="message"
              maxLength={CONTACT_LIMITS.message}
              rows={6}
              aria-invalid={errors.message ? true : undefined}
              className="field w-full px-4 py-3 resize-none"
              placeholder={t("fieldMessagePlaceholder")}
              required
            />
            {errors.message && <p className="field-error-text">{errors.message}</p>}
          </div>

          {errors.submit && (
            <div className="bg-red-900/40 border border-red-700 rounded-lg p-4 text-red-200">
              {errors.submit}
            </div>
          )}

          <button
            type="submit"
            disabled={isLoading}
            className="btn-premium w-full disabled:opacity-50 disabled:cursor-not-allowed font-bold py-4 px-6 rounded-full text-lg"
          >
            {isLoading ? t("submitting") : t("submit")}
          </button>
        </form>
      </div>

      {toast && (
        <Toast message={toast.message} type={toast.type} onClose={() => setToast(null)} />
      )}
    </div>
  );
}
