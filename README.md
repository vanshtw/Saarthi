# Saarthi

> _saarthi (Sanskrit: सारथि) — the charioteer who steers another._

A desktop command bridge for AI coding agents. Run Claude Code, Codex,
Cursor — or any shell — side by side in a single window. Watch each
agent's plans, file edits, costs, and quotas at a glance. Spawn
isolated git worktrees so parallel agents never trip over each other.

Built with **Tauri 2 + React 18 + TypeScript + Rust**. Windows-first;
the codebase is portable but currently shipped only as a Windows
installer.

![status](https://img.shields.io/badge/status-alpha-orange)
![license](https://img.shields.io/badge/license-Apache--2.0-blue)
![platform](https://img.shields.io/badge/platform-Windows-lightgrey)

---

## What it does

| Capability | Notes |
|---|---|
| **Multi-pane terminal** | xterm.js + portable-pty. Each pane is a real shell (pwsh / powershell / cmd / wsl). |
| **Agent profiles** | One-click profiles for Claude Code, Codex, Cursor — auto-types the launch command in the right shell. |
| **Parallel git worktrees** | "Claude (parallel)" / "Codex (parallel)" profiles spawn the agent in a fresh `git worktree`, isolated from your main checkout. |
| **Block parser** | Streams each agent's stdout into structured blocks: plans, tool calls, file edits, prompts, usage. Powers the cost meter, quota tracker, idle pings, comparison overlay, and pipelines. |
| **Cost + quota** | Per-agent monthly / weekly quotas with vendor-period accounting. Surfaces at-a-glance in the status bar. |
| **Skills + MCP overlays** | Discovers what each agent has installed (skills in `~/.claude/skills`, `~/.cursor/skills`, `~/.codex/skills`; MCP servers in `~/.claude.json` and `~/.cursor/mcp.json`) and shows them side by side. Auth headers are masked. |
| **Pipelines** | "When agent A produces a plan, send it to agent B" — a small rules engine so agents can react to each other. |
| **Sessions + workspaces** | Auto-saves your pane layout; restores on relaunch. Pin frequent project folders. |
| **Cinematic welcome** | A one-time animated landing scene with synthesized conch (shankh) audio. Skip with any keypress. |

## Why "Saarthi"

In the Bhagavad Gita, Krishna serves as **saarthi** — the charioteer
who steers Arjuna's chariot through the field of Kurukshetra. He
doesn't fight the battle for Arjuna; he holds the reins, picks the
ground, and keeps the chariot pointed where it needs to go. That's
the mental model: your agents do the work, Saarthi steers the fleet.

## Install

Prebuilt installers are not yet published. Build from source:

```powershell
# Prerequisites:
#   - Node.js 20+
#   - Rust toolchain (1.77+) via rustup
#   - Visual Studio Build Tools (Windows; for the MSVC toolchain)
#   - WebView2 runtime (preinstalled on Windows 11)

git clone https://github.com/vanshtw/Saarthi.git
cd saarthi
npm install

# Dev (hot-reload):
npm run tauri:dev

# Release build (produces an installer in src-tauri\target\release\bundle):
npm run tauri:build
```

If your checkout lives inside OneDrive / Dropbox / iCloud, point
cargo's `target/` directory elsewhere to avoid sync engines blocking
proc-macro builds. Set `CARGO_BUILD_TARGET_DIR=C:\path\outside\sync`
or uncomment the override in `src-tauri/.cargo/config.toml`.

## Usage notes

- **First launch** prompts for your name on the landing page. It's
  stored locally (per-machine) and only used in the greeting + the
  status-bar tagline. Never sent anywhere.
- **Quota** ships fully unconfigured. Open the Quota overlay (via
  the command palette) and:
  - Click the `set` button on the limit field to enter your plan
    cap (the dollar ceiling for the period).
  - Click the `used` dollar amount to overwrite it with what your
    vendor dashboard currently shows (useful at install time, or to
    correct drift mid-period). Both fields are click-to-edit.
  Saarthi continues to accumulate `used` automatically from each
  agent's own cost output — your manual sync is just a starting
  point, not a freeze.
- **MCP / Skills overlays** read your existing agent configs from
  `~/.claude`, `~/.cursor`, `~/.codex`. Saarthi never modifies these
  files — it only reads them to display what's installed.
- **Parallel worktrees** live under `~/.saarthi-worktrees/<id>` on a
  branch named `saarthi/parallel-<id>`. Closing a parallel pane
  prompts you to keep or discard.

## Security posture

Saarthi is a desktop terminal app and inherits the trust model of
one: any shell it spawns has full access to your user account.
A few things worth knowing:

- **PTY**: shells are allowlisted (`pwsh`, `powershell`, `cmd`, `wsl`)
  and located via `PATH` lookup. Arguments are passed as a list
  (no shell-string interpolation). User-supplied `cwd` is set on
  the child only.
- **Git operations**: shell out to `git` via separated argv — no
  shell interpolation. Worktrees are created under a fixed root
  (`~/.saarthi-worktrees`).
- **File reads**: a Rust-side `read_file_text` / `read_file_base64`
  pair backs the inline preview overlay. Both have byte caps (256 KB
  default, 4 MB hard; 8 MB for images) and binary detection.
- **CSP**: the webview ships a strict Content-Security-Policy in
  `src-tauri/tauri.conf.json`. If you fork and add new asset
  sources, update the CSP to match.
- **No telemetry, no analytics, no remote calls.** The app is fully
  offline once installed. The only network activity comes from
  individual panes (e.g., a browser pane the user opens, or an
  agent CLI making its own outbound requests).

If you find a vulnerability, please open a private security advisory
on GitHub rather than a public issue.

## Project layout

```
saarthi/
├── src/                    React/TypeScript front-end (Vite)
│   ├── App.tsx             Stage orchestration, panes, overlays
│   ├── components/         UI components (TitleBar, Terminal, overlays, …)
│   ├── lib/                Domain logic (parser, quota, sessions, …)
│   └── styles/             Design tokens + global CSS
├── src-tauri/              Rust back-end
│   ├── src/lib.rs          Tauri bootstrap + tray
│   ├── src/pty.rs          Shell spawning via portable-pty
│   ├── src/worktree.rs     git CLI wrappers
│   ├── src/files.rs        Bounded file reads + skill discovery
│   └── capabilities/       Tauri permission manifests
├── public/                 Static assets bundled into the webview
└── tools/                  One-off PowerShell helpers (icon gen, MSVC env)
```

## Contributing

Issues, ideas, and PRs are welcome. See [CONTRIBUTING.md](CONTRIBUTING.md)
for the loop. By submitting a contribution, you agree to license it
under Apache-2.0.

## License

Apache License 2.0 — see [LICENSE](LICENSE) and [NOTICE](NOTICE).
