//! Safe file-read commands for the inline preview overlay.
//!
//! The Tauri front-end never reads disk on its own — it asks the Rust
//! backend, which enforces byte caps and gracefully degrades. Two
//! flavors:
//!   - `read_file_text`: returns UTF-8 text (with binary detection)
//!   - `read_file_base64`: returns base64 data URL for images

use base64::Engine;
use serde::Serialize;
use std::io::Read;

#[derive(Debug, Serialize)]
pub struct FileText {
    pub path: String,
    pub size: u64,
    pub truncated: bool,
    pub is_binary: bool,
    pub text: String,
}

const DEFAULT_CAP: usize = 256 * 1024; // 256 KB
const HARD_CAP: usize = 4 * 1024 * 1024; // 4 MB

/// Read a text file, returning at most `max_bytes` of content (default
/// 256 KB, hard ceiling 4 MB). Detects binary by looking at the first
/// few KB for null bytes — if so, returns `is_binary: true` and an
/// empty `text` so the UI can show a placeholder.
#[tauri::command]
pub fn read_file_text(
    path: String,
    max_bytes: Option<usize>,
) -> Result<FileText, String> {
    let metadata = std::fs::metadata(&path)
        .map_err(|e| format!("stat failed: {e}"))?;
    if !metadata.is_file() {
        return Err("not a regular file".to_string());
    }
    let size = metadata.len();
    let cap = max_bytes
        .unwrap_or(DEFAULT_CAP)
        .min(HARD_CAP);

    let mut file = std::fs::File::open(&path)
        .map_err(|e| format!("open failed: {e}"))?;

    // Read up to cap+1 so we can tell if we truncated.
    let mut buf = Vec::with_capacity(cap.min(size as usize + 1));
    let mut tmp = vec![0u8; 8 * 1024];
    let mut read_total = 0;
    while read_total < cap {
        let want = std::cmp::min(tmp.len(), cap - read_total + 1);
        let n = file
            .read(&mut tmp[..want])
            .map_err(|e| format!("read failed: {e}"))?;
        if n == 0 {
            break;
        }
        buf.extend_from_slice(&tmp[..n]);
        read_total += n;
        if buf.len() > cap {
            buf.truncate(cap);
            break;
        }
    }

    let truncated = (size as usize) > buf.len();

    // Binary detection: any NUL byte in the first 8 KB is a strong
    // signal. Mostly catches images, archives, executables.
    let probe = &buf[..buf.len().min(8 * 1024)];
    let is_binary = probe.iter().any(|&b| b == 0);

    let text = if is_binary {
        String::new()
    } else {
        String::from_utf8_lossy(&buf).into_owned()
    };

    Ok(FileText {
        path,
        size,
        truncated,
        is_binary,
        text,
    })
}

#[derive(Debug, Serialize)]
pub struct FileBase64 {
    pub path: String,
    pub size: u64,
    pub mime: String,
    /// Full data URL: "data:<mime>;base64,<…>". Front-end can drop
    /// straight into <img src=...>.
    pub data_url: String,
    pub truncated: bool,
}

const IMAGE_CAP: usize = 8 * 1024 * 1024; // 8 MB

/// Read a file and return it as a base64 data URL. Caps at 8 MB —
/// anything larger is rejected so we don't blow up the renderer.
/// MIME type is sniffed from the extension; falls back to
/// application/octet-stream for unknown extensions.
#[tauri::command]
pub fn read_file_base64(path: String) -> Result<FileBase64, String> {
    let metadata = std::fs::metadata(&path)
        .map_err(|e| format!("stat failed: {e}"))?;
    if !metadata.is_file() {
        return Err("not a regular file".to_string());
    }
    let size = metadata.len();
    if size as usize > IMAGE_CAP {
        return Err(format!(
            "file too large ({} MB cap)",
            IMAGE_CAP / 1024 / 1024
        ));
    }
    let bytes = std::fs::read(&path).map_err(|e| format!("read failed: {e}"))?;
    let mime = mime_for(&path);
    let encoded = base64::engine::general_purpose::STANDARD.encode(&bytes);
    let data_url = format!("data:{mime};base64,{encoded}");
    Ok(FileBase64 {
        path,
        size,
        mime,
        data_url,
        truncated: false,
    })
}

