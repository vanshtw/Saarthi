/**
 * Saarthi agent registry.
 *
 * Each known AI CLI has:
 *   - command patterns (regex) — matched against the line the user typed
 *   - output signatures        — matched against the PTY stream to confirm
 *   - parsing hints            — regexes for tool calls, plans, usage
 *
 * Adding a new agent = adding one entry below. Nothing else changes.
 */

export type AgentId =
  | "claude-code"
  | "codex"
  | "cursor"
  | "aider"
  | "gemini"
  | "amp"
  | "unknown";

export interface AgentDef {
  id: AgentId;
  displayName: string;
  shortName: string;
  color: string;        // accent color for this agent
  iconGlyph: string;    // single character / emoji for compact display

  /** Match against user-typed command (already trimmed). */
  commandPatterns: RegExp[];

  /**
   * Match against the PTY output (after ANSI strip) — confirms the
   * agent is actually running once output appears. Used when we
   * miss the command (e.g. resumed session).
   */
  outputSignatures: RegExp[];

  /**
   * Tool-call line shape. Captured groups should be:
   *   1: tool name (Read, Edit, Bash, Grep, etc.)
   *   2: argument summary (optional)
   */
  toolCallPattern?: RegExp;

  /** Token/cost usage detection. */
  usagePattern?: RegExp;

  /** Heuristic for plan blocks (numbered lists after a heading). */
  planHeaderPattern?: RegExp;

  /** User-input prompt the agent shows. */
  promptPattern?: RegExp;
}

// ──────────────────────────────────────────────────────────────────
// Definitions
// ──────────────────────────────────────────────────────────────────

export const AGENTS: AgentDef[] = [
  {
    id: "claude-code",
    displayName: "Claude Code",
    shortName: "claude",
    color: "#d97757",      // Anthropic's terracotta accent
    iconGlyph: "✻",

    commandPatterns: [
      /^claude(\s+|$)/i,
      /^claude[- ]code(\s+|$)/i,
      /^npx\s+@anthropic-ai\/claude-code/i,
    ],
    outputSignatures: [
      /Welcome to Claude Code/i,
      /\bclaude\.com\/code\b/i,
      /^[●✻]\s+\w+/m,
    ],
    // Claude Code uses ● for tool calls: ● Read(path), ● Edit(path), ● Bash(cmd)
    toolCallPattern: /^[●✻]\s+(\w+)(?:\(([^)]*)\))?/,
    usagePattern:
      /(\d+(?:\.\d+)?[kKmM]?)\s+tokens?\b|\$(\d+\.\d+)/,
    planHeaderPattern: /^(?:📋|🗒️|##?\s)?\s*plan\b/i,
    promptPattern: /^>\s/,
  },
  {
    id: "codex",
    displayName: "Codex",
    shortName: "codex",
    color: "#10a37f",      // OpenAI green
    iconGlyph: "◇",

    commandPatterns: [
      /^codex(\s+|$)/i,
      /^openai\s+codex/i,
      /^npm\s+exec\s+codex/i,
    ],
    outputSignatures: [
      /OpenAI Codex/i,
      /\bcodex-cli\b/i,
    ],
    toolCallPattern: /^[▸◇▶]\s+(\w+)(?:\(([^)]*)\))?/,
    usagePattern: /(\d+(?:\.\d+)?[kKmM]?)\s+tokens?\b/,
    planHeaderPattern: /^(?:plan|task list)\b/i,
    promptPattern: /^codex>\s/,
  },
  {
    id: "cursor",
    displayName: "Cursor CLI",
    shortName: "cursor",
    color: "#0f6cbd",
    iconGlyph: "◆",

    commandPatterns: [
      /^cursor[- ]agent(\s+|$)/i,
      /^cursor\s+agent(\s+|$)/i,
    ],
    outputSignatures: [
      /Cursor Agent/i,
      /\bcursor-cli\b/i,
    ],
    toolCallPattern: /^[◆▶]\s+(\w+)(?:\(([^)]*)\))?/,
  },
  {
    id: "gemini",
    displayName: "Gemini",
    shortName: "gemini",
    color: "#4285f4",
    iconGlyph: "✦",

    commandPatterns: [/^gemini(\s+|$)/i, /^gcloud\s+gemini/i],
    outputSignatures: [/Gemini CLI/i],
  },
  {
    id: "amp",
    displayName: "Amp",
    shortName: "amp",
    color: "#ff4d4f",
    iconGlyph: "⚡",

    commandPatterns: [/^amp(\s+|$)/i, /^@amp/i],
    outputSignatures: [/Amp by Sourcegraph/i],
  },
];

// Quick lookup
const BY_ID = new Map(AGENTS.map((a) => [a.id, a]));

export function getAgent(id: AgentId): AgentDef | undefined {
  return BY_ID.get(id);
}

// ──────────────────────────────────────────────────────────────────
// Detection
// ──────────────────────────────────────────────────────────────────

/**
 * Best-effort: identify which agent the user just launched based on
 * the command line they typed. Returns null if it's a normal shell
 * command.
 */
export function detectAgentFromCommand(cmd: string): AgentId | null {
  const trimmed = cmd.trim();
  if (!trimmed) return null;

  for (const agent of AGENTS) {
    for (const pat of agent.commandPatterns) {
      if (pat.test(trimmed)) return agent.id;
    }
  }
  return null;
}

/**
 * Fallback detection: scan an output buffer for known agent
 * signatures. Used when the agent is already running (resumed
 * session, attached after start, etc.) and we missed the command.
 */
export function detectAgentFromOutput(text: string): AgentId | null {
  for (const agent of AGENTS) {
    for (const pat of agent.outputSignatures) {
      if (pat.test(text)) return agent.id;
    }
  }
  return null;
}

/**
 * Commands that exit an agent session.
 */
export const AGENT_EXIT_COMMANDS = /^(exit|quit|\/exit|\/quit|q)\s*$/i;
