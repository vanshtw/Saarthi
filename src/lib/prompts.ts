/**
 * Prompt library.
 *
 * User-curated snippets of agent instructions, fuzzy-searchable from
 * the PromptLibrary overlay (Ctrl+P). On select, the prompt body is
 * injected directly into the active pane's PTY input.
 *
 * Seeded with a starter set of cross-agent prompts so the library is
 * useful from first launch. Built-ins re-inject themselves if the
 * user deletes them — that's intentional; "reset" lives in settings.
 */

import { type AgentId } from "./agents";

const KEY = "saarthi.prompts.v1";

export interface Prompt {
  id: string;
  title: string;
  body: string;
  tags?: string[];
  agentHint?: AgentId;
  createdAt: number;
  updatedAt: number;
  builtin?: boolean;
  usageCount?: number;
  lastUsedAt?: number;
}

const BUILTINS: Array<Omit<Prompt, "createdAt" | "updatedAt">> = [
  {
    id: "builtin-explain",
    title: "Explain this code",
    body: "Explain what this code does, step by step. Highlight any non-obvious behavior, gotchas, or hidden assumptions a future reader would miss.",
    tags: ["explain", "review"],
    builtin: true,
  },
  {
    id: "builtin-tests",
    title: "Add tests",
    body: "Add unit tests for this code. Cover the happy path plus the edge cases I'm likely to forget. Use the testing framework already in this project — don't introduce a new one.",
    tags: ["tests", "tdd"],
    builtin: true,
  },
  {
    id: "builtin-bugs",
    title: "Find bugs",
    body: "Read this code carefully and list any bugs, edge cases, or correctness issues you can find. Don't speculate about style — only flag real issues. For each, quote the line and explain the failure mode.",
    tags: ["review", "debug"],
    builtin: true,
  },
  {
    id: "builtin-refactor",
    title: "Refactor for readability",
    body: "Refactor this code for readability without changing observable behavior. Keep the public API stable. After the diff, summarize the changes in one short paragraph.",
    tags: ["refactor"],
    builtin: true,
  },
  {
    id: "builtin-plan",
    title: "Plan only — no code",
    body: "Don't write any code yet. Output a step-by-step plan as a numbered list, with one line per step. I'll review and approve before you implement.",
    tags: ["plan"],
    builtin: true,
  },
  {
    id: "builtin-commit",
    title: "Write commit message",
    body: "Generate a concise commit message for the staged changes. Use imperative mood. First line ≤72 chars. Add a body paragraph only if non-obvious motivation needs explaining.",
    tags: ["git", "commit"],
    builtin: true,
  },
  {
    id: "builtin-review-pr",
    title: "Review my pull request",
    body: "Review my pending changes on this branch. Flag: (1) bugs, (2) breaking changes, (3) tests I should add, (4) docs that should be updated. Keep feedback specific and actionable — quote the line you're reacting to.",
    tags: ["review", "pr"],
    builtin: true,
  },
  {
    id: "builtin-perf",
    title: "Spot performance issues",
    body: "Scan this code for performance problems: unnecessary work, N+1 queries, allocations in hot loops, missing memoization, blocking I/O on the main thread. Suggest concrete fixes.",
    tags: ["perf"],
    builtin: true,
  },
  {
    id: "builtin-security",
    title: "Security audit",
    body: "Audit this code for security issues — injection, XSS, SSRF, auth bypass, path traversal, unsafe deserialization, missing validation at trust boundaries. Quote the vulnerable line. No theoretical-only concerns.",
    tags: ["security", "review"],
    builtin: true,
  },
  {
    id: "builtin-document",
    title: "Document this module",
    body: "Add concise docstrings for the public symbols in this module. Focus on WHY (constraints, invariants, gotchas) — names already convey WHAT. No trivial 'returns the X' lines.",
    tags: ["docs"],
    builtin: true,
  },
];

let listeners = new Set<() => void>();

function loadRaw(): Prompt[] {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) return parsed as Prompt[];
    }
  } catch {
    // fall through
  }
  return [];
}

function persist(prompts: Prompt[]): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(prompts));
  } catch {
    // quota
  }
  for (const fn of listeners) fn();
}

