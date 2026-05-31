/**
 * Onboarding tour — a card slideshow that walks new users through
 * the features that aren't obvious from the UI alone.
 *
 * Designed to be skim-readable: each step is 2-3 short lines, plus
 * a keyboard hint and an accent color. The tour deliberately doesn't
 * highlight DOM elements — Saarthi's UI is glass-y and dark, so a
 * spotlight effect would fight the aesthetic. Instead we trust the
 * user to look around after each card.
 *
 * If you add a step, keep the body to ~40 words. Tours that overstay
 * their welcome get skipped.
 */

export interface TourStep {
  id: string;
  title: string;
  /** Each entry is one paragraph in the card body. */
  body: string[];
  /** Keyboard shortcut hint shown as a chip. */
  shortcut?: string;
  /** Tailored accent color (defaults to saffron). */
  accent?: string;
  /** Tiny glyph in the corner of the card. */
  glyph?: string;
}

export const TOUR: TourStep[] = [
  {
    id: "welcome",
    title: "Welcome to Saarthi",
    body: [
      "You're looking at a multi-agent command bridge.",
      "Ninety seconds, and you'll know enough to make it your default terminal.",
    ],
    glyph: "✻",
    accent: "var(--saffron)",
  },
  {
    id: "palette",
    title: "Command palette",
    body: [
      "Ctrl+K opens a fuzzy-search of every action in Saarthi.",
      "If you ever forget a shortcut, this is the answer.",
    ],
    shortcut: "Ctrl+K",
    glyph: "⌘",
    accent: "var(--saffron)",
  },
  {
    id: "panes",
    title: "Multi-pane fleet",
    body: [
      "Spawn shells and AI CLIs side-by-side. Each pane keeps its own session.",
      "Ctrl+T for a new pane, Ctrl+1..9 to jump, Ctrl+W to close.",
      "Ctrl+\\ splits the workspace in two.",
    ],
    shortcut: "Ctrl+T",
    glyph: "▤",
    accent: "var(--saffron)",
  },
  {
    id: "agents",
    title: "Agent panes",
    body: [
      "Spawn Claude Code, Codex, Cursor, or Aider in their own pane.",
      "Saarthi auto-detects what's running and parses tool calls, plans, and edits into a structured panel on the right.",
    ],
    glyph: "✻",
    accent: "var(--saffron)",
  },
  {
    id: "share",
    title: "Share & broadcast",
    body: [
      "Select text in any terminal, then Ctrl+L to share it with the nearest agent.",
      "Shift it (Ctrl+Shift+L) and you broadcast to every agent pane at once.",
    ],
    shortcut: "Ctrl+L · Ctrl+Shift+L",
    glyph: "⇶",
    accent: "var(--yamuna-teal)",
  },
  {
    id: "comparison",
    title: "Comparison view",
    body: [
      "Broadcast a prompt to N agents, then Ctrl+Shift+C to read all of their structured responses side-by-side.",
      "Live-updating columns; no tab rotation needed.",
    ],
    shortcut: "Ctrl+Shift+C",
    glyph: "⫼",
    accent: "var(--yamuna-teal)",
  },
  {
    id: "context",
    title: "Smart context",
    body: [
      "Drop a fresh agent in a folder and Saarthi offers to inject CLAUDE.md / AGENTS.md / repo state for you.",
      "Ctrl+G injects on demand. No more 'tell the agent where you are'.",
    ],
    shortcut: "Ctrl+G",
    glyph: "❮",
    accent: "var(--peacock-emerald)",
  },
  {
    id: "library",
    title: "Prompts · quick commands · notes",
    body: [
      "Ctrl+P opens a fuzzy-searchable prompt library with {{cwd}}, {{branch}} variables.",
      "Ctrl+R runs saved shell snippets. Ctrl+B is your writing surface — TODOs, plans, agent notes, auto-saved per workspace.",
    ],
    shortcut: "Ctrl+P · Ctrl+R · Ctrl+B",
    glyph: "✎",
    accent: "var(--yashoda-gold)",
  },
  {
    id: "templates",
    title: "Workflow templates",
    body: [
      "One palette pick spawns a whole layout — pair programming, code review, heavy debug.",
      "Templates use {{workspace}} so the same blueprint works in any project.",
    ],
    shortcut: "palette → templates",
    glyph: "⫼",
    accent: "var(--saffron)",
  },
  {
    id: "ambient",
    title: "Ambient presence",
    body: [
      "Close button minimizes to the system tray. Long-running agents ping you with real OS notifications when they go quiet.",
      "Ctrl+H shows every share/broadcast you've fired — Ctrl+Y replays the last one.",
    ],
    shortcut: "Ctrl+Y · Ctrl+H",
    glyph: "○",
    accent: "var(--peacock-emerald)",
  },
  {
    id: "done",
    title: "You're set",
    body: [
      "Ctrl+/ is the full keyboard map, anytime.",
      "Saarthi remembers your layout, your prompts, your notes, your workspace — across restarts.",
      "Steer every agent. Have fun.",
    ],
    glyph: "✦",
    accent: "var(--saffron)",
  },
];
