// Archivo: components/pwa/pwa-client.ts
// Utilidades de navegador para la PWA: detección de plataforma, registro
// del service worker y alta/baja de Web Push. Solo se usa desde Client
// Components.
"use client";

import { deletePushSubscription, savePushSubscription, type PushSubscriptionInput } from "@/lib/push-actions";

const VAPID_PUBLIC_KEY = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY ?? "";

// Evento no estándar de Chromium (Android/escritorio) para ofrecer
// "Instalar app" con un botón propio.
export type BeforeInstallPromptEvent = Event & {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
};

let deferredInstallPrompt: BeforeInstallPromptEvent | null = null;
const INSTALL_EVENT = "weroll:installprompt";

// beforeinstallprompt puede llegar antes de que React monte el banner: se
// captura a nivel de módulo y se avisa a quien escuche.
if (typeof window !== "undefined") {
  window.addEventListener("beforeinstallprompt", (e) => {
    e.preventDefault();
    deferredInstallPrompt = e as BeforeInstallPromptEvent;
    window.dispatchEvent(new Event(INSTALL_EVENT));
  });
  window.addEventListener("appinstalled", () => {
    deferredInstallPrompt = null;
    window.dispatchEvent(new Event(INSTALL_EVENT));
  });
}

export function getInstallPrompt(): BeforeInstallPromptEvent | null {
  return deferredInstallPrompt;
}

export function onInstallPromptChange(callback: () => void): () => void {
  window.addEventListener(INSTALL_EVENT, callback);
  return () => window.removeEventListener(INSTALL_EVENT, callback);
}

export async function promptInstall(): Promise<boolean> {
  const prompt = deferredInstallPrompt;
  if (!prompt) return false;
  await prompt.prompt();
  const { outcome } = await prompt.userChoice;
  deferredInstallPrompt = null;
  window.dispatchEvent(new Event(INSTALL_EVENT));
  return outcome === "accepted";
}

export function isIos(): boolean {
  const ua = navigator.userAgent;
  // iPadOS se presenta como Mac de escritorio, pero con pantalla táctil.
  return /iPad|iPhone|iPod/.test(ua) || (ua.includes("Macintosh") && navigator.maxTouchPoints > 1);
}

export function isMobile(): boolean {
  return isIos() || /Android/i.test(navigator.userAgent);
}

export function isStandalone(): boolean {
  return (
    window.matchMedia("(display-mode: standalone)").matches ||
    (navigator as Navigator & { standalone?: boolean }).standalone === true
  );
}

export function isPushSupported(): boolean {
  return (
    Boolean(VAPID_PUBLIC_KEY) &&
    "serviceWorker" in navigator &&
    "PushManager" in window &&
    "Notification" in window
  );
}

export async function registerServiceWorker(): Promise<ServiceWorkerRegistration | null> {
  if (!("serviceWorker" in navigator)) return null;
  try {
    return await navigator.serviceWorker.register("/sw.js", { scope: "/", updateViaCache: "none" });
  } catch (err) {
    console.error("No se pudo registrar el service worker:", err);
    return null;
  }
}

async function getRegistration(): Promise<ServiceWorkerRegistration | null> {
  if (!("serviceWorker" in navigator)) return null;
  return (await navigator.serviceWorker.getRegistration("/")) ?? (await registerServiceWorker());
}

export async function getCurrentSubscription(): Promise<PushSubscription | null> {
  if (!isPushSupported()) return null;
  const registration = await getRegistration();
  return registration ? registration.pushManager.getSubscription() : null;
}

function urlBase64ToUint8Array(base64String: string): Uint8Array<ArrayBuffer> {
  const padding = "=".repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, "+").replace(/_/g, "/");
  const raw = window.atob(base64);
  const output = new Uint8Array(new ArrayBuffer(raw.length));
  for (let i = 0; i < raw.length; i++) output[i] = raw.charCodeAt(i);
  return output;
}

function deviceTimeZone(): string | null {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone ?? null;
  } catch {
    return null;
  }
}

async function saveOnServer(subscription: PushSubscription, locale: string) {
  return savePushSubscription(
    subscription.toJSON() as PushSubscriptionInput,
    locale,
    deviceTimeZone(),
    navigator.userAgent
  );
}

export type EnablePushResult = "enabled" | "denied" | "error";

/** Pide permiso y suscribe este dispositivo. Llamar desde un clic. */
export async function enablePush(locale: string): Promise<EnablePushResult> {
  if (!isPushSupported()) return "error";
  // Primero el permiso, aún dentro del gesto del usuario (Safari lo exige).
  const permission = await Notification.requestPermission();
  if (permission !== "granted") return "denied";

  try {
    const registration = await getRegistration();
    if (!registration) return "error";
    await navigator.serviceWorker.ready;
    const subscription =
      (await registration.pushManager.getSubscription()) ??
      (await registration.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: urlBase64ToUint8Array(VAPID_PUBLIC_KEY),
      }));
    const result = await saveOnServer(subscription, locale);
    return result.error ? "error" : "enabled";
  } catch (err) {
    console.error("No se pudo activar el push:", err);
    return "error";
  }
}

/** Da de baja este dispositivo (en el servidor y en el navegador). */
export async function disablePush(): Promise<void> {
  const subscription = await getCurrentSubscription();
  if (!subscription) return;
  await deletePushSubscription(subscription.endpoint).catch(() => {});
  await subscription.unsubscribe().catch(() => false);
}

const SYNCED_PREFIX = "weroll:push-synced:";
const DETACHED_KEY = "weroll:push-detached";

/**
 * Re-sincroniza la suscripción existente con el servidor (endpoint rotado,
 * cambio de idioma o de cuenta en el mismo dispositivo, nuevo inicio de
 * sesión). Una vez por sesión del navegador y por usuario+idioma.
 */
export async function syncPushSubscription(userId: string, locale: string): Promise<void> {
  sessionStorage.removeItem(DETACHED_KEY);
  if (!isPushSupported() || Notification.permission !== "granted") return;
  const key = `${SYNCED_PREFIX}${userId}:${locale}`;
  if (sessionStorage.getItem(key)) return;
  const subscription = await getCurrentSubscription();
  if (!subscription) return;
  const result = await saveOnServer(subscription, locale);
  if (!result.error) sessionStorage.setItem(key, "1");
}

/**
 * Sin sesión (tras cerrarla o si caducó): desvincula el endpoint de este
 * navegador en el servidor para que no lleguen los avisos de la última
 * cuenta. La suscripción del navegador se conserva, así al volver a entrar
 * se re-vincula sola sin pedir permiso otra vez.
 */
export async function detachPushSubscription(): Promise<void> {
  if (!isPushSupported() || Notification.permission !== "granted") return;
  if (sessionStorage.getItem(DETACHED_KEY)) return;
  for (let i = sessionStorage.length - 1; i >= 0; i--) {
    const key = sessionStorage.key(i);
    if (key?.startsWith(SYNCED_PREFIX)) sessionStorage.removeItem(key);
  }
  const subscription = await getCurrentSubscription();
  if (subscription) await deletePushSubscription(subscription.endpoint);
  sessionStorage.setItem(DETACHED_KEY, "1");
}
