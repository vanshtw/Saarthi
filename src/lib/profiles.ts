/**
 * Shell + agent profiles surfaced in the + popover and the
 * command palette. Picking one spawns a pane wired to the right
 * underlying shell, optionally auto-typing the agent command.
 */

import { type AgentId } from "./agents";

export type ShellKind = "auto" | "pwsh" | "powershell" | "cmd" | "wsl";

export type PaneKind = "terminal" | "browser";

export interface Profile {
  id: string;            // unique slug
  label: string;         // display in picker
  shortLabel: string;    // tab label (short form)
  description: string;   // hint text in picker
  glyph: string;         // single character icon
  color: string;         // accent
  group: "shell" | "agent" | "parallel" | "tool";
  kind?: PaneKind;       // "browser" panes use BrowserPane, default is "terminal"
  shell: ShellKind;      // which underlying shell to spawn (terminal panes)
  autoType?: string;     // text typed at startup (must include trailing \r for Enter)
  agent?: AgentId;       // pre-set agent for this pane (for the rail label)
  parallel?: boolean;    // spawn in an isolated git worktree
  defaultUrl?: string;   // for browser panes
}

export const PROFILES: Profile[] = [
  // ── Shells ────────────────────────────────────────────────────
  {
    id: "pwsh",
    label: "PowerShell 7",
    shortLabel: "pwsh",
    description: "Modern cross-platform PowerShell",
    glyph: "▤",
    color: "#5849b4",
    group: "shell",
    shell: "pwsh",
  },

  // ── Agents ────────────────────────────────────────────────────
  {
    id: "claude",
    label: "Claude Code",
    shortLabel: "claude",
    description: "Anthropic's agentic CLI",
    glyph: "✻",
    color: "#d97757",
    group: "agent",
    shell: "auto",
    autoType: "claude --model claude-opus-4-7 --effort xhigh\r",
    agent: "claude-code",
  },
  {
    id: "codex",
    label: "Codex",
    shortLabel: "codex",
    description: "OpenAI's coding agent",
    glyph: "◇",
    color: "#10a37f",
    group: "agent",
    shell: "auto",
    autoType: "codex\r",
    agent: "codex",
  },
  {
    id: "cursor",
    label: "Cursor Agent",
    shortLabel: "cursor",
    description: "Cursor CLI agent",
    glyph: "◆",
    color: "#0f6cbd",
    group: "agent",
    shell: "auto",
    autoType: "cursor-agent\r",
    agent: "cursor",
  },

  // ── Parallel (isolated git worktree) ─────────────────────────
  {
    id: "claude-parallel",
    label: "Claude (parallel)",
    shortLabel: "claude🌿",
    description: "Claude Code in an isolated git worktree",
    glyph: "🌿",
    color: "#d97757",
    group: "parallel",
    shell: "auto",
    autoType: "claude\r",
    agent: "claude-code",
    parallel: true,
  },
  {
    id: "codex-parallel",
    label: "Codex (parallel)",
    shortLabel: "codex🌿",
    description: "Codex in an isolated git worktree",
    glyph: "🌿",
    color: "#10a37f",
    group: "parallel",
    shell: "auto",
    autoType: "codex\r",
    agent: "codex",
    parallel: true,
  },
];

export const DEFAULT_PROFILE = PROFILES[0];

export function getProfile(id: string): Profile | undefined {
  return PROFILES.find((p) => p.id === id);
}
