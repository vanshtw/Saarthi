import { useEffect, useRef } from "react";
import { Terminal as XTerminal } from "@xterm/xterm";
import { FitAddon } from "@xterm/addon-fit";
import { WebglAddon } from "@xterm/addon-webgl";
import { SearchAddon } from "@xterm/addon-search";
import * as pty from "@/lib/pty";
import {
  detectAgentFromCommand,
  detectAgentFromOutput,
  AGENT_EXIT_COMMANDS,
  type AgentId,
} from "@/lib/agents";
import { BlockParser, stripAnsi } from "@/lib/blockParser";
import { type ShellKind } from "@/lib/profiles";
import styles from "./styles.module.css";

const SAARTHI_THEME = {
  background: "#1a1825",
  foreground: "#f7f4ec",
  cursor: "#ff6b1a",
  cursorAccent: "#1a1825",
  selectionBackground: "rgba(255, 107, 26, 0.35)",

  black: "#1a1825",
  red: "#e0413d",
  green: "#0f8b5c",
  yellow: "#f4c430",
  blue: "#5849b4",
  magenta: "#ff6b1a",
  cyan: "#0f8b8d",
  white: "#f7f4ec",

  brightBlack: "#5a5566",
  brightRed: "#ff6b6b",
  brightGreen: "#2dba85",
  brightYellow: "#ffd966",
  brightBlue: "#8c7bdb",
  brightMagenta: "#ff8d4d",
  brightCyan: "#2cb8b8",
  brightWhite: "#ffffff",
};

const isTauri =
  typeof window !== "undefined" && "__TAURI_INTERNALS__" in window;

export interface TerminalSearchController {
  findNext: (q: string) => boolean;
  findPrevious: (q: string) => boolean;
  clear: () => void;
}

interface Props {
  parser: BlockParser;
  activeAgent: AgentId | null;
  isActive: boolean;
  onAgentChange: (id: AgentId | null) => void;
  shell?: ShellKind;
  autoType?: string;
  cwd?: string;
  onPtyReady?: (id: string) => void;
  onShareIntent?: (text: string) => void;
  onBroadcastIntent?: (text: string) => void;
  /** Lets App ask "what's the current selection?" without holding a ref. */
  onRegisterSelectionGetter?: (getter: () => string) => void;
  /** Lets App drive the scrollback search via a controller. */
  onRegisterSearch?: (controller: TerminalSearchController) => void;
}

