//! Git worktree commands.
//!
//! Shell out to the `git` CLI rather than bringing in libgit2 — `git`
//! is almost certainly already on a developer's machine, and shelling
//! out matches the user's mental model (they can run the same commands
//! manually).

use std::path::PathBuf;
use std::process::Command;

use serde::Serialize;
use uuid::Uuid;

#[derive(Debug, Serialize)]
pub struct WorktreeInfo {
    pub path: String,
    pub branch: String,
    pub repo: String,
    pub id: String,
}

#[derive(Debug, Serialize)]
pub struct WorktreeDiff {
    pub stat: String,
    pub files: Vec<DiffFile>,
}

#[derive(Debug, Serialize)]
pub struct DiffFile {
    pub path: String,
    pub added: u32,
    pub removed: u32,
}

// ──────────────────────────────────────────────────────────────────
// Helpers
// ──────────────────────────────────────────────────────────────────

fn run_git(args: &[&str]) -> Result<String, String> {
    let output = Command::new("git")
        .args(args)
        .output()
        .map_err(|e| format!("failed to launch git: {e}"))?;
    if !output.status.success() {
        let stderr = String::from_utf8_lossy(&output.stderr);
        return Err(stderr.trim().to_string());
    }
    Ok(String::from_utf8_lossy(&output.stdout).trim().to_string())
}

fn worktrees_root() -> PathBuf {
    let home = std::env::var_os("USERPROFILE")
        .or_else(|| std::env::var_os("HOME"))
        .map(PathBuf::from)
        .unwrap_or_else(|| PathBuf::from("."));
    home.join(".saarthi-worktrees")
}

// ──────────────────────────────────────────────────────────────────
// Commands
// ──────────────────────────────────────────────────────────────────

/// Returns the absolute path to the repo root containing `path`, or
/// an error if `path` is not inside a git working tree.
#[tauri::command]
pub fn git_repo_root(path: String) -> Result<String, String> {
    run_git(&["-C", &path, "rev-parse", "--show-toplevel"])
}

/// Creates a new worktree at `~/.saarthi-worktrees/<short-uuid>/` from
/// the given repo, on a fresh branch `saarthi/parallel-<short-uuid>`.
#[tauri::command]
pub fn git_worktree_add(repo_path: String) -> Result<WorktreeInfo, String> {
    let full_uuid = Uuid::new_v4().to_string();
    let id = full_uuid[..8].to_string();
    let branch = format!("saarthi/parallel-{id}");

    let root = worktrees_root();
    std::fs::create_dir_all(&root)
        .map_err(|e| format!("can't create worktree root: {e}"))?;
    let worktree_path = root.join(&id);
    let worktree_str = worktree_path.to_string_lossy().to_string();

    // Resolve the repo to its toplevel first (so caller can pass a sub-dir).
    let repo_root = run_git(&["-C", &repo_path, "rev-parse", "--show-toplevel"])?;

    run_git(&[
        "-C", &repo_root,
        "worktree", "add",
        "-b", &branch,
        &worktree_str,
    ])?;

    Ok(WorktreeInfo {
        path: worktree_str,
        branch,
        repo: repo_root,
        id,
    })
}

/// Removes a worktree. With `force=true`, discards any uncommitted
/// changes; otherwise refuses if dirty.
#[tauri::command]
pub fn git_worktree_remove(worktree_path: String, force: bool) -> Result<(), String> {
    // Find the owning repo so we can call `git -C <repo> worktree remove`.
    let repo = run_git(&["-C", &worktree_path, "rev-parse", "--show-toplevel"])
        .or_else(|_| {
            // If the worktree is gone or broken, try parent's parent.
            let p = PathBuf::from(&worktree_path);
            let parent = p.parent().and_then(|p| p.parent());
            if let Some(p) = parent {
                run_git(&["-C", &p.to_string_lossy(), "rev-parse", "--show-toplevel"])
            } else {
                Err("can't resolve repo".to_string())
            }
        })?;

    let mut args: Vec<String> = vec![
        "-C".to_string(),
        repo.clone(),
        "worktree".to_string(),
        "remove".to_string(),
    ];
    if force {
        args.push("--force".to_string());
    }
    args.push(worktree_path);

    let args_ref: Vec<&str> = args.iter().map(|s| s.as_str()).collect();
    run_git(&args_ref).map(|_| ())
}

