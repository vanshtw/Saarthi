/**
 * Backup + restore.
 *
 * Everything Saarthi remembers locally is stored in localStorage
 * keys prefixed `saarthi.` (settings, sessions, prompts, workspaces,
 * quick commands, usage history, activity log). This module bundles
 * all of them into one JSON blob the user can stash, sync, or move
 * to another machine.
 *
 * The bundle includes:
 *   - version: 1 (forward-compat hook)
 *   - createdAt: ISO timestamp
 *   - data: { "<key>": <parsed JSON value> }
 *
 * Import is strict about the envelope shape but lenient about the
 * inner data: we just write keys verbatim. Older Saarthi may not
 * recognize new keys, but no harm done.
 */

const PREFIX = "saarthi.";
const VERSION = 1;

export interface Backup {
  version: number;
  createdAt: string;
  appVersion: string;
  data: Record<string, unknown>;
}

export interface RestoreResult {
  written: number;
  skipped: number;
  errors: string[];
}

export function createBackup(): Backup {
  const data: Record<string, unknown> = {};
  for (let i = 0; i < localStorage.length; i++) {
    const key = localStorage.key(i);
    if (!key || !key.startsWith(PREFIX)) continue;
    const raw = localStorage.getItem(key);
    if (raw === null) continue;
    try {
      data[key] = JSON.parse(raw);
    } catch {
      // not JSON — preserve as string
      data[key] = raw;
    }
  }
  return {
    version: VERSION,
    createdAt: new Date().toISOString(),
    appVersion: "0.1.0",
    data,
  };
}

export function serializeBackup(b: Backup): string {
  return JSON.stringify(b, null, 2);
}

export function parseBackup(raw: string): Backup {
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    throw new Error("not valid JSON");
  }
  if (typeof parsed !== "object" || parsed === null) {
    throw new Error("backup must be a JSON object");
  }
  const obj = parsed as Record<string, unknown>;
  if (typeof obj.version !== "number") {
    throw new Error("missing 'version' field");
  }
  if (obj.version > VERSION) {
    throw new Error(
      `backup version ${obj.version} is newer than this Saarthi (${VERSION})`
    );
  }
  if (typeof obj.data !== "object" || obj.data === null) {
    throw new Error("missing or invalid 'data' field");
  }
  return {
    version: obj.version,
    createdAt: String(obj.createdAt ?? ""),
    appVersion: String(obj.appVersion ?? "?"),
    data: obj.data as Record<string, unknown>,
  };
}

export function applyBackup(b: Backup, opts: { merge?: boolean } = {}): RestoreResult {
  const result: RestoreResult = {
    written: 0,
    skipped: 0,
    errors: [],
  };

  // If not merging, clear existing saarthi.* keys first.
  if (!opts.merge) {
    const toDelete: string[] = [];
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i);
      if (key && key.startsWith(PREFIX)) toDelete.push(key);
    }
    for (const k of toDelete) {
      try {
        localStorage.removeItem(k);
      } catch {
        result.errors.push(`couldn't clear ${k}`);
      }
    }
  }

  // Apply incoming data.
  for (const [key, value] of Object.entries(b.data)) {
    if (!key.startsWith(PREFIX)) {
      result.skipped += 1;
      continue;
    }
    try {
      const raw = typeof value === "string" ? value : JSON.stringify(value);
      localStorage.setItem(key, raw);
      result.written += 1;
    } catch (e) {
      result.errors.push(`${key}: ${String(e)}`);
    }
  }

  return result;
}

export function summarizeBackup(b: Backup): string {
  const keys = Object.keys(b.data);
  if (keys.length === 0) return "empty backup";
  const counts = new Map<string, number>();
  for (const k of keys) {
    const slug = k.replace(PREFIX, "").split(".")[0];
    counts.set(slug, (counts.get(slug) ?? 0) + 1);
  }
  return Array.from(counts.keys()).join(" · ");
}
