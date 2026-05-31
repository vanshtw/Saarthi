/**
 * Centralized shortcut registry.
 *
 * The single source of truth for keyboard shortcuts. Both the actual
 * keydown handlers AND the HelpOverlay reference this list.
 */

export interface Shortcut {
  id: string;
  keys: string;        // display form, e.g., "Ctrl+K"
  description: string;
  group: "essentials" | "panes" | "agents" | "overlays" | "voice" | "library";
}

export const SHORTCUTS: Shortcut[] = [
  // Essentials
  {
    id: "launcher",
    keys: "Ctrl+J",
    description:
      "launcher · big glass tiles for workspaces, agents, every overlay",
    group: "essentials",
  },
  {
    id: "palette",
    keys: "Ctrl+K",
    description: "command palette · fuzzy-search every action",
    group: "essentials",
  },
  {
    id: "settings",
    keys: "Ctrl+,",
    description: "settings · theme, motion, defaults",
    group: "essentials",
  },
  {
    id: "cost",
    keys: "Ctrl+;",
    description: "cost meter · tokens + spend across the fleet",
    group: "essentials",
  },
  {
    id: "help",
    keys: "Ctrl+/",
    description: "this help overlay",
    group: "essentials",
  },
  {
    id: "activity",
    keys: "Ctrl+.",
    description: "recent activity · all agent events",
    group: "essentials",
  },

  // Panes
  {
    id: "new-pane",
    keys: "Ctrl+T",
    description: "new pane · default profile",
    group: "panes",
  },
  {
    id: "close-pane",
    keys: "Ctrl+W",
    description: "close active pane (with worktree confirm if parallel)",
    group: "panes",
  },
  {
    id: "next-pane",
    keys: "Ctrl+Tab",
    description: "next pane",
    group: "panes",
  },
  {
    id: "prev-pane",
    keys: "Ctrl+Shift+Tab",
    description: "previous pane",
    group: "panes",
  },
  {
    id: "jump-pane",
    keys: "Ctrl+1..9",
    description: "jump to pane by index",
    group: "panes",
  },
  {
    id: "rename-pane",
    keys: "F2",
    description: "rename active pane",
    group: "panes",
  },

  // Agents
  {
    id: "share",
    keys: "Ctrl+L",
    description:
      "share terminal selection with active or most-recent agent",
    group: "agents",
  },
  {
    id: "broadcast",
    keys: "Ctrl+Shift+L",
    description:
      "broadcast selection to all (or shift+click-selected) agent panes",
    group: "agents",
  },
  {
    id: "broadcast-toggle",
    keys: "Shift+Click",
    description:
      "shift+click a tab to add/remove it from the broadcast target set",
    group: "agents",
  },

  // Library
  {
    id: "prompts",
    keys: "Ctrl+P",
    description: "prompt library · saved snippets, fuzzy-searchable",
    group: "library",
  },
  {
    id: "prompts-new",
    keys: "Ctrl+N (in library)",
    description: "create a new prompt from the library overlay",
    group: "library",
  },
  {
    id: "sessions",
    keys: "Ctrl+Shift+S",
    description: "sessions · save & restore pane layouts",
    group: "library",
  },
  {
    id: "diff-expand",
    keys: "Click file-edit card",
    description: "expand to see the unified diff inline",
    group: "library",
  },
  {
    id: "workspaces",
    keys: "Ctrl+O",
    description: "workspaces · open a known project folder",
    group: "library",
  },
  {
    id: "transcript-copy",
    keys: "⎘ in AgentPanel",
    description: "copy the agent's structured transcript as markdown",
    group: "library",
  },
  {
    id: "prompt-vars",
    keys: "{{var}} in prompts",
    description:
      "selection · cwd · branch · date · agent · pane · worktree",
    group: "library",
  },
  {
    id: "idle",
    keys: "settings → idle toast",
    description: "ping when an agent stops producing output",
    group: "library",
  },
  {
    id: "quick-commands",
    keys: "Ctrl+R",
    description: "quick commands · saved shell snippets",
    group: "library",
  },
  {
    id: "split",
    keys: "Ctrl+\\",
    description: "toggle split view · two panes side-by-side",
    group: "panes",
  },
  {
    id: "cycle-secondary",
    keys: "Ctrl+Shift+\\",
    description: "rotate the secondary slot through other panes",
    group: "panes",
  },
  {
    id: "file-preview",
    keys: "Click a file in AgentPanel",
    description: "open a read-only preview of the referenced file",
    group: "library",
  },
  {
    id: "search-output",
    keys: "Ctrl+F",
    description: "search the active pane's terminal scrollback",
    group: "library",
  },
  {
    id: "search-nav",
    keys: "↵ / Shift+↵",
    description: "in search bar: next / previous match",
    group: "library",
  },
  {
    id: "repo-context",
    keys: "Ctrl+G",
    description:
      "inject repo context (branch, status, recent commits) into active agent",
    group: "agents",
  },
  {
    id: "tray-toggle",
    keys: "Tray icon · left-click",
    description: "show / hide the Saarthi window from the system tray",
    group: "overlays",
  },
  {
    id: "smart-context",
    keys: "Auto on agent start",
    description:
      "smart-context toast offers CLAUDE.md / AGENTS.md / repo brief",
    group: "agents",
  },
  {
    id: "backup",
    keys: "palette → backup",
    description: "export / import all saarthi state as one JSON",
    group: "library",
  },
  {
    id: "replay-last",
    keys: "Ctrl+Y",
    description: "replay the most recent share/broadcast/inject",
    group: "agents",
  },
  {
    id: "action-history",
    keys: "Ctrl+H",
    description: "browse recent injects · click to replay",
    group: "agents",
  },
  {
    id: "comparison",
    keys: "Ctrl+Shift+C",
    description:
      "comparison view · agent panes side-by-side, live structured blocks",
    group: "agents",
  },
  {
    id: "notes",
    keys: "Ctrl+B",
    description: "notes · writing surface, auto-saves per workspace",
    group: "library",
  },
  {
    id: "templates",
    keys: "palette → templates",
    description:
      "layout blueprints — pair programming, code review, debug, …",
    group: "library",
  },
  {
    id: "tour",
    keys: "palette → show tour",
    description: "replay the onboarding tour anytime",
    group: "overlays",
  },
  {
    id: "pipelines",
    keys: "palette → pipelines",
    description:
      "rules that chain agents — e.g. Claude plan → Codex review",
    group: "agents",
  },

  // Voice
  {
    id: "voice",
    keys: "Alt+M (hold)",
    description: "push-to-talk · dictate into active agent",
    group: "voice",
  },

  // Overlays
  {
    id: "esc",
    keys: "Esc",
    description: "close any overlay (palette, settings, cost, dialogs)",
    group: "overlays",
  },
];

export function shortcutsByGroup(): Array<[Shortcut["group"], Shortcut[]]> {
  const groups = new Map<Shortcut["group"], Shortcut[]>();
  for (const s of SHORTCUTS) {
    if (!groups.has(s.group)) groups.set(s.group, []);
    groups.get(s.group)!.push(s);
  }
  return Array.from(groups.entries());
}
