//! PTY backend for Saarthi.
//!
//! Spawns shells (pwsh / PowerShell / cmd / wsl) via portable-pty,
//! streams stdout to the frontend as `pty:data` events, accepts
//! stdin via the `pty_write` command. Each session is keyed by UUID.

use std::collections::HashMap;
use std::io::{Read, Write};
use std::path::PathBuf;
use std::sync::Arc;
use std::thread;

use parking_lot::Mutex;
use portable_pty::{native_pty_system, CommandBuilder, MasterPty, PtySize};
use serde::{Deserialize, Serialize};
use tauri::{AppHandle, Emitter, State};
use uuid::Uuid;

// ──────────────────────────────────────────────────────────────────
// State
// ──────────────────────────────────────────────────────────────────

pub struct PtyManager {
    sessions: Arc<Mutex<HashMap<String, PtySession>>>,
}

struct PtySession {
    master: Box<dyn MasterPty + Send>,
    writer: Box<dyn Write + Send>,
}

impl PtyManager {
    pub fn new() -> Self {
        Self {
            sessions: Arc::new(Mutex::new(HashMap::new())),
        }
    }
}

// ──────────────────────────────────────────────────────────────────
// Wire types
// ──────────────────────────────────────────────────────────────────

#[derive(Debug, Deserialize, Default)]
#[serde(rename_all = "camelCase")]
pub struct PtySpawnOpts {
    #[serde(default)]
    shell: Option<String>,
    #[serde(default)]
    cwd: Option<String>,
    #[serde(default)]
    cols: Option<u16>,
    #[serde(default)]
    rows: Option<u16>,
    #[serde(default)]
    env: Option<HashMap<String, String>>,
}

#[derive(Debug, Serialize, Clone)]
struct PtyDataPayload {
    id: String,
    data: String,
}

#[derive(Debug, Serialize, Clone)]
struct PtyExitPayload {
    id: String,
    code: Option<i32>,
}

// ──────────────────────────────────────────────────────────────────
// Shell resolution
// ──────────────────────────────────────────────────────────────────

fn resolve_shell(requested: Option<&str>) -> (String, Vec<String>) {
    let want = requested.unwrap_or("auto");

    let try_path = |name: &str| -> Option<PathBuf> {
        which::which(name).ok()
    };

    match want {
        "pwsh" => {
            if let Some(p) = try_path("pwsh") {
                return (p.to_string_lossy().into_owned(), vec!["-NoLogo".into()]);
            }
        }
        "powershell" => {
            if let Some(p) = try_path("powershell") {
                return (p.to_string_lossy().into_owned(), vec!["-NoLogo".into()]);
            }
        }
        "cmd" => {
            if let Some(p) = try_path("cmd") {
                return (p.to_string_lossy().into_owned(), vec![]);
            }
        }
        "wsl" => {
            if let Some(p) = try_path("wsl") {
                return (p.to_string_lossy().into_owned(), vec![]);
            }
        }
        _ => {}
    }

    // auto: prefer pwsh 7, then PS 5.1, then cmd
    if let Some(p) = try_path("pwsh") {
        return (p.to_string_lossy().into_owned(), vec!["-NoLogo".into()]);
    }
    if let Some(p) = try_path("powershell") {
        return (p.to_string_lossy().into_owned(), vec!["-NoLogo".into()]);
    }
    ("cmd.exe".to_string(), vec![])
}

// Very small `which` shim, included inline so we don't add a crate.
mod which {
    use std::path::PathBuf;
    pub fn which(name: &str) -> Result<PathBuf, ()> {
        let exe_name = if cfg!(windows) && !name.to_lowercase().ends_with(".exe") {
            format!("{}.exe", name)
        } else {
            name.to_string()
        };
        let path_var = std::env::var_os("PATH").ok_or(())?;
        for dir in std::env::split_paths(&path_var) {
            let candidate = dir.join(&exe_name);
            if candidate.is_file() {
                return Ok(candidate);
            }
        }
        Err(())
    }
}

// ──────────────────────────────────────────────────────────────────
// Commands
// ──────────────────────────────────────────────────────────────────

