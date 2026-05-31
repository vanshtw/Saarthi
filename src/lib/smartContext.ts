/**
 * Smart-context: detect what kind of help a fresh agent could use
 * in the current folder, and offer it with one click.
 *
 * Files we look for (in priority order):
 *   - CLAUDE.md          — Claude Code project context
 *   - AGENTS.md          — Codex / general agents convention
 *   - .cursor/rules      — Cursor's rules folder (presence only)
 *
 * Plus: if cwd is in a git repo, we always offer a repo brief.
 *
 * The "probe" is a tiny readFileText with maxBytes=1 — cheap, and
 * the error path tells us "doesn't exist" without us needing a
 * dedicated Rust command.
 */

import { readFileText } from "./files";

export interface SmartProbe {
  cwd: string;
  hasClaudeMd: boolean;
  hasAgentsMd: boolean;
  hasCursorRules: boolean;
  isGitRepo: boolean;
}

export async function probe(cwd: string): Promise<SmartProbe> {
  const result: SmartProbe = {
    cwd,
    hasClaudeMd: false,
    hasAgentsMd: false,
    hasCursorRules: false,
    isGitRepo: false,
  };
  const sep = cwd.includes("\\") ? "\\" : "/";
  const join = (name: string) =>
    cwd.endsWith(sep) ? `${cwd}${name}` : `${cwd}${sep}${name}`;

  const checks: Array<[string, (v: boolean) => void]> = [
    [join("CLAUDE.md"), (v) => (result.hasClaudeMd = v)],
    [join("AGENTS.md"), (v) => (result.hasAgentsMd = v)],
    [join(".git"), (v) => (result.isGitRepo = v)],
    [join(".cursor"), (v) => (result.hasCursorRules = v)],
  ];

  await Promise.all(
    checks.map(async ([path, set]) => {
      try {
        await readFileText(path, 1);
        set(true);
      } catch {
        // not present — set stays false
      }
    })
  );

  return result;
}

/** Returns the markdown to inject for a project context file. */
export async function loadContextFile(
  cwd: string,
  filename: "CLAUDE.md" | "AGENTS.md"
): Promise<string | null> {
  const sep = cwd.includes("\\") ? "\\" : "/";
  const path = cwd.endsWith(sep)
    ? `${cwd}${filename}`
    : `${cwd}${sep}${filename}`;
  try {
    const f = await readFileText(path, 64 * 1024);
    if (f.isBinary || !f.text.trim()) return null;
    return f.text;
  } catch {
    return null;
  }
}
