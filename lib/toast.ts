// Archivo: lib/toast.ts
// Avisos emergentes globales. Un store mínimo en módulo (sin contexto ni
// provider): cualquier client component llama a toast.success("…") y el
// <Toaster /> montado en el layout los pinta. Solo para el navegador.

export type ToastType = "success" | "error" | "info";

export type ToastItem = {
  id: number;
  type: ToastType;
  message: string;
  /** Milisegundos visible; 0 = hasta que se cierre a mano. */
  duration: number;
};

type Listener = (toasts: ToastItem[]) => void;

const MAX_VISIBLE = 3;
let toasts: ToastItem[] = [];
let nextId = 1;
const listeners = new Set<Listener>();

function emit() {
  for (const listener of listeners) listener(toasts);
}

function push(type: ToastType, message: string, duration = type === "error" ? 6000 : 4000): number {
  const id = nextId++;
  toasts = [...toasts, { id, type, message, duration }].slice(-MAX_VISIBLE);
  emit();
  return id;
}

export function dismissToast(id: number) {
  toasts = toasts.filter((t) => t.id !== id);
  emit();
}

export function subscribeToasts(listener: Listener): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function getToasts(): ToastItem[] {
  return toasts;
}

export const toast = {
  success: (message: string, duration?: number) => push("success", message, duration),
  error: (message: string, duration?: number) => push("error", message, duration),
  info: (message: string, duration?: number) => push("info", message, duration),
};
