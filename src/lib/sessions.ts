/**
 * Session persistence.
 *
 * Snapshots the current pane layout (profiles, titles, cwds) and
 * restores it on launch. One auto-saved "Last session" is updated
 * on every meaningful pane change; the user can also save named
 * sessions for explicit workflows (e.g., "saarthi-prod-debug").
 *
 * Parallel (worktree) panes are deliberately omitted from snapshots:
 * worktrees are ephemeral by design, and respawning them on launch
 * would clutter the user's repo with stale branches.
 */

import { type Pane } from "./panes";
import {
  type Profile,
  PROFILES,
  getProfile,
} from "./profiles";

const KEY = "saarthi.sessions.v1";
const AUTO_ID = "auto";
const MAX_NAMED = 20;

export interface PaneSnapshot {
  profileId: string;
  customTitle?: string;
  cwd?: string;
  url?: string;
}

export interface SessionSnapshot {
  id: string;
  name: string;
  panes: PaneSnapshot[];
  activeIdx: number;
  savedAt: number;
}

interface Store {
  auto: SessionSnapshot | null;
  named: SessionSnapshot[];
}

function loadStore(): Store {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Store;
      return {
        auto: parsed.auto ?? null,
        named: Array.isArray(parsed.named) ? parsed.named : [],
      };
    }
  } catch {
    // fall through to default
  }
  return { auto: null, named: [] };
}

function persist(s: Store): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(s));
  } catch {
    // quota — silently drop
  }
}

// ──────────────────────────────────────────────────────────────────
// Snapshot building
// ──────────────────────────────────────────────────────────────────

function derivePaneProfileId(p: Pane): string | null {
  if (p.kind === "browser") return "browser";
  // Match by (agent, shell) — exact pair wins, then fall back to shell.
  const exact = PROFILES.find(
    (pr) =>
      !pr.parallel &&
      (pr.agent ?? null) === (p.agent ?? null) &&
      pr.shell === p.shell
  );
  if (exact) return exact.id;
  const byShell = PROFILES.find(
    (pr) => !pr.parallel && pr.shell === p.shell && !pr.agent
  );
  return byShell?.id ?? null;
}

export function snapshotPane(p: Pane): PaneSnapshot | null {
  // Parallel panes get a fresh worktree each launch — skip them.
  if (p.worktreePath) return null;
  const profileId = derivePaneProfileId(p);
  if (!profileId) return null;
  return {
    profileId,
    customTitle: p.customTitle,
    cwd: p.cwd,
    url: p.url,
  };
}

function buildSnapshot(
  panes: Pane[],
  activeIdx: number
): { panes: PaneSnapshot[]; activeIdx: number } {
  const filteredIdxs: number[] = [];
  const out: PaneSnapshot[] = [];
  panes.forEach((p, i) => {
    const snap = snapshotPane(p);
    if (snap) {
      out.push(snap);
      filteredIdxs.push(i);
    }
  });
  // Map active index from the unfiltered list to the filtered one
  let newActive = filteredIdxs.indexOf(activeIdx);
  if (newActive < 0) newActive = 0;
  return { panes: out, activeIdx: newActive };
}

// ──────────────────────────────────────────────────────────────────
// Auto session
// ──────────────────────────────────────────────────────────────────

export function autoSnapshot(panes: Pane[], activeIdx: number): void {
  const built = buildSnapshot(panes, activeIdx);
  if (built.panes.length === 0) return; // don't overwrite with empty
  const store = loadStore();
  store.auto = {
    id: AUTO_ID,
    name: "Last session",
    panes: built.panes,
    activeIdx: built.activeIdx,
    savedAt: Date.now(),
  };
  persist(store);
}

export function getAutoSnapshot(): SessionSnapshot | null {
  return loadStore().auto;
}

export function clearAutoSnapshot(): void {
  const store = loadStore();
  store.auto = null;
  persist(store);
}

// ──────────────────────────────────────────────────────────────────
// Named sessions
// ──────────────────────────────────────────────────────────────────

let seq = 0;
const newId = () =>
  `s-${Date.now().toString(36)}-${(seq++).toString(36)}`;

export function saveNamed(
  name: string,
  panes: Pane[],
  activeIdx: number
): SessionSnapshot | null {
  const trimmed = name.trim();
  if (!trimmed) return null;
  const built = buildSnapshot(panes, activeIdx);
  if (built.panes.length === 0) return null;
  const snap: SessionSnapshot = {
    id: newId(),
    name: trimmed,
    panes: built.panes,
    activeIdx: built.activeIdx,
    savedAt: Date.now(),
  };
  const store = loadStore();
  store.named.unshift(snap);
  store.named = store.named.slice(0, MAX_NAMED);
  persist(store);
  return snap;
}

export function listNamed(): SessionSnapshot[] {
  return loadStore().named;
}

export function deleteNamed(id: string): void {
  const store = loadStore();
  store.named = store.named.filter((s) => s.id !== id);
  persist(store);
}

export function getById(id: string): SessionSnapshot | null {
  const store = loadStore();
  if (id === AUTO_ID) return store.auto;
  return store.named.find((s) => s.id === id) ?? null;
}

// ──────────────────────────────────────────────────────────────────
// Restore
// ──────────────────────────────────────────────────────────────────

export interface ResolvedSnapshot {
  profile: Profile;
  snapshot: PaneSnapshot;
}

export function resolveProfiles(snap: SessionSnapshot): ResolvedSnapshot[] {
  const out: ResolvedSnapshot[] = [];
  for (const s of snap.panes) {
    const profile = getProfile(s.profileId);
    if (profile) out.push({ profile, snapshot: s });
  }
  return out;
}