/// Returns a diff summary for a worktree against its base branch.
///
/// Compares against `master`, then `main`, then HEAD (uncommitted only)
/// — whichever resolves first. Captures both committed-but-unmerged
/// changes AND working-tree changes.
#[tauri::command]
pub fn git_worktree_diff(worktree_path: String) -> Result<WorktreeDiff, String> {
    // Pick the best base ref to diff against.
    let base = ["master", "main", "HEAD"]
        .iter()
        .find(|b| {
            run_git(&[
                "-C", &worktree_path,
                "rev-parse", "--verify", "--quiet", b,
            ])
            .is_ok()
        })
        .copied()
        .unwrap_or("HEAD");

    // numstat against base (covers committed changes) plus uncommitted.
    // `git diff <base>` gives committed+staged+unstaged in one shot when
    // <base> is a sibling commit.
    let numstat = run_git(&[
        "-C", &worktree_path,
        "diff", "--numstat", base,
    ])
    .unwrap_or_default();

    let mut files = Vec::new();
    for line in numstat.lines() {
        let parts: Vec<&str> = line.split('\t').collect();
        if parts.len() < 3 {
            continue;
        }
        // Binary files show "-\t-\t<path>"
        let added = parts[0].parse::<u32>().unwrap_or(0);
        let removed = parts[1].parse::<u32>().unwrap_or(0);
        files.push(DiffFile {
            path: parts[2].to_string(),
            added,
            removed,
        });
    }

    let stat = run_git(&[
        "-C", &worktree_path,
        "diff", "--shortstat", base,
    ])
    .unwrap_or_default();

    Ok(WorktreeDiff { stat, files })
}

/// Returns the current working directory of Saarthi.exe itself. The
/// frontend uses this as the default "where am I" for parallel pane
/// repo detection.
#[tauri::command]
pub fn cwd() -> Result<String, String> {
    std::env::current_dir()
        .map(|p| p.to_string_lossy().to_string())
        .map_err(|e| format!("cwd failed: {e}"))
}

/// Aggregated repo state — what an agent needs to be useful in a
/// folder it just opened. Cheap to produce: a single call returns
/// every git fact the inject brief needs.
#[derive(Debug, Serialize)]
pub struct RepoContext {
    pub repo_root: Option<String>,
    pub branch: Option<String>,
    pub upstream: Option<String>,
    pub status_short: String,
    pub recent_commits: Vec<RepoCommit>,
    pub recent_files: Vec<String>,
    pub remote_url: Option<String>,
    pub dirty: bool,
}

#[derive(Debug, Serialize)]
pub struct RepoCommit {
    pub sha: String,
    pub author: String,
    pub date: String,
    pub subject: String,
}

/// Pull a lightweight snapshot of the repo at `path` so the front-end
/// can format an inject brief for an agent. All sub-queries are bounded
/// (recent commits = 8, recent files = 12) so this stays fast even on
/// large repos.
#[tauri::command]
pub fn git_context(path: String) -> Result<RepoContext, String> {
    // Resolve the repo first; if not in one, return mostly-empty struct
    // (the front-end will degrade gracefully).
    let repo_root = run_git(&["-C", &path, "rev-parse", "--show-toplevel"]).ok();
    if repo_root.is_none() {
        return Ok(RepoContext {
            repo_root: None,
            branch: None,
            upstream: None,
            status_short: String::new(),
            recent_commits: vec![],
            recent_files: vec![],
            remote_url: None,
            dirty: false,
        });
    }
    let root = repo_root.clone().unwrap();

    let branch = run_git(&["-C", &root, "symbolic-ref", "--quiet", "--short", "HEAD"])
        .ok()
        .filter(|s| !s.is_empty());

    let upstream = run_git(&[
        "-C", &root,
        "rev-parse", "--abbrev-ref", "--symbolic-full-name", "@{u}",
    ])
    .ok()
    .filter(|s| !s.is_empty());

    let status_short = run_git(&["-C", &root, "status", "--short", "--branch"])
        .unwrap_or_default();
    let dirty = status_short
        .lines()
        .any(|l| !l.starts_with("##") && !l.trim().is_empty());

    let log = run_git(&[
        "-C", &root,
        "log", "-8", "--format=%h%x1f%an%x1f%ar%x1f%s",
    ])
    .unwrap_or_default();
    let recent_commits = log
        .lines()
        .filter_map(|line| {
            let parts: Vec<&str> = line.split('\x1f').collect();
            if parts.len() < 4 {
                return None;
            }
            Some(RepoCommit {
                sha: parts[0].to_string(),
                author: parts[1].to_string(),
                date: parts[2].to_string(),
                subject: parts[3].to_string(),
            })
        })
        .collect();

    // Files touched in the last 5 commits — gives the agent a sense of
    // where the user has been working.
    let files = run_git(&[
        "-C", &root,
        "log", "-5", "--name-only", "--format=", "--no-merges",
    ])
    .unwrap_or_default();
    let mut seen = std::collections::HashSet::new();
    let mut recent_files = Vec::new();
    for line in files.lines() {
        let f = line.trim();
        if f.is_empty() {
            continue;
        }
        if seen.insert(f.to_string()) {
            recent_files.push(f.to_string());
            if recent_files.len() >= 12 {
                break;
            }
        }
    }

    let remote_url = run_git(&["-C", &root, "config", "--get", "remote.origin.url"])
        .ok()
        .filter(|s| !s.is_empty());

    Ok(RepoContext {
        repo_root: Some(root),
        branch,
        upstream,
        status_short,
        recent_commits,
        recent_files,
        remote_url,
        dirty,
    })
}

