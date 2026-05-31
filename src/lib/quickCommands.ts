/**
 * Quick command library — saved shell snippets the user fires into
 * the active pane with one keystroke (Ctrl+R). Unlike prompts, these
 * auto-execute (we append \r), and they target plain shells, not
 * agents (though they work in agent panes too — the agent just sees
 * a shell-like instruction).
 *
 * Seeded with a starter pack of dev commands. Built-ins reseed if
 * deleted. Variable resolution ({{cwd}}, {{branch}}, etc.) runs at
 * execution time, same as prompts.
 */

const KEY = "saarthi.quickCommands.v1";

export interface QuickCommand {
  id: string;
  title: string;
  body: string;
  tags?: string[];
  /**
   * When true, the body is sent without trailing \\r so the user can
   * tweak it before pressing Enter. Defaults to false (auto-execute).
   */
  manualSubmit?: boolean;
  createdAt: number;
  updatedAt: number;
  builtin?: boolean;
  usageCount?: number;
  lastUsedAt?: number;
}

const BUILTINS: Array<Omit<QuickCommand, "createdAt" | "updatedAt">> = [
  {
    id: "qc-git-status",
    title: "git status",
    body: "git status",
    tags: ["git"],
    builtin: true,
  },
  {
    id: "qc-git-log",
    title: "git log (last 10)",
    body: "git log --oneline -10",
    tags: ["git", "log"],
    builtin: true,
  },
  {
    id: "qc-git-diff",
    title: "git diff",
    body: "git diff",
    tags: ["git"],
    builtin: true,
  },
  {
    id: "qc-git-branch",
    title: "current branch",
    body: "git rev-parse --abbrev-ref HEAD",
    tags: ["git"],
    builtin: true,
  },
  {
    id: "qc-npm-install",
    title: "npm install",
    body: "npm install",
    tags: ["npm", "node"],
    builtin: true,
  },
  {
    id: "qc-npm-test",
    title: "npm test",
    body: "npm test",
    tags: ["npm", "test"],
    builtin: true,
  },
  {
    id: "qc-npm-dev",
    title: "npm run dev",
    body: "npm run dev",
    tags: ["npm", "dev"],
    builtin: true,
  },
  {
    id: "qc-npm-build",
    title: "npm run build",
    body: "npm run build",
    tags: ["npm", "build"],
    builtin: true,
  },
  {
    id: "qc-cargo-check",
    title: "cargo check",
    body: "cargo check",
    tags: ["rust", "cargo"],
    builtin: true,
  },
  {
    id: "qc-cargo-test",
    title: "cargo test",
    body: "cargo test",
    tags: ["rust", "cargo", "test"],
    builtin: true,
  },
  {
    id: "qc-tauri-dev",
    title: "tauri dev",
    body: "npm run tauri:dev",
    tags: ["tauri", "saarthi"],
    builtin: true,
  },
  {
    id: "qc-ls",
    title: "list dir",
    body: "Get-ChildItem",
    tags: ["pwsh", "shell"],
    builtin: true,
  },
  {
    id: "qc-pwd",
    title: "pwd",
    body: "$PWD.Path",
    tags: ["pwsh", "shell"],
    builtin: true,
  },
  {
    id: "qc-branch-context",
    title: "what am I working on",
    body: "git status -sb; git log --oneline -5",
    tags: ["git", "context"],
    builtin: true,
  },
];

let listeners = new Set<() => void>();

function loadRaw(): QuickCommand[] {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) return parsed as QuickCommand[];
    }
  } catch {
    // fall through
  }
  return [];
}

function persist(cmds: QuickCommand[]): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(cmds));
  } catch {
    // quota
  }
  for (const fn of listeners) fn();
}

function ensureBuiltins(stored: QuickCommand[]): QuickCommand[] {
  const have = new Set(stored.map((q) => q.id));
  const now = Date.now();
  const missing = BUILTINS.filter((b) => !have.has(b.id)).map((b) => ({
    ...b,
    createdAt: now,
    updatedAt: now,
  }));
  if (missing.length === 0) return stored;
  return [...stored, ...missing];
}

function load(): QuickCommand[] {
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

export function list(): QuickCommand[] {
  return load();
}

export function get(id: string): QuickCommand | undefined {
  return load().find((q) => q.id === id);
}

let seq = 0;
const newId = () => `qc-${Date.now().toString(36)}-${(seq++).toString(36)}`;

export interface CreateInput {
  title: string;
  body: string;
  tags?: string[];
  manualSubmit?: boolean;
}

export function create(input: CreateInput): QuickCommand {
  const now = Date.now();
  const q: QuickCommand = {
    id: newId(),
    title: input.title.trim(),
    body: input.body,
    tags: input.tags,
    manualSubmit: input.manualSubmit,
    createdAt: now,
    updatedAt: now,
  };
  const cmds = load();
  cmds.unshift(q);
  persist(cmds);
  return q;
}

export function update(
  id: string,
  patch: Partial<Pick<QuickCommand, "title" | "body" | "tags" | "manualSubmit">>
): void {
  const cmds = load();
  const idx = cmds.findIndex((q) => q.id === id);
  if (idx < 0) return;
  cmds[idx] = { ...cmds[idx], ...patch, updatedAt: Date.now() };
  persist(cmds);
}

export function remove(id: string): boolean {
  const cmds = load();
  const target = cmds.find((q) => q.id === id);
  if (!target || target.builtin) return false;
  persist(cmds.filter((q) => q.id !== id));
  return true;
}

export function markUsed(id: string): void {
  const cmds = load();
  const idx = cmds.findIndex((q) => q.id === id);
  if (idx < 0) return;
  cmds[idx] = {
    ...cmds[idx],
    usageCount: (cmds[idx].usageCount ?? 0) + 1,
    lastUsedAt: Date.now(),
  };
  persist(cmds);
}

export function subscribe(fn: () => void): () => void {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

export function filterCommands(
  cmds: QuickCommand[],
  q: string
): QuickCommand[] {
  const trimmed = q.trim();
  if (!trimmed) {
    return [...cmds].sort((a, b) => {
      const aU = a.lastUsedAt ?? 0;
      const bU = b.lastUsedAt ?? 0;
      if (aU !== bU) return bU - aU;
      return b.updatedAt - a.updatedAt;
    });
  }
  const lower = trimmed.toLowerCase();
  return cmds
    .map((q) => ({ q, score: scoreCmd(q, lower) }))
    .filter((s) => s.score > 0)
    .sort((a, b) => b.score - a.score)
    .map((s) => s.q);
}

function scoreCmd(q: QuickCommand, query: string): number {
  const title = q.title.toLowerCase();
  const body = q.body.toLowerCase();
  const tags = (q.tags ?? []).join(" ").toLowerCase();
  if (title === query) return 10000;
  if (title.startsWith(query)) return 5000;
  if (title.includes(query)) return 2000;
  if (body.startsWith(query)) return 1500;
  if (tags.includes(query)) return 800;
  if (body.includes(query)) return 200;
  let qi = 0;
  for (let ti = 0; ti < title.length && qi < query.length; ti++) {
    if (title[ti] === query[qi]) qi += 1;
  }
  if (qi === query.length) return 50;
  return 0;
}