#[derive(Debug, Serialize)]
pub struct SkillEntry {
    pub source: String,
    pub name: String,
    pub description: String,
    pub version: Option<String>,
    pub path: String,
}

/// Scans a list of "skill root" directories (e.g. ~/.claude/skills,
/// ~/.cursor/skills) and returns one SkillEntry per skill folder that
/// contains a SKILL.md with parseable frontmatter.
///
/// Each skill is a folder; we read its SKILL.md, parse the YAML-ish
/// frontmatter block (between two `---` lines), and extract name +
/// description + version. Anything that fails to parse is skipped.
#[tauri::command]
pub fn list_skills(roots: Vec<(String, String)>) -> Result<Vec<SkillEntry>, String> {
    let mut out = Vec::new();
    for (source, root) in roots {
        let entries = match std::fs::read_dir(&root) {
            Ok(e) => e,
            Err(_) => continue, // dir doesn't exist — silently skip
        };
        for entry in entries.flatten() {
            let path = entry.path();
            if !path.is_dir() {
                continue;
            }
            let skill_md = path.join("SKILL.md");
            if !skill_md.exists() {
                continue;
            }
            let raw = match std::fs::read_to_string(&skill_md) {
                Ok(s) => s,
                Err(_) => continue,
            };
            let (name, description, version) = parse_skill_frontmatter(&raw);
            // Fall back to folder name if frontmatter lacks a name
            let folder_name = path
                .file_name()
                .map(|n| n.to_string_lossy().to_string())
                .unwrap_or_default();
            out.push(SkillEntry {
                source: source.clone(),
                name: name.unwrap_or(folder_name),
                description: description.unwrap_or_default(),
                version,
                path: path.to_string_lossy().to_string(),
            });
        }
    }
    // Stable order: by source, then by name
    out.sort_by(|a, b| a.source.cmp(&b.source).then(a.name.cmp(&b.name)));
    Ok(out)
}

/// Pull `name`, `description`, `version` out of a SKILL.md frontmatter
/// block. Tolerates loose YAML — we're just doing line-by-line
/// `key: value` extraction within the `---` fences, no full YAML parse.
fn parse_skill_frontmatter(
    raw: &str,
) -> (Option<String>, Option<String>, Option<String>) {
    let trimmed = raw.trim_start();
    if !trimmed.starts_with("---") {
        return (None, None, None);
    }
    let body = &trimmed[3..]; // skip opening ---
    let end = match body.find("\n---") {
        Some(i) => i,
        None => return (None, None, None),
    };
    let block = &body[..end];

    let mut name = None;
    let mut description = None;
    let mut version = None;

    // Description can span multiple lines — collect continuation lines
    // (indented or after the `description:` line until next `key:`).
    let mut last_key: Option<&str> = None;
    for line in block.lines() {
        let trimmed_line = line.trim_end();
        if trimmed_line.is_empty() {
            continue;
        }
        // New key?
        if let Some(idx) = trimmed_line.find(':') {
            let key = trimmed_line[..idx].trim();
            let val = trimmed_line[idx + 1..].trim().trim_matches('"').to_string();
            match key {
                "name" => {
                    name = Some(val);
                    last_key = Some("name");
                }
                "description" => {
                    description = Some(val);
                    last_key = Some("description");
                }
                "version" => {
                    version = Some(val);
                    last_key = Some("version");
                }
                _ => {
                    last_key = None;
                }
            }
            continue;
        }
        // Continuation of previous key (e.g. multi-line description)
        if last_key == Some("description") {
            if let Some(existing) = description.as_mut() {
                existing.push(' ');
                existing.push_str(trimmed_line.trim());
            }
        }
    }

    (name, description, version)
}

fn mime_for(path: &str) -> String {
    let lower = path.to_ascii_lowercase();
    let ext = lower.rsplit('.').next().unwrap_or("");
    match ext {
        "png" => "image/png",
        "jpg" | "jpeg" => "image/jpeg",
        "gif" => "image/gif",
        "webp" => "image/webp",
        "bmp" => "image/bmp",
        "ico" => "image/x-icon",
        "svg" => "image/svg+xml",
        "tif" | "tiff" => "image/tiff",
        "avif" => "image/avif",
        _ => "application/octet-stream",
    }
    .to_string()
}