#[tauri::command]
pub fn pty_spawn(
    app: AppHandle,
    state: State<'_, PtyManager>,
    opts: PtySpawnOpts,
) -> Result<String, String> {
    let pty_system = native_pty_system();

    let cols = opts.cols.unwrap_or(120);
    let rows = opts.rows.unwrap_or(32);

    let pair = pty_system
        .openpty(PtySize {
            rows,
            cols,
            pixel_width: 0,
            pixel_height: 0,
        })
        .map_err(|e| format!("openpty failed: {e}"))?;

    let (shell, args) = resolve_shell(opts.shell.as_deref());

    let mut cmd = CommandBuilder::new(&shell);
    for a in args {
        cmd.arg(a);
    }
    if let Some(cwd) = opts.cwd.as_ref() {
        cmd.cwd(cwd);
    } else if let Some(home) = std::env::var_os("USERPROFILE") {
        cmd.cwd(home);
    }
    if let Some(env) = opts.env.as_ref() {
        for (k, v) in env {
            cmd.env(k, v);
        }
    }
    // Help apps render colors / unicode
    cmd.env("TERM", "xterm-256color");
    cmd.env("COLORTERM", "truecolor");

    let mut child = pair
        .slave
        .spawn_command(cmd)
        .map_err(|e| format!("spawn failed: {e}"))?;

    let mut reader = pair
        .master
        .try_clone_reader()
        .map_err(|e| format!("clone reader failed: {e}"))?;

    let writer = pair
        .master
        .take_writer()
        .map_err(|e| format!("take writer failed: {e}"))?;

    let id = Uuid::new_v4().to_string();

    // Reader thread → emits pty:data events
    {
        let id = id.clone();
        let app = app.clone();
        thread::spawn(move || {
            let mut buf = [0u8; 4096];
            loop {
                match reader.read(&mut buf) {
                    Ok(0) => break,
                    Ok(n) => {
                        let chunk = String::from_utf8_lossy(&buf[..n]).into_owned();
                        let _ = app.emit(
                            "pty:data",
                            PtyDataPayload {
                                id: id.clone(),
                                data: chunk,
                            },
                        );
                    }
                    Err(_) => break,
                }
            }
        });
    }

    // Wait-thread → emits pty:exit when shell exits
    {
        let id = id.clone();
        let app = app.clone();
        thread::spawn(move || {
            let status = child.wait().ok();
            let code = status.and_then(|s| s.exit_code().try_into().ok());
            let _ = app.emit(
                "pty:exit",
                PtyExitPayload {
                    id: id.clone(),
                    code,
                },
            );
        });
    }

    state.sessions.lock().insert(
        id.clone(),
        PtySession {
            master: pair.master,
            writer,
        },
    );

    Ok(id)
}

#[tauri::command]
pub fn pty_write(
    state: State<'_, PtyManager>,
    id: String,
    data: String,
) -> Result<(), String> {
    let mut sessions = state.sessions.lock();
    let session = sessions
        .get_mut(&id)
        .ok_or_else(|| format!("no pty session: {id}"))?;
    session
        .writer
        .write_all(data.as_bytes())
        .map_err(|e| format!("write failed: {e}"))?;
    session.writer.flush().ok();
    Ok(())
}

#[tauri::command]
pub fn pty_resize(
    state: State<'_, PtyManager>,
    id: String,
    cols: u16,
    rows: u16,
) -> Result<(), String> {
    let sessions = state.sessions.lock();
    let session = sessions
        .get(&id)
        .ok_or_else(|| format!("no pty session: {id}"))?;
    session
        .master
        .resize(PtySize {
            rows,
            cols,
            pixel_width: 0,
            pixel_height: 0,
        })
        .map_err(|e| format!("resize failed: {e}"))?;
    Ok(())
}

#[tauri::command]
pub fn pty_kill(state: State<'_, PtyManager>, id: String) -> Result<(), String> {
    let mut sessions = state.sessions.lock();
    // Dropping the session drops master + writer, closing the PTY
    sessions.remove(&id);
    Ok(())
}
