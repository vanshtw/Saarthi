/**
 * Persistence layer. Uses tauri-plugin-store when running under Tauri,
 * falls back to localStorage when running in the browser (vite dev only).
 */

const LS_PREFIX = "saarthi.";

interface Settings {
  hasSeenWelcome: boolean;
  hasSeenTour: boolean;
  hasSeededDefaults: boolean;
  /** First-name the user chose on first launch. Empty until they
   *  enter it in the DailyWelcome prompt. We never re-prompt — if the
   *  user wants to change it, they edit it in the Settings overlay. */
  userName: string;
  theme: "dark" | "light";
  defaultShell: "pwsh" | "powershell" | "cmd" | "wsl";
  reducedMotion: boolean;
  idleNotify: boolean;
  idleThresholdSec: number;
  closeToTray: boolean;
  nativeNotifications: boolean;
}

const DEFAULTS: Settings = {
  hasSeenWelcome: false,
  hasSeenTour: false,
  hasSeededDefaults: false,
  userName: "",
  theme: "dark",
  defaultShell: "pwsh",
  reducedMotion: false,
  idleNotify: false,
  idleThresholdSec: 8,
  closeToTray: true,
  nativeNotifications: true,
};

function lsGet<K extends keyof Settings>(key: K): Settings[K] {
  try {
    const raw = localStorage.getItem(LS_PREFIX + key);
    return raw === null ? DEFAULTS[key] : (JSON.parse(raw) as Settings[K]);
  } catch {
    return DEFAULTS[key];
  }
}

const listeners = new Set<(key: keyof Settings) => void>();

function lsSet<K extends keyof Settings>(key: K, value: Settings[K]) {
  try {
    localStorage.setItem(LS_PREFIX + key, JSON.stringify(value));
  } catch {
    // ignore quota errors
  }
  for (const fn of listeners) fn(key);
}

function subscribe(fn: (key: keyof Settings) => void): () => void {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
}

export const settings = {
  get: lsGet,
  set: lsSet,
  subscribe,
  reset: () => {
    Object.keys(DEFAULTS).forEach((k) =>
      localStorage.removeItem(LS_PREFIX + k)
    );
    for (const fn of listeners) fn("hasSeenWelcome");
  },
};