function ensureBuiltins(stored: Prompt[]): Prompt[] {
  const have = new Set(stored.map((p) => p.id));
  const now = Date.now();
  const missing = BUILTINS.filter((b) => !have.has(b.id)).map((b) => ({
    ...b,
    createdAt: now,
    updatedAt: now,
  }));
  if (missing.length === 0) return stored;
  // Built-ins appear at the END so the user's recently-edited ones stay on top.
  return [...stored, ...missing];
}

function load(): Prompt[] {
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

export function list(): Prompt[] {
  return load();
}

export function get(id: string): Prompt | undefined {
  return load().find((p) => p.id === id);
}

let seq = 0;
const newId = () =>
  `p-${Date.now().toString(36)}-${(seq++).toString(36)}`;

export interface CreateInput {
  title: string;
  body: string;
  tags?: string[];
}

export function create(input: CreateInput): Prompt {
  const now = Date.now();
  const p: Prompt = {
    id: newId(),
    title: input.title.trim(),
    body: input.body,
    tags: input.tags,
    createdAt: now,
    updatedAt: now,
  };
  const prompts = load();
  prompts.unshift(p);
  persist(prompts);
  return p;
}

export function update(
  id: string,
  patch: Partial<Pick<Prompt, "title" | "body" | "tags">>
): void {
  const prompts = load();
  const idx = prompts.findIndex((p) => p.id === id);
  if (idx < 0) return;
  prompts[idx] = { ...prompts[idx], ...patch, updatedAt: Date.now() };
  persist(prompts);
}

export function remove(id: string): boolean {
  const prompts = load();
  const target = prompts.find((p) => p.id === id);
  if (!target) return false;
  if (target.builtin) return false; // built-ins protected
  persist(prompts.filter((p) => p.id !== id));
  return true;
}

export function markUsed(id: string): void {
  const prompts = load();
  const idx = prompts.findIndex((p) => p.id === id);
  if (idx < 0) return;
  prompts[idx] = {
    ...prompts[idx],
    usageCount: (prompts[idx].usageCount ?? 0) + 1,
    lastUsedAt: Date.now(),
  };
  persist(prompts);
}

export function resetBuiltins(): void {
  const now = Date.now();
  // Preserve user-created prompts; reset built-ins to seed defaults.
  const prompts = load().filter((p) => !p.builtin);
  const seeded = BUILTINS.map((b) => ({
    ...b,
    createdAt: now,
    updatedAt: now,
  }));
  persist([...prompts, ...seeded]);
}

export function subscribe(fn: () => void): () => void {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
}

// ──────────────────────────────────────────────────────────────────
// Fuzzy filter (lighter than commands.ts since prompts also match body)
// ──────────────────────────────────────────────────────────────────

export function filterPrompts(prompts: Prompt[], q: string): Prompt[] {
  const trimmed = q.trim();
  if (!trimmed) {
    // Default order: recently-used first, then by updatedAt
    return [...prompts].sort((a, b) => {
      const aU = a.lastUsedAt ?? 0;
      const bU = b.lastUsedAt ?? 0;
      if (aU !== bU) return bU - aU;
      return b.updatedAt - a.updatedAt;
    });
  }
  const lower = trimmed.toLowerCase();
  return prompts
    .map((p) => ({ p, score: scorePrompt(p, lower) }))
    .filter((s) => s.score > 0)
    .sort((a, b) => b.score - a.score)
    .map((s) => s.p);
}

function scorePrompt(p: Prompt, q: string): number {
  const title = p.title.toLowerCase();
  const body = p.body.toLowerCase();
  const tags = (p.tags ?? []).join(" ").toLowerCase();

  if (title === q) return 10000;
  if (title.startsWith(q)) return 5000;
  if (title.includes(q)) return 2000;
  if (tags.includes(q)) return 800;
  if (body.includes(q)) return 200;

  // Subsequence match on title as last resort
  let qi = 0;
  for (let ti = 0; ti < title.length && qi < q.length; ti++) {
    if (title[ti] === q[qi]) qi += 1;
  }
  if (qi === q.length) return 50;
  return 0;
}