/// Returns the current git branch for the given path, or `None` if
/// the path isn't inside a git working tree. Detached HEAD is reported
/// as the short SHA (matching what git status would show).
#[tauri::command]
pub fn git_branch(path: String) -> Result<Option<String>, String> {
    // symbolic-ref is the canonical way to ask "what branch is HEAD";
    // it fails on detached HEAD, which we fall back to "rev-parse HEAD".
    let symbolic = run_git(&[
        "-C",
        &path,
        "symbolic-ref",
        "--quiet",
        "--short",
        "HEAD",
    ]);
    if let Ok(name) = symbolic {
        if !name.is_empty() {
            return Ok(Some(name));
        }
    }
    // Fall back: detached HEAD → short SHA
    let sha = run_git(&["-C", &path, "rev-parse", "--short", "HEAD"]);
    match sha {
        Ok(s) if !s.is_empty() => Ok(Some(format!("HEAD@{s}"))),
        _ => Ok(None),
    }
}

/// Returns the unified diff for a single file vs. a base ref.
///
/// `file_path` is taken as authoritative for locating the repo (we
/// `git -C` into the file's parent directory and ask git for the
/// toplevel). If `base` is None, defaults to HEAD — which gives the
/// uncommitted working-tree diff that agents most often produce.
///
/// For files that are new (not in HEAD), git diff returns the entire
/// file as added lines, which is the correct behavior — the diff
/// viewer renders it inline.
#[tauri::command]
pub fn git_file_diff(
    file_path: String,
    base: Option<String>,
) -> Result<String, String> {
    let path = std::path::PathBuf::from(&file_path);
    let dir = path
        .parent()
        .map(|p| p.to_string_lossy().to_string())
        .filter(|s| !s.is_empty())
        .unwrap_or_else(|| ".".to_string());

    let repo = run_git(&["-C", &dir, "rev-parse", "--show-toplevel"])
        .map_err(|e| format!("not in a git repo: {e}"))?;

    let base_ref = base.unwrap_or_else(|| "HEAD".to_string());

    // Use the path as-is — git accepts both absolute and repo-relative.
    let diff = run_git(&[
        "-C",
        &repo,
        "diff",
        "--no-color",
        "-U3",
        &base_ref,
        "--",
        &file_path,
    ])
    .unwrap_or_default();

    if diff.is_empty() {
        // No tracked diff. Maybe the file is untracked — show it as
        // newly-added against /dev/null so the viewer still has content.
        let untracked = run_git(&[
            "-C",
            &repo,
            "ls-files",
            "--others",
            "--exclude-standard",
            "--",
            &file_path,
        ])
        .unwrap_or_default();
        if !untracked.is_empty() {
            let content = std::fs::read_to_string(&file_path).unwrap_or_default();
            let lines: Vec<&str> = content.lines().collect();
            let mut synth = String::new();
            synth.push_str(&format!("diff --git a/{file_path} b/{file_path}\n"));
            synth.push_str("new file mode 100644\n");
            synth.push_str("--- /dev/null\n");
            synth.push_str(&format!("+++ b/{file_path}\n"));
            synth.push_str(&format!("@@ -0,0 +1,{} @@\n", lines.len()));
            for line in &lines {
                synth.push_str("+");
                synth.push_str(line);
                synth.push('\n');
            }
            return Ok(synth);
        }
    }

    Ok(diff)
}
