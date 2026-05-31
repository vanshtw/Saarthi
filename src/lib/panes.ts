/**
 * Pane state for Saarthi's multi-agent workspace.
 *
 * A Pane is one terminal + one optional agent. Multiple panes
 * coexist in the workspace; the TabRail switches between them.
 */

import { BlockParser } from "./blockParser";
import { type AgentId, getAgent } from "./agents";
import {
  type Profile,
  type ShellKind,
  type PaneKind,
  DEFAULT_PROFILE,
} from "./profiles";

export interface Pane {
  id: string;
  kind: PaneKind;
  title: string;
  customTitle?: string;    // user-renamed override (F2 / double-click)
  parser: BlockParser;
  agent: AgentId | null;
  shell: ShellKind;
  autoType?: string;
  cwd?: string;
  worktreePath?: string;   // populated for parallel panes
  worktreeBranch?: string;
  url?: string;            // populated for browser panes
  ptyId?: string;          // set when Terminal reports PTY ready
  unread: number;
  createdAt: number;
}

export function effectiveTitle(p: Pane): string {
  return p.customTitle?.trim() || p.title;
}

let paneSeq = 0;
const nextPaneId = () =>
  `pane-${Date.now().toString(36)}-${(paneSeq++).toString(36)}`;

export function createPane(
  profile: Profile = DEFAULT_PROFILE,
  extras: Partial<Pick<Pane, "cwd" | "worktreePath" | "worktreeBranch" | "url">> = {}
): Pane {
  return {
    id: nextPaneId(),
    kind: profile.kind ?? "terminal",
    title: profile.shortLabel,
    parser: new BlockParser(profile.agent ?? null),
    agent: profile.agent ?? null,
    shell: profile.shell,
    autoType: profile.autoType,
    cwd: extras.cwd,
    worktreePath: extras.worktreePath,
    worktreeBranch: extras.worktreeBranch,
    url: extras.url ?? profile.defaultUrl,
    unread: 0,
    createdAt: Date.now(),
  };
}

export function defaultTitle(agent: AgentId | null): string {
  if (agent) {
    return getAgent(agent)?.displayName ?? agent;
  }
  return "pwsh";
}
