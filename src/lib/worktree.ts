/**
 * TS wrapper around the Rust git_worktree_* commands.
 * No-ops in browser dev mode.
 */
import { invoke } from "@tauri-apps/api/core";

export interface WorktreeInfo {
  path: string;
  branch: string;
  repo: string;
  id: string;
}

export interface WorktreeDiff {
  stat: string;
  files: Array<{ path: string; added: number; removed: number }>;
}

const isTauri = typeof window !== "undefined" && "__TAURI_INTERNALS__" in window;

export async function repoRoot(path: string): Promise<string | null> {
  if (!isTauri) return null;
  try {
    return await invoke<string>("git_repo_root", { path });
  } catch {
    return null;
  }
}

export async function worktreeAdd(repoPath: string): Promise<WorktreeInfo> {
  if (!isTauri) throw new Error("worktreeAdd not available in browser");
  return await invoke<WorktreeInfo>("git_worktree_add", { repoPath });
}

export async function worktreeRemove(
  worktreePath: string,
  force = true
): Promise<void> {
  if (!isTauri) return;
  await invoke("git_worktree_remove", { worktreePath, force });
}

export async function worktreeDiff(worktreePath: string): Promise<WorktreeDiff> {
  if (!isTauri) return { stat: "", files: [] };
  return await invoke<WorktreeDiff>("git_worktree_diff", { worktreePath });
}

export async function cwd(): Promise<string | null> {
  if (!isTauri) return null;
  try {
    return await invoke<string>("cwd");
  } catch {
    return null;
  }
}

export async function gitBranch(path: string): Promise<string | null> {
  if (!isTauri) return null;
  try {
    const result = await invoke<string | null>("git_branch", { path });
    return result ?? null;
  } catch {
    return null;
  }
}
