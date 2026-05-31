/**
 * Streaming parser that turns raw PTY output into a list of
 * structured Blocks for the AgentPanel to render.
 *
 * Design:
 *   - Stream-friendly: consumes chunks as they arrive, holds an
 *     internal line buffer for incomplete lines.
 *   - ANSI-aware: strips escape sequences before pattern matching.
 *   - Agent-aware: classification depends on which agent is active.
 *   - Collapses consecutive 'message' lines so the UI doesn't drown.
 */

import { type AgentDef, type AgentId, getAgent } from "./agents";

export type BlockKind =
  | "tool-call"
  | "plan"
  | "file-edit"
  | "prompt"
  | "status"
  | "usage"
  | "message"
  | "user-input";

export interface BaseBlock {
  id: string;
  kind: BlockKind;
  createdAt: number;
}

export interface ToolCallBlock extends BaseBlock {
  kind: "tool-call";
  tool: string;
  args: string;
}

export interface PlanBlock extends BaseBlock {
  kind: "plan";
  items: string[];
  approved?: boolean;
  rejected?: boolean;
}

export interface FileEditBlock extends BaseBlock {
  kind: "file-edit";
  path: string;
  added: number;
  removed: number;
}

export interface PromptBlock extends BaseBlock {
  kind: "prompt";
  text: string;
}

export interface StatusBlock extends BaseBlock {
  kind: "status";
  text: string;
}

export interface UsageBlock extends BaseBlock {
  kind: "usage";
  tokens?: number;
  costUsd?: number;
}

export interface MessageBlock extends BaseBlock {
  kind: "message";
  lines: string[];
}

export interface UserInputBlock extends BaseBlock {
  kind: "user-input";
  text: string;
}

export type Block =
  | ToolCallBlock
  | PlanBlock
  | FileEditBlock
  | PromptBlock
  | StatusBlock
  | UsageBlock
  | MessageBlock
  | UserInputBlock;

// ──────────────────────────────────────────────────────────────────
// ANSI stripping
// ──────────────────────────────────────────────────────────────────

// Built from char codes to avoid encoding nuances in the literal.
const ESC = String.fromCharCode(0x1b);
const BEL = String.fromCharCode(0x07);

const ANSI_REGEX = new RegExp(
  [
    // CSI: ESC [ <params> <intermediate> <final>
    `${ESC}\\[[0-9;?]*[ -/]*[@-~]`,
    // OSC: ESC ] ... ( BEL | ESC \ )
    `${ESC}\\][^${BEL}${ESC}]*(?:${BEL}|${ESC}\\\\)`,
    // Simple two-char escapes: ESC <byte>
    `${ESC}[@-Z\\\\^-_]`,
  ].join("|"),
  "g"
);

// Strip lingering control chars. LF (0x0a) is preserved as separator.
const CONTROL_REGEX = new RegExp(
  "[" +
    "\\u0000-\\u0008" + // NUL..BS
    "\\u000b\\u000c" +  // VT, FF
    "\\u000e-\\u001f" + // SO..US
    "\\u007f" +         // DEL
    "]",
  "g"
);

export function stripAnsi(s: string): string {
  return s.replace(ANSI_REGEX, "").replace(CONTROL_REGEX, "");
}

// ──────────────────────────────────────────────────────────────────
// Parser
// ──────────────────────────────────────────────────────────────────

let blockSeq = 0;
const nextId = () =>
  `b${Date.now().toString(36)}-${(blockSeq++).toString(36)}`;

type Listener = (blocks: Block[], event: BlockEvent) => void;

export interface BlockEvent {
  type: "added" | "updated" | "replaced";
  block?: Block;
}

export class BlockParser {
  private agent: AgentDef | null = null;
  private buffer = "";
  private blocks: Block[] = [];
  private listeners = new Set<Listener>();
  private inPlan = false;
  private pendingPlan: string[] = [];

  constructor(agentId: AgentId | null) {
    this.setAgent(agentId);
  }

  setAgent(agentId: AgentId | null) {
    this.agent = agentId ? getAgent(agentId) ?? null : null;
  }

  getBlocks(): Block[] {
    return this.blocks;
  }

  reset() {
    this.buffer = "";
    this.blocks = [];
    this.inPlan = false;
    this.pendingPlan = [];
    this.emit({ type: "replaced" });
  }

  subscribe(fn: Listener): () => void {
    this.listeners.add(fn);
    return () => {
      this.listeners.delete(fn);
    };
  }

  private emit(event: BlockEvent) {
    for (const fn of this.listeners) fn(this.blocks, event);
  }

  // ── user-typed input echoed before pty roundtrip ──
  appendUserInput(text: string) {
    const t = text.trim();
    if (!t) return;
    const b: UserInputBlock = {
      id: nextId(),
      kind: "user-input",
      createdAt: Date.now(),
      text: t,
    };
    this.blocks.push(b);
    this.emit({ type: "added", block: b });
  }

