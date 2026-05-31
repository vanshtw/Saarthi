# Contributing to Saarthi

Thanks for taking the time. Saarthi is small and opinionated, so the
contribution loop is correspondingly light.

## Before you start

- Open an issue (or comment on an existing one) describing what you
  want to change before writing a large patch. A 10-line bug fix is
  fine to PR cold; a new overlay or a parser change is worth
  aligning on first.
- Saarthi targets Windows first. PRs that improve cross-platform
  behavior are welcome, but please test on Windows too if you're on
  another OS.

## Dev setup

```powershell
git clone https://github.com/vanshtw/saarthi.git
cd saarthi
npm install
npm run tauri:dev
```

Prerequisites are listed in [README.md](README.md#install).

## Running checks

```powershell
# Type-check the front-end:
npx tsc -b --noEmit

# Build the front-end bundle (catches Vite-time errors):
npm run build

# Check the Rust side compiles:
cargo check --manifest-path src-tauri/Cargo.toml
```

There is no test suite yet. If you add one, please also add it to
the checklist above and to CI.

## Commit style

- Conventional-ish: `feat:`, `fix:`, `chore:`, `docs:`, `refactor:`.
- Keep the subject line under 72 characters.
- Body explains the **why**, not the **what** — the diff already
  shows what changed.

## Code style

- TypeScript: prefer narrow types, avoid `any`. The compiler is
  configured in `tsconfig.json`; respect it.
- React: function components, hooks. No class components.
- Rust: idiomatic 2021 edition; let `cargo fmt` do the formatting.
- Comments: explain non-obvious **why**. Don't restate code.

## File-touch etiquette

- `src/App.tsx` is large and serves as the stage orchestrator.
  Prefer pushing logic into `src/lib/*` or `src/components/*` over
  growing App.tsx.
- The block parser (`src/lib/blockParser.ts`) is performance-sensitive
  and downstream of multiple features (cost, quota, idle, comparison,
  pipelines). Treat changes there as cross-cutting.
- Personal greetings / status-bar taglines read from the
  `userName` setting (captured once on first launch). If you add
  new personal-touch text, route it through the same setting
  rather than hardcoding.

## Security

If you discover a vulnerability, please use GitHub's private
security advisory feature (Security tab → Report a vulnerability)
rather than opening a public issue.

## License

By contributing, you agree that your contributions will be licensed
under the [Apache License 2.0](LICENSE). You retain copyright on
your contributions; the project's copyright header continues to
read `Copyright 2026 Vansh Gupta`.
