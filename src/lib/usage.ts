/**
 * Persistent usage tracking.
 *
 * Saarthi accumulates tokens + cost over its lifetime. The current
 * session is also tracked separately. Persistence is via localStorage
 * (WebView2 keeps it across saarthi.exe restarts).
 *
 * Shape on disk:
 *   {
 *     lifetime: { tokens, cost, sessions },
 *     daily: { "YYYY-MM-DD": { tokens, cost } }
 *   }
 */

const KEY = "saarthi.usage.v1";

export interface UsageDay {
  tokens: number;
  cost: number;
}

export interface UsageStore {
  lifetime: { tokens: number; cost: number; sessions: number };
  daily: Record<string, UsageDay>;
  sessionStart?: string; // ISO timestamp
}

function todayKey(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(
    d.getDate()
  ).padStart(2, "0")}`;
}

function load(): UsageStore {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) return JSON.parse(raw);
  } catch {}
  return {
    lifetime: { tokens: 0, cost: 0, sessions: 0 },
    daily: {},
  };
}

function save(store: UsageStore): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(store));
  } catch {
    // ignore quota
  }
}

/** Increment lifetime + today's totals. Idempotent on duplicate calls. */
export function record(tokens: number, costUsd: number): void {
  if (!tokens && !costUsd) return;
  const store = load();
  const today = todayKey();
  const day = store.daily[today] ?? { tokens: 0, cost: 0 };
  day.tokens += tokens;
  day.cost += costUsd;
  store.daily[today] = day;
  store.lifetime.tokens += tokens;
  store.lifetime.cost += costUsd;
  save(store);
}

/** Mark a new session, bumping the session counter once per process. */
export function markSession(): void {
  const store = load();
  if (!store.sessionStart || isNewSession(store.sessionStart)) {
    store.sessionStart = new Date().toISOString();
    store.lifetime.sessions += 1;
    save(store);
  }
}

function isNewSession(prevIso: string): boolean {
  // Treat as a new session if > 10 min since the previous mark.
  try {
    const prev = new Date(prevIso).getTime();
    return Date.now() - prev > 10 * 60 * 1000;
  } catch {
    return true;
  }
}

export function getStore(): UsageStore {
  return load();
}

export function getToday(): UsageDay {
  const store = load();
  return store.daily[todayKey()] ?? { tokens: 0, cost: 0 };
}

export function getLifetime(): UsageStore["lifetime"] {
  return load().lifetime;
}

export function getRecentDays(n = 7): Array<{ date: string; usage: UsageDay }> {
  const store = load();
  const days: Array<{ date: string; usage: UsageDay }> = [];
  const today = new Date();
  for (let i = n - 1; i >= 0; i--) {
    const d = new Date(today);
    d.setDate(d.getDate() - i);
    const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(
      2,
      "0"
    )}-${String(d.getDate()).padStart(2, "0")}`;
    days.push({
      date: key,
      usage: store.daily[key] ?? { tokens: 0, cost: 0 },
    });
  }
  return days;
}

export function resetAll(): void {
  try {
    localStorage.removeItem(KEY);
  } catch {}
}
