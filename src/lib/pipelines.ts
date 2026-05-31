/**
 * Pipelines — rules that make panes react to each other.
 *
 * A pipeline rule fires when:
 *   1. A block of a specific kind appears in a source pane
 *   2. (Optionally) the block's text matches a regex
 *   3. The rule's cooldown has elapsed since its last fire
 *
 * On fire, the rule writes its `body` (with {{vars}} substitution)
 * into one or more target panes' PTYs. Targets can be "all-others",
 * "all-agents", or a specific agent id.
 *
 * Built-in examples are disabled by default — they exist as templates
 * the user can clone and tweak. The actual runner is in pipelineRunner.ts.
 */

import { type AgentId } from "./agents";
import { type BlockKind } from "./blockParser";

const KEY = "saarthi.pipelines.v1";

export type SourceFilter = "any" | AgentId;
export type TargetSelector =
  | "all-agents"
  | "all-others"
  | { agent: AgentId };

export interface PipelineRule {
  id: string;
  name: string;
  description?: string;
  enabled: boolean;
  /** Match: source pane filter. */
  source: SourceFilter;
  /** Match: which kind of block fires the rule. */
  blockKind: BlockKind;
  /** Optional regex against the block's text representation. */
  pattern?: string;
  /** Action: where the body lands. */
  target: TargetSelector;
  /** Action: text to send (supports {{source_pane}}, {{block_summary}}). */
  body: string;
  /** Append "\\r" so the receiving shell auto-submits. */
  autoSubmit: boolean;
  /** Don't fire more often than this. */
  cooldownMs: number;
  createdAt: number;
  updatedAt: number;
  builtin?: boolean;
  /** Stats. */
  fires: number;
  lastFiredAt: number | null;
}

const BUILTINS: Array<
  Omit<PipelineRule, "createdAt" | "updatedAt" | "fires" | "lastFiredAt">
> = [
  {
    id: "p-builtin-plan-review",
    name: "Claude plan → Codex review",
    description:
      "When Claude emits a plan, ask Codex to review it.",
    enabled: false,
    source: "claude-code",
    blockKind: "plan",
    target: { agent: "codex" },
    body:
      "Claude just produced this plan in {{source_pane}}. Read it and flag any steps that look wrong, risky, or missing.",
    autoSubmit: false,
    cooldownMs: 30_000,
    builtin: true,
  },
  {
    id: "p-builtin-edit-test",
    name: "On file edit → run tests",
    description:
      "After any agent edits a file, drop a 'run the tests' nudge into the next agent pane.",
    enabled: false,
    source: "any",
    blockKind: "file-edit",
    target: "all-others",
    body:
      "{{source_pane}} just edited a file. Run the test suite and report failures.",
    autoSubmit: false,
    cooldownMs: 60_000,
    builtin: true,
  },
  {
    id: "p-builtin-cost-warn",
    name: "Cost spike warning",
    description:
      "When an agent block reports usage above a threshold, broadcast a frugality reminder.",
    enabled: false,
    source: "any",
    blockKind: "usage",
    pattern: "\\$0\\.\\d{2,}",
    target: "all-others",
    body: "{{source_pane}} is racking up cost — consider compacting context.",
    autoSubmit: false,
    cooldownMs: 120_000,
    builtin: true,
  },
];

const listeners = new Set<() => void>();

function loadRaw(): PipelineRule[] {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) return parsed as PipelineRule[];
    }
  } catch {
    // fall through
  }
  return [];
}

function persist(items: PipelineRule[]): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(items));
  } catch {
    // quota
  }
  for (const fn of listeners) fn();
}

function ensureBuiltins(stored: PipelineRule[]): PipelineRule[] {
  const have = new Set(stored.map((r) => r.id));
  const now = Date.now();
  const missing = BUILTINS.filter((b) => !have.has(b.id)).map((b) => ({
    ...b,
    createdAt: now,
    updatedAt: now,
    fires: 0,
    lastFiredAt: null,
  }));
  if (missing.length === 0) return stored;
  return [...stored, ...missing];
}

function load(): PipelineRule[] {
  const stored = loadRaw();
  if (stored.length === 0) {
    const now = Date.now();
    const seeded = BUILTINS.map((b) => ({
      ...b,
      createdAt: now,
      updatedAt: now,
      fires: 0,
      lastFiredAt: null,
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

export function list(): PipelineRule[] {
  return load();
}

export function get(id: string): PipelineRule | undefined {
  return load().find((r) => r.id === id);
}

let seq = 0;
const newId = () =>
  `p-${Date.now().toString(36)}-${(seq++).toString(36)}`;

export interface CreateInput {
  name: string;
  description?: string;
  source: SourceFilter;
  blockKind: BlockKind;
  pattern?: string;
  target: TargetSelector;
  body: string;
  autoSubmit?: boolean;
  cooldownMs?: number;
  enabled?: boolean;
}

export function create(input: CreateInput): PipelineRule {
  const now = Date.now();
  const rule: PipelineRule = {
    id: newId(),
    name: input.name.trim(),
    description: input.description,
    enabled: input.enabled ?? true,
    source: input.source,
    blockKind: input.blockKind,
    pattern: input.pattern,
    target: input.target,
    body: input.body,
    autoSubmit: input.autoSubmit ?? false,
    cooldownMs: input.cooldownMs ?? 30_000,
    createdAt: now,
    updatedAt: now,
    fires: 0,
    lastFiredAt: null,
  };
  const items = load();
  items.unshift(rule);
  persist(items);
  return rule;
}

export function update(
  id: string,
  patch: Partial<
    Pick<
      PipelineRule,
      | "name"
      | "description"
      | "enabled"
      | "source"
      | "blockKind"
      | "pattern"
      | "target"
      | "body"
      | "autoSubmit"
      | "cooldownMs"
    >
  >
): void {
  const items = load();
  const idx = items.findIndex((r) => r.id === id);
  if (idx < 0) return;
  items[idx] = { ...items[idx], ...patch, updatedAt: Date.now() };
  persist(items);
}

export function setEnabled(id: string, enabled: boolean): void {
  update(id, { enabled });
}

export function clone(id: string): PipelineRule | null {
  const src = get(id);
  if (!src) return null;
  return create({
    name: `${src.name} (copy)`,
    description: src.description,
    source: src.source,
    blockKind: src.blockKind,
    pattern: src.pattern,
    target: src.target,
    body: src.body,
    autoSubmit: src.autoSubmit,
    cooldownMs: src.cooldownMs,
    enabled: false,
  });
}

export function remove(id: string): boolean {
  const items = load();
  const target = items.find((r) => r.id === id);
  if (!target || target.builtin) return false;
  persist(items.filter((r) => r.id !== id));
  return true;
}

export function bumpFireStats(id: string): void {
  const items = load();
  const idx = items.findIndex((r) => r.id === id);
  if (idx < 0) return;
  items[idx] = {
    ...items[idx],
    fires: items[idx].fires + 1,
    lastFiredAt: Date.now(),
  };
  persist(items);
}

export function subscribe(fn: () => void): () => void {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
}

export function describeTarget(target: TargetSelector): string {
  if (typeof target === "string") return target;
  return `agent: ${target.agent}`;
}

export function describeSource(source: SourceFilter): string {
  return source === "any" ? "any agent" : source;
}

export function countEnabled(): number {
  return list().filter((r) => r.enabled).length;
}
