/**
 * Layout templates — reusable blueprints for common multi-pane
 * workflows.
 *
 * Different from sessions (which capture "what I had open at point
 * in time"). A template is "what I want to open for X kind of work":
 * a code review needs Claude + the diff browser + a notes pane;
 * pair programming wants Claude on the left and Codex on the right.
 *
 * The {{workspace}} placeholder in a slot's cwd substitutes the
 * active pane's cwd at apply time — so the same template works for
 * any project you happen to be in.
 */

import { PROFILES, type Profile, getProfile } from "./profiles";

const KEY = "saarthi.templates.v1";

export interface TemplateSlot {
  profileId: string;
  /** Use "{{workspace}}" to inject the active workspace at apply time. */
  cwd?: string;
  customTitle?: string;
  /** Browser slots can specify a URL; supports {{workspace}} too. */
  url?: string;
}

export interface Template {
  id: string;
  name: string;
  description: string;
  glyph?: string;
  accent?: string;
  slots: TemplateSlot[];
  builtin?: boolean;
  createdAt: number;
  updatedAt: number;
}

const BUILTINS: Array<Omit<Template, "createdAt" | "updatedAt">> = [
  {
    id: "tpl-pair",
    name: "Pair programming",
    description: "Claude on the left, Codex on the right",
    glyph: "⫼",
    accent: "var(--saffron)",
    slots: [
      { profileId: "claude", cwd: "{{workspace}}" },
      { profileId: "codex", cwd: "{{workspace}}" },
    ],
    builtin: true,
  },
  {
    id: "tpl-review",
    name: "Code review",
    description: "Claude + a browser pane for diff/PR previews",
    glyph: "👁",
    accent: "var(--peacock-emerald)",
    slots: [
      { profileId: "claude", cwd: "{{workspace}}" },
      { profileId: "browser" },
    ],
    builtin: true,
  },
  {
    id: "tpl-debug",
    name: "Heavy debug",
    description: "Claude + Codex + browser + scratch shell",
    glyph: "🔍",
    accent: "var(--yashoda-gold)",
    slots: [
      { profileId: "claude", cwd: "{{workspace}}" },
      { profileId: "codex", cwd: "{{workspace}}" },
      { profileId: "browser" },
      { profileId: "pwsh", cwd: "{{workspace}}" },
    ],
    builtin: true,
  },
  {
    id: "tpl-parallel",
    name: "Parallel attempts",
    description: "Two parallel-worktree Claudes for branching experiments",
    glyph: "🌿",
    accent: "var(--peacock-emerald)",
    slots: [
      { profileId: "claude-parallel" },
      { profileId: "claude-parallel" },
    ],
    builtin: true,
  },
  {
    id: "tpl-scratch",
    name: "Scratch shells",
    description: "Three plain PowerShell panes for quick exploration",
    glyph: "▤",
    accent: "var(--fg-tertiary)",
    slots: [
      { profileId: "pwsh", cwd: "{{workspace}}" },
      { profileId: "pwsh", cwd: "{{workspace}}" },
      { profileId: "pwsh", cwd: "{{workspace}}" },
    ],
    builtin: true,
  },
];

let listeners = new Set<() => void>();

function loadRaw(): Template[] {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) return parsed as Template[];
    }
  } catch {
    // fall through
  }
  return [];
}

function persist(items: Template[]): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(items));
  } catch {
    // quota
  }
  for (const fn of listeners) fn();
}

function ensureBuiltins(stored: Template[]): Template[] {
  const have = new Set(stored.map((t) => t.id));
  const now = Date.now();
  const missing = BUILTINS.filter((b) => !have.has(b.id)).map((b) => ({
    ...b,
    createdAt: now,
    updatedAt: now,
  }));
  if (missing.length === 0) return stored;
  return [...stored, ...missing];
}

function load(): Template[] {
  const stored = loadRaw();
  if (stored.length === 0) {
    const now = Date.now();
    const seeded = BUILTINS.map((b) => ({
      ...b,
      createdAt: now,
      updatedAt: now,
    }));
    persist(seeded);
    return seeded;
  }
  const merged = ensureBuiltins(stored);
  if (merged.length !== stored.length) {
    persist(merged);
  }
  return merged;
}

// ──────────────────────────────────────────────────────────────────
// Public API
// ──────────────────────────────────────────────────────────────────

export function list(): Template[] {
  return load();
}

export function get(id: string): Template | undefined {
  return load().find((t) => t.id === id);
}

let seq = 0;
const newId = () =>
  `t-${Date.now().toString(36)}-${(seq++).toString(36)}`;

export interface CreateInput {
  name: string;
  description?: string;
  glyph?: string;
  accent?: string;
  slots: TemplateSlot[];
}

export function create(input: CreateInput): Template {
  const now = Date.now();
  const t: Template = {
    id: newId(),
    name: input.name.trim(),
    description: input.description?.trim() ?? "",
    glyph: input.glyph,
    accent: input.accent,
    slots: input.slots,
    createdAt: now,
    updatedAt: now,
  };
  const list = load();
  list.unshift(t);
  persist(list);
  return t;
}

export function update(
  id: string,
  patch: Partial<
    Pick<
      Template,
      "name" | "description" | "glyph" | "accent" | "slots"
    >
  >
): void {
  const items = load();
  const idx = items.findIndex((t) => t.id === id);
  if (idx < 0) return;
  items[idx] = { ...items[idx], ...patch, updatedAt: Date.now() };
  persist(items);
}

export function remove(id: string): boolean {
  const items = load();
  const target = items.find((t) => t.id === id);
  if (!target || target.builtin) return false;
  persist(items.filter((t) => t.id !== id));
  return true;
}

export function subscribe(fn: () => void): () => void {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
}

/**
 * Resolve a template's slots into concrete (Profile, cwd, extras)
 * tuples for App to spawn. Substitutes {{workspace}} against the
 * provided activeWorkspace path.
 */
export interface ResolvedSlot {
  profile: Profile;
  cwd?: string;
  url?: string;
  customTitle?: string;
}

export function resolveSlots(
  template: Template,
  activeWorkspace: string | null
): ResolvedSlot[] {
  const out: ResolvedSlot[] = [];
  for (const slot of template.slots) {
    const profile = getProfile(slot.profileId);
    if (!profile) continue;
    const resolved: ResolvedSlot = {
      profile,
      customTitle: slot.customTitle,
    };
    if (slot.cwd) {
      const expanded = expand(slot.cwd, activeWorkspace);
      if (expanded) resolved.cwd = expanded;
    }
    if (slot.url) {
      const expanded = expand(slot.url, activeWorkspace);
      if (expanded) resolved.url = expanded;
    }
    out.push(resolved);
  }
  return out;
}

function expand(template: string, workspace: string | null): string {
  return template.replace(/\{\{\s*workspace\s*\}\}/g, workspace ?? "");
}
