/**
 * Notes — the writing surface Saarthi was missing.
 *
 * Each note is an independent record: title + free-form body + an
 * optional workspace tag. Notes tagged to a workspace appear by
 * default when that workspace is active; "scratch" notes (no tag)
 * are always visible.
 *
 * Persistence: a single localStorage key holds the full list. List
 * is small (target <100 notes per user) so we re-serialize on every
 * edit — simpler than per-key storage, easier to back up.
 */

import { canonicalize } from "./workspaces";

const KEY = "saarthi.notes.v1";

export interface Note {
  id: string;
  title: string;
  body: string;
  /** Canonical absolute path of the workspace this belongs to. */
  workspacePath: string | null;
  pinned: boolean;
  createdAt: number;
  updatedAt: number;
}

function loadRaw(): Note[] {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) return parsed as Note[];
    }
  } catch {
    // fall through
  }
  return [];
}

function persist(notes: Note[]): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(notes));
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

let seq = 0;
const newId = () =>
  `n-${Date.now().toString(36)}-${(seq++).toString(36)}`;

// ──────────────────────────────────────────────────────────────────
// Public API
// ──────────────────────────────────────────────────────────────────

export function list(): Note[] {
  return loadRaw();
}

export function get(id: string): Note | undefined {
  return loadRaw().find((n) => n.id === id);
}

export interface CreateInput {
  title?: string;
  body?: string;
  workspacePath?: string | null;
}

export function create(input: CreateInput = {}): Note {
  const now = Date.now();
  const note: Note = {
    id: newId(),
    title: input.title?.trim() || untitled(),
    body: input.body ?? "",
    workspacePath: input.workspacePath
      ? canonicalize(input.workspacePath)
      : null,
    pinned: false,
    createdAt: now,
    updatedAt: now,
  };
  const notes = loadRaw();
  notes.unshift(note);
  persist(notes);
  return note;
}

export function update(
  id: string,
  patch: Partial<Pick<Note, "title" | "body" | "workspacePath" | "pinned">>
): void {
  const notes = loadRaw();
  const idx = notes.findIndex((n) => n.id === id);
  if (idx < 0) return;
  const cur = notes[idx];
  notes[idx] = {
    ...cur,
    ...patch,
    workspacePath:
      patch.workspacePath === undefined
        ? cur.workspacePath
        : patch.workspacePath
        ? canonicalize(patch.workspacePath)
        : null,
    updatedAt: Date.now(),
  };
  persist(notes);
}

export function remove(id: string): void {
  const notes = loadRaw().filter((n) => n.id !== id);
  persist(notes);
}

export function togglePin(id: string): void {
  const notes = loadRaw();
  const idx = notes.findIndex((n) => n.id === id);
  if (idx < 0) return;
  notes[idx] = {
    ...notes[idx],
    pinned: !notes[idx].pinned,
    updatedAt: Date.now(),
  };
  persist(notes);
}

function untitled(): string {
  const d = new Date();
  return `Note · ${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")} ${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
}

export function filterByWorkspace(
  notes: Note[],
  workspacePath: string | null,
  scope: "all" | "workspace" | "scratch"
): Note[] {
  if (scope === "all") return notes;
  if (scope === "scratch") return notes.filter((n) => !n.workspacePath);
  if (!workspacePath) return notes.filter((n) => !n.workspacePath);
  const key = canonicalize(workspacePath);
  return notes.filter((n) => n.workspacePath === key);
}

export function sortNotes(notes: Note[]): Note[] {
  return [...notes].sort((a, b) => {
    if (a.pinned !== b.pinned) return a.pinned ? -1 : 1;
    return b.updatedAt - a.updatedAt;
  });
}

export function wordCount(text: string): number {
  const trimmed = text.trim();
  if (!trimmed) return 0;
  return trimmed.split(/\s+/).length;
}
