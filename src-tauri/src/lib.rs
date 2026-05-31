mod files;
mod pty;
mod worktree;

use pty::PtyManager;
use tauri::{
    menu::{Menu, MenuItem},
    tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent},
    AppHandle, Manager,
};

#[tauri::command]
fn quit_app(app: AppHandle) {
    app.exit(0);
}

#[tauri::command]
fn restart_app(app: AppHandle) {
    app.restart();
}

/// Returns the user's home directory (USERPROFILE on Windows, HOME
/// elsewhere). The frontend uses this to locate per-user agent
/// config dirs (e.g., ~/.claude, ~/.cursor) without hardcoding a path.
#[tauri::command]
fn home_dir() -> Result<String, String> {
    if let Some(p) = std::env::var_os("USERPROFILE").or_else(|| std::env::var_os("HOME")) {
        return Ok(p.to_string_lossy().into_owned());
    }
    Err("no home directory in env (USERPROFILE / HOME both unset)".to_string())
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_store::Builder::default().build())
        .plugin(tauri_plugin_notification::init())
        .manage(PtyManager::new())
        .invoke_handler(tauri::generate_handler![
            pty::pty_spawn,
            pty::pty_write,
            pty::pty_resize,
            pty::pty_kill,
            worktree::git_repo_root,
            worktree::git_worktree_add,
            worktree::git_worktree_remove,
            worktree::git_worktree_diff,
            worktree::git_file_diff,
            worktree::git_branch,
            worktree::git_context,
            worktree::cwd,
            files::read_file_text,
            files::read_file_base64,
            files::list_skills,
            quit_app,
            restart_app,
            home_dir,
        ])
        .setup(|app| {
            // System tray — gives Saarthi an ambient presence so users
            // can minimize the window without losing the app entirely.
            // Tray is best-effort: if it fails (rare, but possible on
            // exotic display configs), log and continue.
            if let Err(e) = build_tray(app.handle()) {
                eprintln!("[tray] setup failed: {e}");
            }
            Ok(())
        })
        .run(tauri::generate_context!())
        .expect("error while running saarthi");
}

fn build_tray(app: &tauri::AppHandle) -> Result<(), Box<dyn std::error::Error>> {
    let show_item = MenuItem::with_id(app, "tray-show", "Show Saarthi", true, None::<&str>)?;
    let hide_item = MenuItem::with_id(app, "tray-hide", "Hide window", true, None::<&str>)?;
    let sep = tauri::menu::PredefinedMenuItem::separator(app)?;
    let quit_item = MenuItem::with_id(app, "tray-quit", "Quit Saarthi", true, None::<&str>)?;
    let menu = Menu::with_items(app, &[&show_item, &hide_item, &sep, &quit_item])?;

    let icon = app
        .default_window_icon()
        .cloned()
        .ok_or("no default window icon configured")?;

    TrayIconBuilder::with_id("main-tray")
        .icon(icon)
        .tooltip("Saarthi — steer every agent")
        .menu(&menu)
        .show_menu_on_left_click(false)
        .on_menu_event(|app, event| match event.id.as_ref() {
            "tray-show" => show_main_window(app),
            "tray-hide" => hide_main_window(app),
            "tray-quit" => app.exit(0),
            _ => {}
        })
        .on_tray_icon_event(|tray, event| {
            if let TrayIconEvent::Click {
                button: MouseButton::Left,
                button_state: MouseButtonState::Up,
                ..
            } = event
            {
                toggle_main_window(tray.app_handle());
            }
        })
        .build(app)?;

    Ok(())
}

fn show_main_window(app: &tauri::AppHandle) {
    if let Some(window) = app.get_webview_window("main") {
        let _ = window.show();
        let _ = window.unminimize();
        let _ = window.set_focus();
    }
}

fn hide_main_window(app: &tauri::AppHandle) {
    if let Some(window) = app.get_webview_window("main") {
        let _ = window.hide();
    }
}

fn toggle_main_window(app: &tauri::AppHandle) {
    if let Some(window) = app.get_webview_window("main") {
        let visible = window.is_visible().unwrap_or(false);
        if visible {
            let _ = window.hide();
        } else {
            let _ = window.show();
            let _ = window.unminimize();
            let _ = window.set_focus();
        }
    }
}
