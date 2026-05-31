/**
 * Prompt variable substitution.
 *
 * Prompts in the library can reference contextual values via {{name}}
 * placeholders. At inject time, these are resolved against the current
 * pane's state — the agent only ever sees the substituted text.
 *
 * Variables that can't be resolved (e.g., {{branch}} in a folder that
 * isn't a git repo) are replaced with an empty string AND noted in the
 * `missing` array so the UI can warn before sending.
 */

import { type Pane } from "./panes";
import { gitBranch } from "./worktree";
import { getAgent } from "./agents";

export const KNOWN_VARS = [
  "selection",
  "cwd",
  "branch",
  "date",
  "time",
  "agent",
  "worktree",
  "pane",
] as const;

export type VarName = (typeof KNOWN_VARS)[number];

export interface VarContext {
  /** Terminal selection at inject time (already trimmed). */
  selection?: string;
  /** Target pane the prompt will be injected into. */
  targetPane?: Pane;
  /** Source pane (where the user triggered the inject from). */
  sourcePane?: Pane;
}

export interface ResolutionResult {
  text: string;
  resolved: Partial<Record<VarName, string>>;
  missing: VarName[];
}

const TOKEN_RE = /\{\{\s*([a-zA-Z_][a-zA-Z0-9_]*)\s*\}\}/g;

/** Scan body for `{{var}}` tokens and return unique names found. */
export function findVars(body: string): VarName[] {
  const seen = new Set<string>();
  const out: VarName[] = [];
  for (const m of body.matchAll(TOKEN_RE)) {
    const name = m[1];
    if (seen.has(name)) continue;
    seen.add(name);
    if ((KNOWN_VARS as readonly string[]).includes(name)) {
      out.push(name as VarName);
    }
  }
  return out;
}

export async function resolveVars(
  body: string,
  ctx: VarContext
): Promise<ResolutionResult> {
  const names = findVars(body);
  if (names.length === 0) {
    return { text: body, resolved: {}, missing: [] };
  }

  const resolved: Partial<Record<VarName, string>> = {};
  const missing: VarName[] = [];

  for (const name of names) {
    const value = await resolveOne(name, ctx);
    if (value !== null) {
      resolved[name] = value;
    } else {
      missing.push(name);
    }
  }

  const text = body.replace(TOKEN_RE, (full, raw: string) => {
    const v = resolved[raw as VarName];
    return v ?? "";
  });

  return { text, resolved, missing };
}

async function resolveOne(
  name: VarName,
  ctx: VarContext
): Promise<string | null> {
  switch (name) {
    case "selection":
      return ctx.selection && ctx.selection.trim().length > 0
        ? ctx.selection
        : null;

    case "cwd": {
      const cwd = ctx.targetPane?.cwd ?? ctx.sourcePane?.cwd;
      return cwd ?? null;
    }

    case "branch": {
      // Prefer the target pane's worktree branch if it's a parallel
      // pane — otherwise resolve from its cwd via git.
      const wtBranch =
        ctx.targetPane?.worktreeBranch ?? ctx.sourcePane?.worktreeBranch;
      if (wtBranch) return wtBranch;
      const cwd = ctx.targetPane?.cwd ?? ctx.sourcePane?.cwd;
      if (!cwd) return null;
      return await gitBranch(cwd);
    }

    case "worktree": {
      const wt =
        ctx.targetPane?.worktreePath ?? ctx.sourcePane?.worktreePath;
      return wt ?? null;
    }

    case "date": {
      const d = new Date();
      return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
    }

    case "time": {
      const d = new Date();
      return `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
    }

    case "agent": {
      const id = ctx.targetPane?.agent ?? ctx.sourcePane?.agent;
      if (!id) return null;
      return getAgent(id)?.displayName ?? id;
    }

    case "pane": {
      const p = ctx.targetPane ?? ctx.sourcePane;
      if (!p) return null;
      return p.customTitle?.trim() || p.title;
    }
  }
}

/** Human-readable description for the help UI. */
export const VAR_HINTS: Record<VarName, string> = {
  selection: "current terminal selection",
  cwd: "working directory of the active pane",
  branch: "current git branch",
  date: "today's date (YYYY-MM-DD)",
  time: "current time (HH:MM)",
  agent: "name of the target agent",
  worktree: "absolute path of the parallel worktree, if any",
  pane: "title of the active pane",
};
