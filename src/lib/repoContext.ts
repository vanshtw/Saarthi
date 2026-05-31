/**
 * Repo-context inject brief.
 *
 * Asks the Rust backend for a snapshot of the working folder
 * (branch, status, recent commits, hot files) and assembles a
 * compact markdown brief that an agent can ingest in one paste.
 *
 * The brief is deliberately concise — agents shouldn't drown in
 * stale history. We cap commits at 8 and files at 12; the user can
 * always elaborate verbally.
 */

import { invoke } from "@tauri-apps/api/core";

const isTauri =
  typeof window !== "undefined" && "__TAURI_INTERNALS__" in window;

export interface RepoCommit {
  sha: string;
  author: string;
  date: string;
  subject: string;
}

export interface RepoContext {
  repoRoot: string | null;
  branch: string | null;
  upstream: string | null;
  statusShort: string;
  recentCommits: RepoCommit[];
  recentFiles: string[];
  remoteUrl: string | null;
  dirty: boolean;
}

interface RawContext {
  repo_root: string | null;
  branch: string | null;
  upstream: string | null;
  status_short: string;
  recent_commits: RepoCommit[];
  recent_files: string[];
  remote_url: string | null;
  dirty: boolean;
}

export async function fetchContext(path: string): Promise<RepoContext> {
  if (!isTauri) {
    return {
      repoRoot: null,
      branch: null,
      upstream: null,
      statusShort: "",
      recentCommits: [],
      recentFiles: [],
      remoteUrl: null,
      dirty: false,
    };
  }
  const raw = await invoke<RawContext>("git_context", { path });
  return {
    repoRoot: raw.repo_root,
    branch: raw.branch,
    upstream: raw.upstream,
    statusShort: raw.status_short,
    recentCommits: raw.recent_commits,
    recentFiles: raw.recent_files,
    remoteUrl: raw.remote_url,
    dirty: raw.dirty,
  };
}

export function renderBrief(ctx: RepoContext, cwd: string): string {
  if (!ctx.repoRoot) {
    return `## Working folder\n\n\`${cwd}\`\n\n_not inside a git repo_\n`;
  }
  const lines: string[] = [];
  lines.push("## Repo context");
  lines.push("");
  lines.push(`- **cwd**: \`${cwd}\``);
  if (ctx.repoRoot && ctx.repoRoot !== cwd) {
    lines.push(`- **repo root**: \`${ctx.repoRoot}\``);
  }
  if (ctx.branch) {
    const upstream = ctx.upstream ? ` → ${ctx.upstream}` : "";
    lines.push(`- **branch**: \`${ctx.branch}\`${upstream}`);
  }
  if (ctx.remoteUrl) {
    lines.push(`- **remote**: \`${ctx.remoteUrl}\``);
  }
  lines.push(`- **dirty**: ${ctx.dirty ? "yes" : "no"}`);
  lines.push("");

  if (ctx.statusShort.trim()) {
    lines.push("### Status (`git status --short`)");
    lines.push("");
    lines.push("```");
    for (const ln of ctx.statusShort.trim().split("\n")) {
      lines.push(ln);
    }
    lines.push("```");
    lines.push("");
  }

  if (ctx.recentCommits.length > 0) {
    lines.push("### Recent commits");
    lines.push("");
    for (const c of ctx.recentCommits) {
      lines.push(
        `- \`${c.sha}\` _${c.author}, ${c.date}_ — ${c.subject}`
      );
    }
    lines.push("");
  }

  if (ctx.recentFiles.length > 0) {
    lines.push("### Files touched recently");
    lines.push("");
    for (const f of ctx.recentFiles) {
      lines.push(`- \`${f}\``);
    }
    lines.push("");
  }

  lines.push(
    "_Use this to ground your responses in the current state. " +
      "Ask if you need anything else._"
  );
  lines.push("");
  return lines.join("\n");
}