export default function Terminal({
  parser,
  activeAgent,
  isActive,
  onAgentChange,
  shell = "auto",
  autoType,
  cwd,
  onPtyReady,
  onShareIntent,
  onBroadcastIntent,
  onRegisterSelectionGetter,
  onRegisterSearch,
}: Props) {
  const hostRef = useRef<HTMLDivElement>(null);
  const termRef = useRef<XTerminal | null>(null);
  const fitRef = useRef<FitAddon | null>(null);
  const ptyIdRef = useRef<string | null>(null);

  // Track latest activeAgent / handler via refs so the long-lived
  // PTY data handler always sees current values.
  const agentRef = useRef(activeAgent);
  const onAgentChangeRef = useRef(onAgentChange);
  useEffect(() => {
    agentRef.current = activeAgent;
  }, [activeAgent]);
  useEffect(() => {
    onAgentChangeRef.current = onAgentChange;
  }, [onAgentChange]);

  // Input buffer for command detection
  const inputBufRef = useRef("");

  // Sliding window of recent output for fallback detection
  const recentOutputRef = useRef("");

  useEffect(() => {
    if (!hostRef.current) return;

    const term = new XTerminal({
      fontFamily:
        '"JetBrains Mono", "Cascadia Code", Consolas, "SF Mono", Menlo, monospace',
      fontSize: 13,
      lineHeight: 1.35,
      letterSpacing: 0,
      cursorBlink: true,
      cursorStyle: "bar",
      cursorWidth: 2,
      allowProposedApi: true,
      scrollback: 10000,
      theme: SAARTHI_THEME,
      rightClickSelectsWord: true,
    });

    const fit = new FitAddon();
    term.loadAddon(fit);

    const search = new SearchAddon();
    term.loadAddon(search);

    try {
      const webgl = new WebglAddon();
      term.loadAddon(webgl);
      webgl.onContextLoss(() => webgl.dispose());
    } catch (e) {
      console.warn("[term] WebGL renderer unavailable, using canvas:", e);
    }

    term.open(hostRef.current);
    termRef.current = term;
    fitRef.current = fit;

    // Expose a selection getter to App so prompt-variable resolution
    // ({{selection}}) can pull from the active pane at inject time.
    onRegisterSelectionGetter?.(() => term.getSelection().trim());

    onRegisterSearch?.({
      findNext: (q) =>
        q
          ? search.findNext(q, {
              caseSensitive: false,
              wholeWord: false,
              regex: false,
              incremental: true,
              decorations: {
                matchBackground: "#5849b4",
                matchOverviewRuler: "#ff6b1a",
                activeMatchBackground: "#ff6b1a",
                activeMatchColorOverviewRuler: "#ffd966",
              },
            })
          : false,
      findPrevious: (q) =>
        q
          ? search.findPrevious(q, {
              caseSensitive: false,
              wholeWord: false,
              regex: false,
              decorations: {
                matchBackground: "#5849b4",
                matchOverviewRuler: "#ff6b1a",
                activeMatchBackground: "#ff6b1a",
                activeMatchColorOverviewRuler: "#ffd966",
              },
            })
          : false,
      clear: () => {
        search.clearDecorations();
        search.clearActiveDecoration();
      },
    });

    // Custom key handler — intercept Ctrl+L (share) and Ctrl+Shift+L (broadcast)
    term.attachCustomKeyEventHandler((e) => {
      if (e.type !== "keydown") return true;
      const ctrl = e.ctrlKey || e.metaKey;
      if (ctrl && (e.key === "l" || e.key === "L")) {
        const sel = term.getSelection().trim();
        if (sel) {
          if (e.shiftKey && onBroadcastIntent) {
            // Ctrl+Shift+L — broadcast to all (selected) agent panes
            onBroadcastIntent(sel);
            term.clearSelection();
            return false;
          }
          if (!e.shiftKey && onShareIntent) {
            // Ctrl+L — share with one agent
            onShareIntent(sel);
            term.clearSelection();
            return false;
          }
        }
      }
      // Let App's keyboard shortcuts handle Ctrl+K, Ctrl+T, etc.
      if (ctrl && /^[ktw]$/i.test(e.key)) return false;
      // Ctrl+P (prompt library), Ctrl+O (workspaces), Ctrl+R (quick commands)
      // Ctrl+F (search), Ctrl+G (repo context), Ctrl+H (history),
      // Ctrl+Y (replay), Ctrl+B (notes), Ctrl+J (launcher)
      if (ctrl && /^[porfghybj]$/i.test(e.key)) return false;
      // Ctrl+\ (split view) — passes shift too
      if (ctrl && e.key === "\\") return false;
      // Ctrl+Tab too
      if (ctrl && e.key === "Tab") return false;
      // Ctrl+1..9
      if (ctrl && /^[1-9]$/.test(e.key)) return false;
      return true;
    });

    let unsubData: undefined | (() => void);
    let unsubExit: undefined | (() => void);

    const banner = () => {
      const lines = [
        "",
        "  \x1b[38;2;255;107;26mS A A R T H I\x1b[0m  \x1b[2mv0.1.0\x1b[0m",
        "  \x1b[2m── steer every agent ──────────────────────────\x1b[0m",
        "",
      ];
      term.writeln(lines.join("\r\n"));
    };

    // ── Track keystrokes → buffer → command detection ──
    const onKeystroke = (data: string) => {
      for (let i = 0; i < data.length; i++) {
        const ch = data[i];
        const code = ch.charCodeAt(0);

        if (ch === "\r" || ch === "\n") {
          const cmd = inputBufRef.current.trim();
          inputBufRef.current = "";
          if (!cmd) continue;

          // Push user input as a block (for the panel timeline)
          if (agentRef.current) parser.appendUserInput(cmd);

          // Agent command?
          const newAgent = detectAgentFromCommand(cmd);
          if (newAgent && newAgent !== agentRef.current) {
            onAgentChangeRef.current(newAgent);
            recentOutputRef.current = "";
          } else if (
            agentRef.current &&
            AGENT_EXIT_COMMANDS.test(cmd)
          ) {
            // Exit on a slight delay so any trailing output still flows
            setTimeout(() => onAgentChangeRef.current(null), 300);
          }
        } else if (code === 0x7f || ch === "\b") {
          // Backspace
          inputBufRef.current = inputBufRef.current.slice(0, -1);
        } else if (code === 0x03) {
          // Ctrl+C — abort current line
          inputBufRef.current = "";
        } else if (code === 0x1b) {
          // ESC sequence — skip past it without adding to buffer
          // CSI: ESC [ <params> <final>
          if (data[i + 1] === "[") {
            i += 1;
            while (
              i + 1 < data.length &&
              !/[\x40-\x7e]/.test(data[i + 1])
            ) {
              i += 1;
            }
            i += 1; // consume final byte
          } else {
            i += 1; // simple two-char escape
          }
        } else if (code >= 0x20 && code !== 0x7f) {
          // Printable
          inputBufRef.current += ch;
        }
      }
    };

    // ── Forward PTY output → xterm + parser ──
    const onPtyChunk = (data: string) => {
      term.write(data);
      // Feed parser only when an agent is active (saves work otherwise)
      if (agentRef.current) {
        parser.feed(data);
      } else {
        // Fallback: detect from output (in case user attached / resumed)
        const stripped = stripAnsi(data);
        recentOutputRef.current = (recentOutputRef.current + stripped).slice(
          -4096
        );
        const detected = detectAgentFromOutput(recentOutputRef.current);
        if (detected) {
          onAgentChangeRef.current(detected);
          recentOutputRef.current = "";
        }
      }
    };

    const wireToPty = async () => {
      // CRITICAL: fit xterm to its container BEFORE spawning the PTY.
      // Otherwise term.cols = 80 (default) but the visible terminal is
      // ~140 cols wide. Claude Code (and any other TUI) renders its
      // banner sized for 80 and stacks boxes on top of each other when
      // shown in a 140-wide xterm. Wait two frames so the host div has
      // its real dimensions, fit, *then* spawn.
      await new Promise<void>((r) =>
        requestAnimationFrame(() => requestAnimationFrame(() => r()))
      );
      try {
        fit.fit();
      } catch {
        // If container still has 0x0 (pane is currently hidden), xterm
        // keeps its default 80x24; resize via the ResizeObserver below
        // will correct it once the pane becomes visible.
      }

      banner();

      if (!isTauri) {
        term.writeln(
          "\x1b[38;2;244;196;48m  ⚠  Running in browser dev mode — PTY backend disabled.\x1b[0m"
        );
        term.writeln(
          "  \x1b[2mLaunch with `npm run tauri:dev` to spawn a real shell.\x1b[0m"
        );
        term.writeln("");
        term.write("  saarthi> ");
        term.onData((data) => {
          if (data === "\r") {
            term.write("\r\n  saarthi> ");
          } else if (data === "" || data === "\b") {
            term.write("\b \b");
          } else {
            term.write(data);
          }
          onKeystroke(data);
        });
        return;
      }

      try {
        const id = await pty.spawn({
          shell,
          cwd,
          cols: term.cols,
          rows: term.rows,
        });
        ptyIdRef.current = id;
        onPtyReady?.(id);

        // Auto-type startup command (e.g., "claude\r" for an agent pane)
        if (autoType) {
          setTimeout(() => {
            pty.write(id, autoType).catch((e) =>
              console.warn("[term] autoType failed:", e)
            );
          }, 250);
        }

        unsubData = await pty.onData(({ id: eid, data }) => {
          if (eid === id) onPtyChunk(data);
        });
        unsubExit = await pty.onExit(({ id: eid, code }) => {
          if (eid === id) {
            term.writeln(
              `\r\n\x1b[2m[shell exited with code ${code ?? "n/a"}]\x1b[0m`
            );
            if (agentRef.current) onAgentChangeRef.current(null);
          }
        });

        term.onData((data) => {
          onKeystroke(data);
          pty.write(id, data).catch((e) =>
            console.warn("[term] pty.write failed:", e)
          );
        });
      } catch (e) {
        term.writeln(
          `\r\n\x1b[38;2;224;65;61m  ✖ Failed to spawn shell: ${String(e)}\x1b[0m`
        );
      }
    };

    wireToPty();

    const ro = new ResizeObserver(() => {
      // Skip when the pane is hidden (display:none → 0×0). Calling fit()
      // on a 0-pixel container collapses xterm to a tiny width and breaks
      // the terminal layout for the rest of the session.
      const host = hostRef.current;
      if (!host || host.offsetWidth === 0 || host.offsetHeight === 0) return;
      try {
        fit.fit();
        if (ptyIdRef.current) {
          pty.resize(ptyIdRef.current, term.cols, term.rows).catch(() => {});
        }
      } catch {
        // ignore
      }
    });
    ro.observe(hostRef.current);

    return () => {
      ro.disconnect();
      unsubData?.();
      unsubExit?.();
      if (ptyIdRef.current) {
        pty.kill(ptyIdRef.current).catch(() => {});
      }
      term.dispose();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Auto-focus the xterm when this pane becomes active.
  useEffect(() => {
    if (isActive && termRef.current) {
      requestAnimationFrame(() => {
        termRef.current?.focus();
        try {
          fitRef.current?.fit();
        } catch {
          // ignore
        }
      });
    }
  }, [isActive]);

  return (
    <div className={styles.root}>
      <div ref={hostRef} className={styles.host} />
    </div>
  );
}
