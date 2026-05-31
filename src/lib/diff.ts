/**
 * Unified-diff fetching + parsing.
 *
 * The Rust backend shells out to `git diff` for the heavy lifting.
 * Here we parse the result into hunks + lines so the DiffViewer
 * component can render with line numbers and per-line styling.
 */

import { invoke } from "@tauri-apps/api/core";

const isTauri =
  typeof window !== "undefined" && "__TAURI_INTERNALS__" in window;

export type DiffLineKind = "context" | "added" | "removed" | "meta";

export interface DiffLine {
  kind: DiffLineKind;
  oldNo: number | null;
  newNo: number | null;
  text: string;
}

export interface DiffHunk {
  header: string;
  oldStart: number;
  oldCount: number;
  newStart: number;
  newCount: number;
  lines: DiffLine[];
}

export interface ParsedDiff {
  raw: string;
  hunks: DiffHunk[];
  added: number;
  removed: number;
  isBinary: boolean;
  isNewFile: boolean;
  isDeletedFile: boolean;
}

export async function fileDiff(
  filePath: string,
  base?: string
): Promise<string> {
  if (!isTauri) return "";
  return await invoke<string>("git_file_diff", {
    filePath,
    base: base ?? null,
  });
}

const HUNK_HEADER = /^@@ -(\d+)(?:,(\d+))? \+(\d+)(?:,(\d+))? @@/;

export function parseUnifiedDiff(raw: string): ParsedDiff {
  const hunks: DiffHunk[] = [];
  let added = 0;
  let removed = 0;
  let isBinary = false;
  let isNewFile = false;
  let isDeletedFile = false;
  let current: DiffHunk | null = null;
  let oldLine = 0;
  let newLine = 0;

  for (const rawLine of raw.split("\n")) {
    if (rawLine.startsWith("Binary files")) {
      isBinary = true;
      continue;
    }
    if (rawLine.startsWith("new file mode")) {
      isNewFile = true;
      continue;
    }
    if (rawLine.startsWith("deleted file mode")) {
      isDeletedFile = true;
      continue;
    }
    if (
      rawLine.startsWith("diff ") ||
      rawLine.startsWith("index ") ||
      rawLine.startsWith("--- ") ||
      rawLine.startsWith("+++ ") ||
      rawLine.startsWith("similarity ") ||
      rawLine.startsWith("rename ")
    ) {
      continue;
    }

    const m = rawLine.match(HUNK_HEADER);
    if (m) {
      current = {
        header: rawLine,
        oldStart: parseInt(m[1], 10),
        oldCount: m[2] ? parseInt(m[2], 10) : 1,
        newStart: parseInt(m[3], 10),
        newCount: m[4] ? parseInt(m[4], 10) : 1,
        lines: [],
      };
      hunks.push(current);
      oldLine = current.oldStart;
      newLine = current.newStart;
      continue;
    }

    if (!current) continue;

    if (rawLine.startsWith("+")) {
      current.lines.push({
        kind: "added",
        oldNo: null,
        newNo: newLine,
        text: rawLine.slice(1),
      });
      added += 1;
      newLine += 1;
    } else if (rawLine.startsWith("-")) {
      current.lines.push({
        kind: "removed",
        oldNo: oldLine,
        newNo: null,
        text: rawLine.slice(1),
      });
      removed += 1;
      oldLine += 1;
    } else if (rawLine.startsWith(" ")) {
      current.lines.push({
        kind: "context",
        oldNo: oldLine,
        newNo: newLine,
        text: rawLine.slice(1),
      });
      oldLine += 1;
      newLine += 1;
    } else if (rawLine.startsWith("\\")) {
      // \ No newline at end of file
      current.lines.push({
        kind: "meta",
        oldNo: null,
        newNo: null,
        text: rawLine,
      });
    }
  }

  return {
    raw,
    hunks,
    added,
    removed,
    isBinary,
    isNewFile,
    isDeletedFile,
  };
}
