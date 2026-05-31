/**
 * Renders a BlockParser's structured blocks as a clean Markdown
 * transcript — fit for copying into a doc, a PR comment, or another
 * agent. The goal is "what did the agent do?" in human-readable form,
 * not perfect xterm fidelity.
 */

import { type Block } from "./blockParser";
import { type AgentDef } from "./agents";

export interface ExportOptions {
  agent?: AgentDef | null;
  paneTitle?: string;
  /** Optional header timestamp; defaults to current time. */
  exportedAt?: Date;
  /** Include un-classified message blocks (default false — they're noisy). */
  includeMessages?: boolean;
}

export function blocksToMarkdown(
  blocks: Block[],
  opts: ExportOptions = {}
): string {
  const lines: string[] = [];
  const exportedAt = opts.exportedAt ?? new Date();

  // ── Frontmatter / header ─────────────────────────────────────────
  lines.push(
    `# ${opts.agent?.displayName ?? "Agent session"}`
  );
  const meta: string[] = [];
  if (opts.paneTitle) meta.push(`pane: \`${opts.paneTitle}\``);
  if (opts.agent) meta.push(`agent: ${opts.agent.displayName}`);
  meta.push(`exported: ${formatTimestamp(exportedAt)}`);
  meta.push(`blocks: ${blocks.length}`);
  lines.push("");
  lines.push(meta.join(" · "));
  lines.push("");
  lines.push("---");
  lines.push("");

  // ── Block stream ─────────────────────────────────────────────────
  let lastKind: string | null = null;
  for (const b of blocks) {
    if (b.kind === "message" && !opts.includeMessages) continue;
    if (b.kind === "status") continue; // ephemeral

    // Separator between successive different kinds for readability
    if (lastKind && lastKind !== b.kind) lines.push("");

    switch (b.kind) {
      case "user-input":
        lines.push(`> **user**: ${escapeInline(b.text)}`);
        break;

      case "tool-call": {
        const arg = b.args ? `(${escapeInline(b.args)})` : "";
        lines.push(`### 🔧 \`${b.tool}${arg}\``);
        break;
      }

      case "plan":
        lines.push(`### 📋 Plan`);
        b.items.forEach((item, i) => {
          lines.push(`${i + 1}. ${escapeInline(item)}`);
        });
        if (b.approved) lines.push("\n_✓ approved_");
        else if (b.rejected) lines.push("\n_✗ rejected_");
        break;

      case "file-edit":
        lines.push(
          `### ✏️ \`${escapeInline(b.path)}\` · +${b.added} −${b.removed}`
        );
        break;

      case "usage": {
        const parts: string[] = [];
        if (b.tokens) parts.push(`${b.tokens.toLocaleString()} tokens`);
        if (b.costUsd != null) parts.push(`$${b.costUsd.toFixed(4)}`);
        if (parts.length > 0) {
          lines.push(`_∑ ${parts.join(" · ")}_`);
        }
        break;
      }

      case "prompt":
        lines.push(`> _prompt_: ${escapeInline(b.text)}`);
        break;

      case "message":
        if (opts.includeMessages) {
          lines.push("```");
          for (const ln of b.lines) lines.push(ln);
          lines.push("```");
        }
        break;
    }

    lastKind = b.kind;
  }

  lines.push("");
  lines.push("---");
  lines.push("");
  lines.push("_exported from Saarthi v0.1.0_");
  lines.push("");

  return lines.join("\n");
}

function escapeInline(text: string): string {
  // Light-touch escape — preserve code legibility but keep markdown
  // from misinterpreting backticks / pipes.
  return text.replace(/`/g, "ˋ"); // ` → ʼ (modifier letter grave)
}

function formatTimestamp(d: Date): string {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

/**
 * Copies text to the system clipboard. Returns true on success.
 * Uses the async clipboard API which works in WebView2 / Tauri
 * when the window is focused.
 */
export async function copyToClipboard(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    // Fallback: synthesize a hidden textarea
    try {
      const ta = document.createElement("textarea");
      ta.value = text;
      ta.style.position = "fixed";
      ta.style.opacity = "0";
      document.body.appendChild(ta);
      ta.select();
      const ok = document.execCommand("copy");
      document.body.removeChild(ta);
      return ok;
    } catch {
      return false;
    }
  }
}
