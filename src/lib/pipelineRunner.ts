/**
 * Pipeline runner — subscribes to every pane's parser, evaluates
 * pipeline rules on each new block, and writes actions to target
 * PTYs when rules fire.
 *
 * The runner is independent of React rendering. App.tsx calls
 * `attachPanes(panes)` whenever the pane set changes; the runner
 * re-syncs its subscriptions. Rule changes (CRUD) are picked up
 * via the pipelines lib's own subscribe mechanism — no extra
 * coupling needed.
 */

import { type Pane } from "./panes";
import { type Block, type BlockKind } from "./blockParser";
import * as pipelines from "./pipelines";
import * as pty from "./pty";

interface PaneSub {
  paneId: string;
  pane: Pane;
  unsub: () => void;
}

const subs = new Map<string, PaneSub>();
let currentPanes: Pane[] = [];
let writeFn: (ptyId: string, data: string) => Promise<void> = pty.write;
let onFireFn: ((rule: pipelines.PipelineRule, sourcePane: Pane) => void) | null = null;

/** Test seam — App can override write to log instead of fire. */
export function setWriteFn(
  fn: (ptyId: string, data: string) => Promise<void>
): void {
  writeFn = fn;
}

/** App-supplied callback for telemetry (toast, activity log, etc). */
export function onFire(
  fn: (rule: pipelines.PipelineRule, sourcePane: Pane) => void
): void {
  onFireFn = fn;
}

/**
 * (Re)subscribe to the given panes. Detaches panes that are no longer
 * in the set; attaches new ones. Idempotent — safe to call on every
 * panes-state change.
 */
export function attachPanes(panes: Pane[]): void {
  currentPanes = panes;
  const liveIds = new Set(panes.map((p) => p.id));

  // Detach removed
  for (const [id, sub] of subs) {
    if (!liveIds.has(id)) {
      sub.unsub();
      subs.delete(id);
    }
  }

  // Attach new
  for (const pane of panes) {
    if (subs.has(pane.id)) {
      // Update the cached pane reference — name/agent may have changed.
      const existing = subs.get(pane.id)!;
      existing.pane = pane;
      continue;
    }
    const unsub = pane.parser.subscribe((_blocks, event) => {
      if (event.type !== "added" || !event.block) return;
      void evaluate(pane.id, event.block);
    });
    subs.set(pane.id, { paneId: pane.id, pane, unsub });
  }
}

export function detachAll(): void {
  for (const sub of subs.values()) sub.unsub();
  subs.clear();
  currentPanes = [];
}

// ──────────────────────────────────────────────────────────────────
// Rule evaluation
// ──────────────────────────────────────────────────────────────────

async function evaluate(sourcePaneId: string, block: Block): Promise<void> {
  const sourceSub = subs.get(sourcePaneId);
  if (!sourceSub) return;
  const sourcePane = sourceSub.pane;

  const rules = pipelines.list();
  if (rules.length === 0) return;

  for (const rule of rules) {
    if (!rule.enabled) continue;
    if (!matchesSource(rule.source, sourcePane)) continue;
    if (rule.blockKind !== block.kind) continue;
    if (!matchesPattern(rule.pattern, block)) continue;
    if (!cooldownElapsed(rule)) continue;

    const targets = resolveTargets(rule.target, sourcePane);
    if (targets.length === 0) continue;

    const body = substituteVars(rule.body, sourcePane, block);
    const text = rule.autoSubmit ? body + "\r" : body;

    for (const t of targets) {
      if (!t.ptyId) continue;
      try {
        await writeFn(t.ptyId, text);
      } catch (e) {
        console.warn("[pipeline] write failed:", rule.name, e);
      }
    }

    pipelines.bumpFireStats(rule.id);
    if (onFireFn) {
      try {
        onFireFn(rule, sourcePane);
      } catch {
        // ignore
      }
    }
  }
}

function matchesSource(
  source: pipelines.SourceFilter,
  pane: Pane
): boolean {
  if (source === "any") return Boolean(pane.agent);
  return pane.agent === source;
}

function matchesPattern(pattern: string | undefined, block: Block): boolean {
  if (!pattern || !pattern.trim()) return true;
  const text = blockToText(block);
  try {
    const re = new RegExp(pattern, "i");
    return re.test(text);
  } catch {
    // Bad regex — treat as literal substring
    return text.toLowerCase().includes(pattern.toLowerCase());
  }
}

function cooldownElapsed(rule: pipelines.PipelineRule): boolean {
  if (!rule.cooldownMs || rule.cooldownMs <= 0) return true;
  if (!rule.lastFiredAt) return true;
  return Date.now() - rule.lastFiredAt >= rule.cooldownMs;
}

function resolveTargets(
  target: pipelines.TargetSelector,
  sourcePane: Pane
): Pane[] {
  if (target === "all-agents") {
    return currentPanes.filter((p) => p.agent && p.ptyId);
  }
  if (target === "all-others") {
    return currentPanes.filter(
      (p) => p.id !== sourcePane.id && p.agent && p.ptyId
    );
  }
  // Specific agent
  return currentPanes.filter(
    (p) => p.agent === target.agent && p.ptyId
  );
}

function substituteVars(
  template: string,
  sourcePane: Pane,
  block: Block
): string {
  const sourceName =
    sourcePane.customTitle?.trim() || sourcePane.title || sourcePane.agent || "agent";
  return template
    .replace(/\{\{\s*source_pane\s*\}\}/g, sourceName)
    .replace(/\{\{\s*block_summary\s*\}\}/g, blockSummary(block))
    .replace(/\{\{\s*block_text\s*\}\}/g, blockToText(block).slice(0, 800));
}

function blockToText(block: Block): string {
  switch (block.kind) {
    case "tool-call":
      return `${block.tool} ${block.args ?? ""}`;
    case "plan":
      return block.items.join("\n");
    case "file-edit":
      return block.path;
    case "user-input":
      return block.text;
    case "status":
      return block.text;
    case "prompt":
      return block.text;
    case "usage":
      return `${block.tokens ?? 0} tokens ${block.costUsd ? `$${block.costUsd}` : ""}`;
    case "message":
      return block.lines.slice(0, 10).join("\n");
    default:
      return "";
  }
}

function blockSummary(block: Block): string {
  switch (block.kind) {
    case "tool-call":
      return `tool ${block.tool}`;
    case "plan":
      return `${block.items.length}-step plan`;
    case "file-edit":
      return `edit ${block.path} (+${block.added} −${block.removed})`;
    case "user-input":
      return block.text.slice(0, 100);
    case "status":
      return block.text;
    case "prompt":
      return block.text.slice(0, 100);
    case "usage":
      return `${block.tokens ?? 0} tokens · $${block.costUsd?.toFixed(3) ?? "0"}`;
    case "message":
      return block.lines[0]?.slice(0, 100) ?? "";
    default:
      return "";
  }
}

export const BLOCK_KINDS: BlockKind[] = [
  "tool-call",
  "plan",
  "file-edit",
  "usage",
  "user-input",
  "status",
  "prompt",
  "message",
];
