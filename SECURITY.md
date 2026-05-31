# Security Policy

## Supported versions

Saarthi is currently in **alpha**. Only the most recent `0.1.x`
release receives security fixes; older builds will not be patched.
When `1.0.0` ships, this table will be revised to mark the supported
minor versions.

| Version | Supported          |
| ------- | ------------------ |
| 0.1.x   | :white_check_mark: |
| < 0.1   | :x:                |

## Reporting a vulnerability

**Please do not open public GitHub issues for security problems.**

Use GitHub's private vulnerability reporting:

1. Go to the [repository's Security tab](https://github.com/vanshtw/saarthi/security).
2. Click **Report a vulnerability**.
3. Describe the issue with enough detail to reproduce — affected
   version, OS + version, attack scenario, and impact.

You should expect:
- An acknowledgement within **7 days**.
- A triage assessment (accepted / declined / needs more info)
  within **30 days**.
- For accepted issues, a fix and coordinated disclosure plan
  proposed within **90 days** of acknowledgement.

If you do not receive a response within those windows, you may
escalate by emailing the maintainer listed in `Cargo.toml` /
`package.json`.

## Scope

### In scope

- The Saarthi desktop application binary and its Rust backend.
- The bundled front-end (React/TypeScript code in `src/`).
- Tauri permission manifests and IPC commands defined in this
  repository.
- The build and packaging pipeline shipped from this repository.

### Out of scope

The following are explicitly **outside** Saarthi's threat model.
Reports about them will be closed:

- **Spawned shells.** Saarthi launches PowerShell / cmd / WSL by
  design. Any command those shells run is the user's responsibility.
- **Third-party agents.** Claude Code, Codex, Cursor, and other CLI
  agents are external programs. Vulnerabilities in those tools
  belong to their upstream maintainers.
- **MCP servers.** Saarthi reads MCP config files to display what's
  installed; it does not execute or validate MCP server payloads.
- **Browser-pane navigation.** The Browser pane loads arbitrary
  URLs the user types. Renderer-level vulnerabilities in WebView2
  / WebKit / WebKitGTK belong to those upstreams.
- **Untrusted local files.** A user opening a malicious file via
  Saarthi's preview overlay is outside scope; the preview enforces
  byte caps (256 KB text, 8 MB image) and binary detection, but
  is not a sandbox for executable content.
- **Side-channel attacks** requiring local code execution as the
  same user (Saarthi runs in that user's security context by design).

### Particularly interesting

If you are looking for somewhere to start auditing, these are the
highest-leverage surfaces:

- `src-tauri/src/pty.rs` — argument handling on `pty_spawn` (cwd, env, shell).
- `src-tauri/src/worktree.rs` — every Tauri command that shells out to `git`.
- `src-tauri/src/files.rs` — `read_file_text` / `read_file_base64` accept
  arbitrary paths from the renderer.
- `src-tauri/tauri.conf.json` — Content-Security-Policy and capabilities.
- `src/lib/mcpServers.ts` — secret-key masking heuristic.

## Disclosure preference

We prefer **coordinated disclosure**:

1. You report privately via the channels above.
2. We fix the issue and prepare a patch release.
3. We publish a CVE-quality advisory crediting you (or anonymously,
   as you prefer) once the patched release is available.

Public proof-of-concept code should not be published until the
advisory and patched release are out.

## Hall of fame

Researchers who responsibly report verified vulnerabilities will be
credited here (with their permission) once the issue is patched and
disclosed.

_No reports yet — be the first._