  // ── ingest a chunk of PTY data ──
  feed(chunk: string) {
    const text = stripAnsi(chunk);
    this.buffer += text;

    let nl;
    while ((nl = this.buffer.indexOf("\n")) >= 0) {
      const rawLine = this.buffer.slice(0, nl);
      this.buffer = this.buffer.slice(nl + 1);
      const line = rawLine.replace(/\r$/, "").trim();
      if (line) this.classify(line);
    }
  }

  private classify(line: string) {
    if (!this.agent) {
      this.appendMessage(line);
      return;
    }

    // 1. Tool call
    if (this.agent.toolCallPattern) {
      const m = line.match(this.agent.toolCallPattern);
      if (m) {
        this.closePlan();
        const b: ToolCallBlock = {
          id: nextId(),
          kind: "tool-call",
          createdAt: Date.now(),
          tool: m[1] ?? "tool",
          args: m[2] ?? "",
        };
        this.blocks.push(b);
        this.emit({ type: "added", block: b });
        return;
      }
    }

    // 2. Plan header
    if (this.agent.planHeaderPattern?.test(line)) {
      this.closePlan();
      this.inPlan = true;
      this.pendingPlan = [];
      return;
    }

    // 3. Plan items
    if (this.inPlan) {
      const m = line.match(/^(?:\d+[.)]\s+|[-*]\s+)(.+)$/);
      if (m) {
        this.pendingPlan.push(m[1]);
        return;
      }
      this.closePlan();
    }

    // 4. Usage / cost
    if (this.agent.usagePattern) {
      const m = line.match(this.agent.usagePattern);
      if (m) {
        const tokenStr = m[1];
        const cost = m[2] ? parseFloat(m[2]) : undefined;
        const tokens = tokenStr ? parseTokenString(tokenStr) : undefined;
        if (tokens || cost) {
          const b: UsageBlock = {
            id: nextId(),
            kind: "usage",
            createdAt: Date.now(),
            tokens,
            costUsd: cost,
          };
          this.blocks.push(b);
          this.emit({ type: "added", block: b });
          return;
        }
      }
    }

    // 5. File edit hint
    const editMatch = line.match(
      /^\s*\+(\d+)\s+-(\d+)\s+(.+?\.[a-zA-Z0-9]+)\s*$/
    );
    if (editMatch) {
      const b: FileEditBlock = {
        id: nextId(),
        kind: "file-edit",
        createdAt: Date.now(),
        path: editMatch[3],
        added: parseInt(editMatch[1], 10),
        removed: parseInt(editMatch[2], 10),
      };
      this.blocks.push(b);
      this.emit({ type: "added", block: b });
      return;
    }

    // 6. Status lines
    if (/^(thinking|analyzing|reading|loading|searching)\b/i.test(line)) {
      const b: StatusBlock = {
        id: nextId(),
        kind: "status",
        createdAt: Date.now(),
        text: line,
      };
      this.blocks.push(b);
      this.emit({ type: "added", block: b });
      return;
    }

    // Drop unstructured noise when an agent is active. Most agent CLIs
    // render their UI via cursor positioning (alternate screen buffer)
    // which a line-based ANSI strip cannot faithfully reconstruct —
    // every line we'd emit here is a fragment of that TUI and reads
    // as gibberish in the panel. The xterm view shows it correctly;
    // the panel is for structured signal only.
  }

  private appendMessage(line: string) {
    const last = this.blocks[this.blocks.length - 1];
    if (last && last.kind === "message") {
      last.lines.push(line);
      if (last.lines.length > 200) {
        last.lines.splice(0, last.lines.length - 200);
      }
      this.emit({ type: "updated", block: last });
    } else {
      const b: MessageBlock = {
        id: nextId(),
        kind: "message",
        createdAt: Date.now(),
        lines: [line],
      };
      this.blocks.push(b);
      this.emit({ type: "added", block: b });
    }
  }

  private closePlan() {
    if (!this.inPlan) return;
    if (this.pendingPlan.length > 0) {
      const b: PlanBlock = {
        id: nextId(),
        kind: "plan",
        createdAt: Date.now(),
        items: this.pendingPlan,
      };
      this.blocks.push(b);
      this.emit({ type: "added", block: b });
    }
    this.inPlan = false;
    this.pendingPlan = [];
  }

  setPlanApproval(blockId: string, approved: boolean) {
    const b = this.blocks.find((x) => x.id === blockId);
    if (b && b.kind === "plan") {
      b.approved = approved;
      b.rejected = !approved;
      this.emit({ type: "updated", block: b });
    }
  }
}

// ──────────────────────────────────────────────────────────────────
// Helpers
// ──────────────────────────────────────────────────────────────────

function parseTokenString(s: string): number {
  const m = s.match(/^(\d+(?:\.\d+)?)([kKmM])?$/);
  if (!m) return parseInt(s, 10) || 0;
  const num = parseFloat(m[1]);
  const suffix = m[2]?.toLowerCase();
  if (suffix === "k") return Math.round(num * 1000);
  if (suffix === "m") return Math.round(num * 1_000_000);
  return Math.round(num);
}

export function newParser(agentId: AgentId | null): BlockParser {
  return new BlockParser(agentId);
}

export { getAgent } from "./agents";
export type { AgentDef, AgentId };
