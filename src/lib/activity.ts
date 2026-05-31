/**
 * Lightweight audit log. Persists recent significant block events to
 * localStorage so the user can scroll back through "what did the
 * agent do?" across sessions.
 *
 * Capped at 1000 entries (rolling). One write per event; recovery is
 * trivial because each entry is self-contained.
 */

const KEY = "saarthi.activity.v1";
const MAX_ENTRIES = 1000;

export type ActivityKind =
  | "tool-call"
  | "plan"
  | "file-edit"
  | "usage"
  | "user-input"
  | "session-start"
  | "pane-spawn"
  | "pane-close";

export interface ActivityEntry {
  id: string;
  ts: number;
  kind: ActivityKind;
  paneId?: string;
  paneTitle?: string;
  agent?: string;
  summary: string;
  /** Optional structured payload (tool args, plan items, etc). */
  meta?: Record<string, unknown>;
}

function load(): ActivityEntry[] {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) {
      const arr = JSON.parse(raw);
      if (Array.isArray(arr)) return arr;
    }
  } catch {}
  return [];
}

function save(list: ActivityEntry[]): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(list));
  } catch {
    // quota exceeded — trim and retry once
    try {
      localStorage.setItem(
        KEY,
        JSON.stringify(list.slice(-Math.floor(MAX_ENTRIES / 2)))
      );
    } catch {
      // give up silently
    }
  }
}

let seq = 0;
const nextId = () =>
  `a${Date.now().toString(36)}-${(seq++).toString(36)}`;

const listeners = new Set<(entries: ActivityEntry[]) => void>();

function emit() {
  const all = load();
  for (const fn of listeners) fn(all);
}

export function subscribe(fn: (entries: ActivityEntry[]) => void): () => void {
  listeners.add(fn);
  fn(load());
  return () => {
    listeners.delete(fn);
  };
}

export function log(entry: Omit<ActivityEntry, "id" | "ts">): void {
  const list = load();
  list.push({ id: nextId(), ts: Date.now(), ...entry });
  if (list.length > MAX_ENTRIES) list.splice(0, list.length - MAX_ENTRIES);
  save(list);
  emit();
}

export function all(): ActivityEntry[] {
  return load();
}

export function clear(): void {
  try {
    localStorage.removeItem(KEY);
  } catch {}
  emit();
}
