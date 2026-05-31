/**
 * Native OS notifications, routed through Tauri's notification plugin.
 *
 * Saarthi prefers in-app toasts when the window is focused (less
 * disruptive, fully styled), and switches to OS-level notifications
 * when the window is hidden or unfocused — so a long-running agent
 * can ping you even if Saarthi is in the tray.
 *
 * The route() helper makes this decision for callers: hand it a
 * title + body, and it picks the right surface.
 */

import { toast } from "./toast";
import { settings } from "./store";

const isTauri =
  typeof window !== "undefined" && "__TAURI_INTERNALS__" in window;

let permissionChecked = false;
let permissionGranted = false;

async function ensurePermission(): Promise<boolean> {
  if (!isTauri) return false;
  if (permissionChecked) return permissionGranted;
  permissionChecked = true;
  try {
    const { isPermissionGranted, requestPermission } = await import(
      "@tauri-apps/plugin-notification"
    );
    let granted = await isPermissionGranted();
    if (!granted) {
      const result = await requestPermission();
      granted = result === "granted";
    }
    permissionGranted = granted;
    return granted;
  } catch (e) {
    console.warn("[notifications] permission check failed:", e);
    return false;
  }
}

async function sendNative(title: string, body?: string): Promise<boolean> {
  if (!isTauri) return false;
  const ok = await ensurePermission();
  if (!ok) return false;
  try {
    const { sendNotification } = await import(
      "@tauri-apps/plugin-notification"
    );
    sendNotification({ title, body });
    return true;
  } catch (e) {
    console.warn("[notifications] send failed:", e);
    return false;
  }
}

/**
 * True when the user can't see the window: minimized, hidden, or
 * tabbed/clicked away. We treat any of these as "needs a native ping
 * to get attention".
 */
function windowIsUnfocused(): boolean {
  if (typeof document === "undefined") return false;
  if (document.hidden) return true;
  if (!document.hasFocus()) return true;
  return false;
}

export type Severity = "info" | "success" | "warn" | "error";

export interface RouteOptions {
  /**
   * Force a particular surface. Useful for the rare event where the
   * native pop is non-negotiable (security prompt) or for a purely
   * decorative toast we never want to escalate.
   */
  force?: "toast" | "native";
  severity?: Severity;
}

/**
 * Pick the right surface and fire. Default: toast when focused,
 * native when not. Honors the user's `nativeNotifications` setting —
 * if disabled, never falls through to native (stays toast-only).
 */
export async function route(
  title: string,
  body?: string,
  opts: RouteOptions = {}
): Promise<void> {
  const severity = opts.severity ?? "info";
  const showToast = () => {
    switch (severity) {
      case "success":
        toast.success(title, body);
        return;
      case "warn":
        toast.warn(title, body);
        return;
      case "error":
        toast.error(title, body);
        return;
      default:
        toast.info(title, body);
    }
  };

  if (opts.force === "toast") {
    showToast();
    return;
  }
  if (opts.force === "native") {
    const ok = await sendNative(title, body);
    if (!ok) showToast();
    return;
  }

  const wantNative = settings.get("nativeNotifications");
  if (wantNative && windowIsUnfocused()) {
    const ok = await sendNative(title, body);
    if (ok) return;
    // Fall back to toast if native failed (e.g. permission denied)
  }
  showToast();
}
