/**
 * Tiny global toast manager.
 *
 * Components can call toast.info(...) etc. from anywhere; the
 * ToastHost component subscribes and renders. No context provider
 * needed — single module-level event emitter.
 */

export type ToastKind = "info" | "success" | "warn" | "error";

export interface ToastAction {
  label: string;
  run: () => void;
  variant?: "primary" | "secondary";
}

export interface Toast {
  id: number;
  kind: ToastKind;
  title: string;
  body?: string;
  glyph?: string;
  accent?: string;       // CSS color override
  durationMs?: number;   // null/Infinity = sticky
  action?: ToastAction;          // legacy single action
  actions?: ToastAction[];       // multiple actions (rendered if present)
  createdAt: number;
}

let nextId = 1;
const listeners = new Set<(toasts: Toast[]) => void>();
const toasts: Toast[] = [];

function emit() {
  for (const fn of listeners) fn(toasts.slice());
}

export function subscribe(fn: (toasts: Toast[]) => void): () => void {
  listeners.add(fn);
  fn(toasts.slice());
  return () => listeners.delete(fn);
}

export function push(t: Omit<Toast, "id" | "createdAt">): number {
  const toast: Toast = {
    id: nextId++,
    createdAt: Date.now(),
    durationMs: 3200,
    ...t,
  };
  toasts.push(toast);
  emit();
  const dur = toast.durationMs;
  if (typeof dur === "number" && isFinite(dur) && dur > 0) {
    setTimeout(() => dismiss(toast.id), dur);
  }
  return toast.id;
}

export function dismiss(id: number) {
  const idx = toasts.findIndex((t) => t.id === id);
  if (idx >= 0) {
    toasts.splice(idx, 1);
    emit();
  }
}

export function clear() {
  toasts.length = 0;
  emit();
}

export const toast = {
  info: (title: string, body?: string) =>
    push({ kind: "info", title, body, glyph: "ⓘ" }),
  success: (title: string, body?: string) =>
    push({ kind: "success", title, body, glyph: "✓" }),
  warn: (title: string, body?: string) =>
    push({ kind: "warn", title, body, glyph: "⚠" }),
  error: (title: string, body?: string) =>
    push({ kind: "error", title, body, glyph: "✖", durationMs: 6000 }),
  custom: push,
  dismiss,
};
