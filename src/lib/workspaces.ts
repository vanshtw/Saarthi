/**
 * Workspace folder registry.
 *
 * A workspace is just a folder path the user cares about — typically
 * a project root. Saarthi auto-tracks every cwd a pane spawns in
 * (recents), and lets the user pin specific folders for quick access.
 *
 * Storage:
 *   { pinned: WorkspaceEntry[], recents: WorkspaceEntry[] }
 *
 * Pinned ordering is user-controlled (top-of-list = top-of-pin).
 * Recents are rolling, capped at 20.
 */

const KEY = "saarthi.workspaces.v1";
const MAX_RECENTS = 20;

export interface WorkspaceEntry {
  path: string;            // absolute, the canonical key
  name?: string;           // optional user-given alias
  /** Preferred profile id for one-click open (e.g., "claude" instead of "pwsh"). */
  defaultProfileId?: string;
  lastAccessedAt: number;
  visits: number;
}

interface Store {
  pinned: WorkspaceEntry[];
  recents: WorkspaceEntry[];
}

function loadRaw(): Store {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Store;
      return {
        pinned: Array.isArray(parsed.pinned) ? parsed.pinned : [],
        recents: Array.isArray(parsed.recents) ? parsed.recents : [],
      };
    }
  } catch {
    // ignore
  }
  return { pinned: [], recents: [] };
}

function persist(s: Store): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(s));
  } catch {
    // quota
  }
  for (const fn of listeners) fn();
}

const listeners = new Set<() => void>();

export function subscribe(fn: () => void): () => void {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
}

// ──────────────────────────────────────────────────────────────────
// Public API
// ──────────────────────────────────────────────────────────────────

export function getStore(): Store {
  return loadRaw();
}

export function listPinned(): WorkspaceEntry[] {
  return loadRaw().pinned;
}

export function listRecents(): WorkspaceEntry[] {
  return loadRaw().recents;
}

/** Normalize a path to a stable key (lowercase drive letter on Windows). */
export function canonicalize(path: string): string {
  const trimmed = path.trim().replace(/[/\\]+$/g, "");
  if (/^[a-zA-Z]:/.test(trimmed)) {
    return trimmed[0].toUpperCase() + trimmed.slice(1);
  }
  return trimmed;
}

/** Pulls the trailing folder name out of an absolute path. */
export function folderName(path: string): string {
  const norm = path.replace(/\\/g, "/").replace(/\/+$/, "");
  const i = norm.lastIndexOf("/");
  return i >= 0 ? norm.slice(i + 1) : norm;
}

/**
 * Record that a pane just spawned in this folder. Bumps it to the top
 * of recents (or updates the pinned entry's timestamp if already
 * pinned). No-op for empty/invalid paths.
 */
export function touch(path: string): void {
  if (!path || !path.trim()) return;
  const key = canonicalize(path);
  const s = loadRaw();
  const now = Date.now();

  // Pinned takes priority — bump timestamp + visits but don't move
  // its position (pinned ordering is user-controlled).
  const pinnedIdx = s.pinned.findIndex((e) => canonicalize(e.path) === key);
  if (pinnedIdx >= 0) {
    s.pinned[pinnedIdx] = {
      ...s.pinned[pinnedIdx],
      lastAccessedAt: now,
      visits: (s.pinned[pinnedIdx].visits ?? 0) + 1,
    };
    persist(s);
    return;
  }

  // Otherwise update recents: dedupe by canonical key, move to front.
  const existing = s.recents.find((e) => canonicalize(e.path) === key);
  const entry: WorkspaceEntry = {
    path: key,
    name: existing?.name,
    lastAccessedAt: now,
    visits: (existing?.visits ?? 0) + 1,
  };
  s.recents = [entry, ...s.recents.filter((e) => canonicalize(e.path) !== key)];
  s.recents = s.recents.slice(0, MAX_RECENTS);
  persist(s);
}

/** Move a recent to pinned (or no-op if already pinned). */
export function pin(path: string): void {
  const key = canonicalize(path);
  const s = loadRaw();
  const alreadyPinned = s.pinned.some((e) => canonicalize(e.path) === key);
  if (alreadyPinned) return;

  const fromRecent = s.recents.find((e) => canonicalize(e.path) === key);
  const entry: WorkspaceEntry = fromRecent ?? {
    path: key,
    lastAccessedAt: Date.now(),
    visits: 1,
  };
  s.pinned.unshift(entry);
  s.recents = s.recents.filter((e) => canonicalize(e.path) !== key);
  persist(s);
}

/** Unpin → moves back to recents (front). */
export function unpin(path: string): void {
  const key = canonicalize(path);
  const s = loadRaw();
  const entry = s.pinned.find((e) => canonicalize(e.path) === key);
  if (!entry) return;
  s.pinned = s.pinned.filter((e) => canonicalize(e.path) !== key);
  s.recents = [entry, ...s.recents.filter((e) => canonicalize(e.path) !== key)];
  s.recents = s.recents.slice(0, MAX_RECENTS);
  persist(s);
}

export function rename(path: string, name: string): void {
  const key = canonicalize(path);
  const s = loadRaw();
  const trimmed = name.trim();
  const apply = (arr: WorkspaceEntry[]) =>
    arr.map((e) =>
      canonicalize(e.path) === key
        ? { ...e, name: trimmed || undefined }
        : e
    );
  s.pinned = apply(s.pinned);
  s.recents = apply(s.recents);
  persist(s);
}

/** Set the workspace's preferred profile for one-click open. */
export function setDefaultProfile(
  path: string,
  profileId: string | null
): void {
  const key = canonicalize(path);
  const s = loadRaw();
  const apply = (arr: WorkspaceEntry[]) =>
    arr.map((e) =>
      canonicalize(e.path) === key
        ? { ...e, defaultProfileId: profileId ?? undefined }
        : e
    );
  s.pinned = apply(s.pinned);
  s.recents = apply(s.recents);
  persist(s);
}

export function get(path: string): WorkspaceEntry | undefined {
  const key = canonicalize(path);
  const s = loadRaw();
  return (
    s.pinned.find((e) => canonicalize(e.path) === key) ??
    s.recents.find((e) => canonicalize(e.path) === key)
  );
}

export function removeRecent(path: string): void {
  const key = canonicalize(path);
  const s = loadRaw();
  s.recents = s.recents.filter((e) => canonicalize(e.path) !== key);
  persist(s);
}

export function clearRecents(): void {
  const s = loadRaw();
  s.recents = [];
  persist(s);
}

export function isPinned(path: string): boolean {
  const key = canonicalize(path);
  return loadRaw().pinned.some((e) => canonicalize(e.path) === key);
}
