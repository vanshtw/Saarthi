import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { settings } from "@/lib/store";
import { type AgentId, getAgent } from "@/lib/agents";
import { type Pane, createPane, defaultTitle } from "@/lib/panes";
import { type Profile, PROFILES, DEFAULT_PROFILE } from "@/lib/profiles";
import { type Command } from "@/lib/commands";
import * as wt from "@/lib/worktree";
import * as usage from "@/lib/usage";
import * as sessions from "@/lib/sessions";
import * as promptsModule from "@/lib/prompts";
import * as workspacesModule from "@/lib/workspaces";
import * as idleWatch from "@/lib/idleWatch";
import * as quickCommands from "@/lib/quickCommands";
import { resolveVars } from "@/lib/promptVars";
import { blocksToMarkdown, copyToClipboard } from "@/lib/exporter";
import { route as routeNotification } from "@/lib/notifications";
import { fetchContext, renderBrief } from "@/lib/repoContext";
import { probe as smartProbe, loadContextFile } from "@/lib/smartContext";
import * as actionHistory from "@/lib/actionHistory";
import * as templates from "@/lib/templates";
import * as pipelinesLib from "@/lib/pipelines";
import * as pipelineRunner from "@/lib/pipelineRunner";
import * as quota from "@/lib/quota";
import { seedDefaults } from "@/lib/quickLaunch";
import WelcomeScene from "@/components/WelcomeScene/WelcomeScene";
import DailyWelcome from "@/components/DailyWelcome/DailyWelcome";
import TitleBar from "@/components/TitleBar/TitleBar";
import TabRail from "@/components/TabRail/TabRail";
import Terminal from "@/components/Terminal/Terminal";
// AgentPanel removed from the UI (component file kept for parser
// types / future reuse). Parser still runs underneath — it powers
// cost meter, quota, idle pings, edit counts, and pipelines.
import BrowserPane from "@/components/BrowserPane/BrowserPane";
import ToastHost from "@/components/ToastHost/ToastHost";
import VoiceCapture from "@/components/VoiceCapture/VoiceCapture";
import HelpOverlay from "@/components/HelpOverlay/HelpOverlay";
import ActivityOverlay from "@/components/ActivityOverlay/ActivityOverlay";
import SessionsOverlay from "@/components/SessionsOverlay/SessionsOverlay";
import PromptLibrary from "@/components/PromptLibrary/PromptLibrary";
import WorkspacesOverlay from "@/components/WorkspacesOverlay/WorkspacesOverlay";
import QuickCommands from "@/components/QuickCommands/QuickCommands";
import FilePreviewOverlay from "@/components/FilePreviewOverlay/FilePreviewOverlay";
import SearchBar from "@/components/SearchBar/SearchBar";
import BackupOverlay from "@/components/BackupOverlay/BackupOverlay";
import ActionHistoryOverlay from "@/components/ActionHistoryOverlay/ActionHistoryOverlay";
import ComparisonOverlay from "@/components/ComparisonOverlay/ComparisonOverlay";
import NotesOverlay from "@/components/NotesOverlay/NotesOverlay";
import TemplatesOverlay from "@/components/TemplatesOverlay/TemplatesOverlay";
import TourOverlay from "@/components/TourOverlay/TourOverlay";
import PipelinesOverlay from "@/components/PipelinesOverlay/PipelinesOverlay";
import LauncherOverlay, {
  type OverlayId,
} from "@/components/LauncherOverlay/LauncherOverlay";
import QuotaOverlay from "@/components/QuotaOverlay/QuotaOverlay";
import SkillsOverlay from "@/components/SkillsOverlay/SkillsOverlay";
import McpOverlay from "@/components/McpOverlay/McpOverlay";
import { type TerminalSearchController } from "@/components/Terminal/Terminal";
import { toast } from "@/lib/toast";
import * as pty from "@/lib/pty";
import * as activity from "@/lib/activity";
import CommandPalette from "@/components/CommandPalette/CommandPalette";
import SettingsOverlay from "@/components/SettingsOverlay/SettingsOverlay";
import CostOverlay from "@/components/CostOverlay/CostOverlay";
import WorktreeCloseDialog from "@/components/WorktreeCloseDialog/WorktreeCloseDialog";

type Stage = "cinematic" | "still" | "workspace";

export default function App() {
  const [stage, setStage] = useState<Stage>(() =>
    settings.get("hasSeenWelcome") ? "still" : "cinematic"
  );

  // ── Pane state ─────────────────────────────────────────────────
  // On first render, try to restore the last session. If none exists
  // (or it resolves to zero valid panes), fall back to a single default
  // shell pane.
  const initial = useMemo(() => {
    const snap = sessions.getAutoSnapshot();
    if (snap) {
      const resolved = sessions.resolveProfiles(snap);
      if (resolved.length > 0) {
        const panesArr = resolved.map(({ profile, snapshot }) => {
          const p = createPane(profile, {
            cwd: snapshot.cwd,
            url: snapshot.url,
          });
          if (snapshot.customTitle) p.customTitle = snapshot.customTitle;
          return p;
        });
        const idx = Math.max(0, Math.min(snap.activeIdx, panesArr.length - 1));
        return { panes: panesArr, activeId: panesArr[idx].id, restored: true };
      }
    }
    const p = createPane(DEFAULT_PROFILE);
    return { panes: [p], activeId: p.id, restored: false };
  }, []);
  const [panes, setPanes] = useState<Pane[]>(initial.panes);
  const [activeId, setActiveId] = useState<string>(initial.activeId);
  const restoredOnceRef = useRef(initial.restored);

  // ── Broadcast (multi-agent target set) ─────────────────────────
  const [broadcastIds, setBroadcastIds] = useState<Set<string>>(
    () => new Set()
  );

  // ── Split view ─────────────────────────────────────────────────
  // When non-null, the workspace shows two panes side-by-side. The
  // primary slot is activeId; the secondary slot is secondaryPaneId.
  const [secondaryPaneId, setSecondaryPaneId] = useState<string | null>(
    null
  );
  const [splitRatio, setSplitRatio] = useState<number>(0.5);
  const secondaryPaneIdRef = useRef<string | null>(secondaryPaneId);
  useEffect(() => {
    secondaryPaneIdRef.current = secondaryPaneId;
  }, [secondaryPaneId]);

  // ── Overlays ───────────────────────────────────────────
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [costOpen, setCostOpen] = useState(false);
  const [helpOpen, setHelpOpen] = useState(false);
  const [activityOpen, setActivityOpen] = useState(false);
  const [sessionsOpen, setSessionsOpen] = useState(false);
  const [promptsOpen, setPromptsOpen] = useState(false);
  const [workspacesOpen, setWorkspacesOpen] = useState(false);
  const [quickCommandsOpen, setQuickCommandsOpen] = useState(false);
  const [previewFilePath, setPreviewFilePath] = useState<string | null>(null);
  const [searchOpen, setSearchOpen] = useState(false);
  const [backupOpen, setBackupOpen] = useState(false);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [comparisonOpen, setComparisonOpen] = useState(false);
  const [notesOpen, setNotesOpen] = useState(false);
  const [templatesOpen, setTemplatesOpen] = useState(false);
  const [tourOpen, setTourOpen] = useState(false);
  const [pipelinesOpen, setPipelinesOpen] = useState(false);
  const [launcherOpen, setLauncherOpen] = useState(false);
  const [quotaOpen, setQuotaOpen] = useState(false);
  const [skillsOpen, setSkillsOpen] = useState(false);
  const [mcpOpen, setMcpOpen] = useState(false);
  const [renamingId, setRenamingId] = useState<string | null>(null);

  // Pending worktree close (parallel pane awaiting Keep/Discard decision)
  const [pendingWorktreeClose, setPendingWorktreeClose] = useState<{
    paneId: string;
    worktreePath: string;
    worktreeBranch: string;
    paneTitle: string;
  } | null>(null);

  // Keep refs synced for use inside long-lived listeners
  const activeIdRef = useRef(activeId);
  useEffect(() => {
    activeIdRef.current = activeId;
  }, [activeId]);

  const panesRef = useRef(panes);
  useEffect(() => {
    panesRef.current = panes;
  }, [panes]);

  const broadcastIdsRef = useRef(broadcastIds);
  useEffect(() => {
    broadcastIdsRef.current = broadcastIds;
  }, [broadcastIds]);

  // Quota starts at zero. Users can seed their dashboard values
  // manually via the Quota overlay (per-agent "set used" action).

  // ── Selection getters per pane (so prompt {{selection}} can resolve) ──
  const selectionGettersRef = useRef<Map<string, () => string>>(new Map());
  const registerSelectionGetter = useCallback(
    (paneId: string) => (getter: () => string) => {
      selectionGettersRef.current.set(paneId, getter);
    },
    []
  );

  const currentSelection = useCallback((): string => {
    const id = activeIdRef.current;
    const fn = selectionGettersRef.current.get(id);
    try {
      return fn?.() ?? "";
    } catch {
      return "";
    }
  }, []);

  // ── Per-pane search controllers (Phase 10) ─────────────────────
  const searchControllersRef = useRef<
    Map<string, TerminalSearchController>
  >(new Map());
  const registerSearch = useCallback(
    (paneId: string) => (controller: TerminalSearchController) => {
      searchControllersRef.current.set(paneId, controller);
    },
    []
  );

  // Resolve the controller for whichever pane is active (or null if
  // the pane is a browser, hasn't mounted yet, etc.).
  const activeSearchController = useMemo(() => {
    if (!searchOpen) return null;
    return searchControllersRef.current.get(activeId) ?? null;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchOpen, activeId, panes.length]);

  // Close the search bar when switching to a non-terminal pane —
  // it makes no sense for browser panes, and stale searches would
  // be confusing.
  useEffect(() => {
    if (!searchOpen) return;
    const p = panes.find((x) => x.id === activeId);
    if (!p || p.kind !== "terminal") setSearchOpen(false);
  }, [searchOpen, activeId, panes]);

  // ── Session autosave ─────────────────────────────────────────────
  // Debounced — every meaningful pane change triggers a save 800ms later.
  useEffect(() => {
    const t = setTimeout(() => {
      const idx = panes.findIndex((p) => p.id === activeId);
      sessions.autoSnapshot(panes, idx);
    }, 800);
    return () => clearTimeout(t);
  }, [panes, activeId]);

  // Surface a restoration toast once on launch so the user knows what
  // happened (and can recover if it picked the wrong layout). Wait for
  // the workspace stage so the toast lands where the user can see it
  // (rather than during the welcome cinematic).
  useEffect(() => {
    if (stage !== "workspace") return;
    if (restoredOnceRef.current && initial.panes.length > 0) {
      restoredOnceRef.current = false;
      toast.info(
        "restored last session",
        `${initial.panes.length} pane${initial.panes.length === 1 ? "" : "s"} reopened`
      );
    }
  }, [stage, initial.panes.length]);

  // ── Per-pane parser subscriptions for notifications + cost ────
  useEffect(() => {
    const unsubs: Array<() => void> = [];
    for (const p of panes) {
      const unsub = p.parser.subscribe((_blocks, event) => {
        if (event.type !== "added" || !event.block) return;
        const k = event.block.kind;
        // Notifications: ping the rail for attention-getting blocks
        const attention =
          k === "plan" || k === "prompt" || k === "file-edit";
        if (attention && activeIdRef.current !== p.id) {
          setPanes((prev) =>
            prev.map((x) =>
              x.id === p.id ? { ...x, unread: x.unread + 1 } : x
            )
          );
        }

        // Activity log: capture significant events
        const b = event.block;
        const agentName = p.agent ? p.agent : undefined;
        if (b.kind === "tool-call") {
          activity.log({
            kind: "tool-call",
            paneId: p.id,
            paneTitle: p.title,
            agent: agentName,
            summary: `${b.tool}${b.args ? `(${b.args})` : ""}`,
            meta: { tool: b.tool, args: b.args },
          });
        } else if (b.kind === "plan") {
          activity.log({
            kind: "plan",
            paneId: p.id,
            paneTitle: p.title,
            agent: agentName,
            summary: `plan · ${b.items.length} step${b.items.length === 1 ? "" : "s"}`,
            meta: { items: b.items },
          });
        } else if (b.kind === "file-edit") {
          activity.log({
            kind: "file-edit",
            paneId: p.id,
            paneTitle: p.title,
            agent: agentName,
            summary: `${b.path} (+${b.added} −${b.removed})`,
            meta: { path: b.path, added: b.added, removed: b.removed },
          });
        } else if (b.kind === "usage") {
          if (b.tokens || b.costUsd) {
            activity.log({
              kind: "usage",
              paneId: p.id,
              paneTitle: p.title,
              agent: agentName,
              summary: `${b.tokens ?? 0} tok${
                b.costUsd ? ` · $${b.costUsd.toFixed(3)}` : ""
              }`,
              meta: { tokens: b.tokens, cost: b.costUsd },
            });
          }
        } else if (b.kind === "user-input") {
          activity.log({
            kind: "user-input",
            paneId: p.id,
            paneTitle: p.title,
            agent: agentName,
            summary: b.text.slice(0, 120),
          });
        }
      });
      unsubs.push(unsub);
    }
    return () => unsubs.forEach((u) => u());
    // Resubscribe whenever the set of panes changes by reference.
  }, [panes]);

  useEffect(() => {
    if (stage === "still" && !settings.get("hasSeenWelcome")) {
      settings.set("hasSeenWelcome", true);
    }
  }, [stage]);

  // ── Pane commands ──────────────────────────────────────────────
  const selectPane = useCallback((id: string) => {
    // In split mode, clicking the secondary tab swaps primary↔secondary
    // rather than collapsing the split. Outside split mode this is a
    // straight set-active.
    if (
      secondaryPaneIdRef.current &&
      id === secondaryPaneIdRef.current &&
      id !== activeIdRef.current
    ) {
      const oldPrimary = activeIdRef.current;
      setActiveId(id);
      setSecondaryPaneId(oldPrimary);
    } else {
      setActiveId(id);
    }
    setPanes((prev) => prev.map((p) => (p.id === id ? { ...p, unread: 0 } : p)));
  }, []);

  // Toggle the split view. When opening, fill the secondary slot with
  // either the next existing pane (if any) or skip (one pane = no split).
  const toggleSplit = useCallback(() => {
    setSecondaryPaneId((cur) => {
      if (cur) return null;
      const live = panesRef.current;
      if (live.length < 2) {
        toast.info(
          "split needs two panes",
          "spawn another with Ctrl+T then Ctrl+\\\\"
        );
        return null;
      }
      const activeIdx = live.findIndex((p) => p.id === activeIdRef.current);
      const next = live[(activeIdx + 1) % live.length];
      return next ? next.id : null;
    });
  }, []);

  // Cycle the secondary slot through the other panes (Ctrl+Shift+\).
  const cycleSecondary = useCallback(() => {
    if (!secondaryPaneIdRef.current) return;
    const live = panesRef.current;
    const others = live.filter((p) => p.id !== activeIdRef.current);
    if (others.length === 0) {
      setSecondaryPaneId(null);
      return;
    }
    const curIdx = others.findIndex(
      (p) => p.id === secondaryPaneIdRef.current
    );
    const next = others[(curIdx + 1) % others.length];
    setSecondaryPaneId(next.id);
  }, []);

  const newPane = useCallback(
    async (profile: Profile = DEFAULT_PROFILE, cwdOverride?: string) => {
      const extras: Partial<Pane> = {};

      if (cwdOverride && !profile.parallel) {
        extras.cwd = cwdOverride;
      }

      // Parallel profiles preflight: find repo → create worktree.
      if (profile.parallel) {
        try {
          const start = cwdOverride ?? (await wt.cwd());
          if (start) {
            const root = await wt.repoRoot(start);
            if (root) {
              const info = await wt.worktreeAdd(root);
              extras.cwd = info.path;
              extras.worktreePath = info.path;
              extras.worktreeBranch = info.branch;
            } else {
              console.warn(
                "[parallel] no git repo found in cwd — falling back to normal spawn"
              );
            }
          }
        } catch (e) {
          console.warn("[parallel] worktree add failed:", e);
        }
      }

      const p = createPane(profile, extras);
      setPanes((prev) => [...prev, p]);
      setActiveId(p.id);

      // Workspaces auto-track: record the cwd we just spawned in.
      if (extras.cwd) {
        workspacesModule.touch(extras.cwd);
      }
    },
    []
  );

  // Final close — drops the pane from state and (optionally) removes
  // its worktree. Used by both the immediate close path (non-parallel
  // panes) and the dialog Keep / Discard handlers.
  const finalizeClose = useCallback(
    (id: string, removeWorktree: boolean) => {
      setPanes((prev) => {
        if (prev.length <= 1) return prev;
        const idx = prev.findIndex((p) => p.id === id);
        const target = prev[idx];

        if (removeWorktree && target?.worktreePath) {
          wt.worktreeRemove(target.worktreePath, true).catch((e) =>
            console.warn("[worktree] remove failed:", e)
          );
        }

        const next = prev.filter((p) => p.id !== id);
        if (id === activeIdRef.current && next.length > 0) {
          const fallbackIdx = Math.min(Math.max(0, idx - 1), next.length - 1);
          setActiveId(next[fallbackIdx].id);
        }
        // If the closed pane was in the split's secondary slot, clear
        // that slot (single-view returns). Otherwise leave it alone.
        if (id === secondaryPaneIdRef.current) {
          setSecondaryPaneId(null);
        }
        // Also drop it from the broadcast set so we don't ghost-target.
        setBroadcastIds((prev) => {
          if (!prev.has(id)) return prev;
          const next = new Set(prev);
          next.delete(id);
          return next;
        });
        return next;
      });
    },
    []
  );

  const closePane = useCallback(
    (id: string) => {
      const target = panesRef.current.find((p) => p.id === id);
      // Parallel pane: open the close dialog so user picks keep vs. discard.
      if (target?.worktreePath && target?.worktreeBranch) {
        setPendingWorktreeClose({
          paneId: id,
          worktreePath: target.worktreePath,
          worktreeBranch: target.worktreeBranch,
          paneTitle: target.title,
        });
        return;
      }
      // Plain pane: close immediately.
      finalizeClose(id, false);
    },
    [finalizeClose]
  );

  const setPanePtyId = useCallback((paneId: string, ptyId: string) => {
    setPanes((prev) =>
      prev.map((p) => (p.id === paneId ? { ...p, ptyId } : p))
    );
  }, []);

  // ── Broadcast helpers ─────────────────────────────────────────
  const toggleBroadcast = useCallback((paneId: string) => {
    setBroadcastIds((prev) => {
      const next = new Set(prev);
      if (next.has(paneId)) {
        next.delete(paneId);
      } else {
        next.add(paneId);
      }
      return next;
    });
  }, []);

  // Broadcast text from `sourcePaneId` to every selected agent pane.
  // Falls back to all agent panes if no broadcast set is configured.
  const handleBroadcastIntent = useCallback(
    async (sourcePaneId: string, text: string) => {
      const all = panesRef.current;
      const bSet = broadcastIdsRef.current;

      // Selected agent panes (with a live PTY); fall back to all agent
      // panes when the user hasn't built a selection yet.
      const candidates = all.filter((p) => p.agent && p.ptyId);
      let targets =
        bSet.size > 0
          ? candidates.filter((p) => bSet.has(p.id))
          : candidates;

      if (targets.length === 0) {
        toast.warn(
          "no broadcast targets",
          "spawn at least one agent pane (or shift+click tabs to select)"
        );
        return;
      }

      let okCount = 0;
      await Promise.all(
        targets.map(async (t) => {
          try {
            await pty.write(t.ptyId!, text);
            okCount += 1;
          } catch (e) {
            console.warn("[broadcast] write failed:", t.id, e);
          }
        })
      );

      const fromSelf = targets.some((t) => t.id === sourcePaneId);
      const noun = okCount === 1 ? "pane" : "panes";
      toast.success(
        `broadcast → ${okCount} ${noun}`,
        bSet.size > 0
          ? `selected ${bSet.size} target${bSet.size === 1 ? "" : "s"}`
          : fromSelf
          ? "all active agents"
          : "all agent panes"
      );
      activity.log({
        kind: "user-input",
        paneId: sourcePaneId,
        paneTitle: "broadcast",
        summary: `broadcast to ${okCount} ${noun}: ${text.slice(0, 80)}`,
      });
      actionHistory.record({
        kind: "broadcast",
        label:
          text.length > 60 ? `${text.slice(0, 60).trim()}…` : text.trim(),
        preview: text,
        targetPaneIds: targets.map((t) => t.id),
        targetLabels: targets.map(
          (t) =>
            (t.agent && getAgent(t.agent)?.displayName) ??
            t.customTitle ??
            t.title
        ),
        replay: () => handleBroadcastIntent(sourcePaneId, text),
      });
    },
    []
  );

  // Inject a prompt body into the active pane (or, if active is not an
  // agent pane, into the most-recent agent pane). Resolves {{var}}
  // placeholders against the target pane's context just before sending.
  const handlePromptInject = useCallback(
    async (body: string, promptTitle?: string) => {
      const all = panesRef.current;
      const active = all.find((p) => p.id === activeIdRef.current);
      let target = active?.agent && active.ptyId ? active : undefined;
      if (!target) {
        const candidates = all
          .filter((p) => p.agent && p.ptyId)
          .sort((a, b) => b.createdAt - a.createdAt);
        target = candidates[0];
      }
      if (!target || !target.ptyId) {
        toast.warn(
          "no agent pane to inject into",
          "spawn a Claude/Codex pane first"
        );
        return;
      }

      // Resolve {{var}} placeholders against the live context.
      const selection = currentSelection();
      const { text, missing } = await resolveVars(body, {
        selection,
        targetPane: target,
        sourcePane: active,
      });

      try {
        await pty.write(target.ptyId, text);
        const agentName = target.agent
          ? getAgent(target.agent)?.displayName ?? target.agent
          : target.title;
        const subtitle =
          missing.length > 0
            ? `injected — but {{${missing.join("}}, {{")}}} couldn't resolve`
            : promptTitle ?? "snippet injected";
        if (missing.length > 0) {
          toast.warn(`prompt → ${agentName}`, subtitle);
        } else {
          toast.success(`prompt → ${agentName}`, subtitle);
        }
        if (target.id !== activeIdRef.current) {
          setActiveId(target.id);
        }
        actionHistory.record({
          kind: "prompt",
          label: promptTitle ?? "prompt",
          preview: body,
          targetPaneIds: [target.id],
          targetLabels: [agentName],
          replay: () => handlePromptInject(body, promptTitle),
        });
      } catch (e) {
        toast.error("inject failed", String(e));
      }
    },
    [currentSelection]
  );

  // Find the inject target for the prompt library footer hint.
  const promptInjectTargetLabel = useMemo(() => {
    const all = panes;
    const active = all.find((p) => p.id === activeId);
    let target = active?.agent && active.ptyId ? active : undefined;
    if (!target) {
      const cands = all
        .filter((p) => p.agent && p.ptyId)
        .sort((a, b) => b.createdAt - a.createdAt);
      target = cands[0];
    }
    if (!target?.agent) return undefined;
    return getAgent(target.agent)?.displayName ?? target.agent;
  }, [panes, activeId]);

  // Quick commands run in whichever pane is active (no agent fallback —
  // shell commands belong in the active terminal regardless of agent).
  const quickRunTargetLabel = useMemo(() => {
    const active = panes.find((p) => p.id === activeId);
    if (!active?.ptyId) return undefined;
    return active.customTitle ?? active.title;
  }, [panes, activeId]);

  // Repo-context injector. Pulls a fresh snapshot of git state at the
  // active pane's cwd and pastes a markdown brief into the agent's
  // input. No-op if there's no agent pane to receive it.
  const handleRepoContextInject = useCallback(async () => {
    const all = panesRef.current;
    const active = all.find((p) => p.id === activeIdRef.current);
    let target = active?.agent && active.ptyId ? active : undefined;
    if (!target) {
      const cands = all
        .filter((p) => p.agent && p.ptyId)
        .sort((a, b) => b.createdAt - a.createdAt);
      target = cands[0];
    }
    if (!target || !target.ptyId) {
      toast.warn(
        "no agent pane to inject into",
        "spawn a Claude/Codex pane first"
      );
      return;
    }
    try {
      const probePath = target.cwd ?? (await wt.cwd()) ?? "";
      if (!probePath) {
        toast.warn("no cwd to summarize", "pane has no working directory");
        return;
      }
      const ctx = await fetchContext(probePath);
      const brief = renderBrief(ctx, probePath);
      await pty.write(target.ptyId, brief);
      const agentName = target.agent
        ? getAgent(target.agent)?.displayName ?? target.agent
        : target.title;
      toast.success(
        `context → ${agentName}`,
        ctx.repoRoot
          ? `${ctx.recentCommits.length} commit${
              ctx.recentCommits.length === 1 ? "" : "s"
            }${ctx.dirty ? " · dirty" : ""}`
          : "no git repo — sent cwd only"
      );
      if (target.id !== activeIdRef.current) setActiveId(target.id);
      actionHistory.record({
        kind: "context",
        label: `repo context (${ctx.branch ?? "no branch"})`,
        preview: brief,
        targetPaneIds: [target.id],
        targetLabels: [agentName],
        replay: () => handleRepoContextInject(),
      });
    } catch (e) {
      toast.error("context fetch failed", String(e));
    }
  }, []);

  const handleQuickRun = useCallback(
    async (body: string, opts: { manualSubmit?: boolean }) => {
      const active = panesRef.current.find(
        (p) => p.id === activeIdRef.current
      );
      if (!active || !active.ptyId) {
        toast.warn(
          "no pty in active pane",
          "wait for the shell to spawn, or pick another pane"
        );
        return;
      }
      const selection = currentSelection();
      const { text, missing } = await resolveVars(body, {
        selection,
        targetPane: active,
        sourcePane: active,
      });
      const send = opts.manualSubmit ? text : text + "\r";
      try {
        await pty.write(active.ptyId, send);
        if (missing.length > 0) {
          toast.warn(
            "command sent",
            `{{${missing.join("}}, {{")}}} couldn't resolve`
          );
        } else {
          toast.success(
            "command sent",
            opts.manualSubmit
              ? "press Enter in the terminal to run"
              : `→ ${active.customTitle ?? active.title}`
          );
        }
        actionHistory.record({
          kind: "quick",
          label:
            body.length > 60 ? `${body.slice(0, 60).trim()}…` : body.trim(),
          preview: body,
          targetPaneIds: [active.id],
          targetLabels: [active.customTitle ?? active.title],
          replay: () =>
            handleQuickRun(body, { manualSubmit: opts.manualSubmit }),
        });
      } catch (e) {
        toast.error("send failed", String(e));
      }
    },
    [currentSelection]
  );

  // ── Templates ─────────────────────────────────────────────────
  // Applies a template by spawning each slot's pane in sequence. The
  // {{workspace}} placeholder in a slot's cwd is resolved against the
  // active pane's cwd at apply time. Slots spawn additively; existing
  // panes stay open.
  const handleApplyTemplate = useCallback(
    async (templateId: string) => {
      const tpl = templates.get(templateId);
      if (!tpl) {
        toast.error("template not found");
        return;
      }
      const activeWs =
        panesRef.current.find((p) => p.id === activeIdRef.current)?.cwd ??
        null;
      const resolved = templates.resolveSlots(tpl, activeWs);
      if (resolved.length === 0) {
        toast.warn("template empty", "no slots to spawn");
        return;
      }
      // Spawn sequentially so worktree creation (for parallel slots)
      // doesn't race on the same git repo.
      for (const slot of resolved) {
        try {
          await newPane(slot.profile, slot.cwd);
        } catch (e) {
          console.warn("[template] slot failed:", slot.profile.id, e);
        }
      }
      toast.success(
        `${tpl.name} applied`,
        `${resolved.length} pane${resolved.length === 1 ? "" : "s"} spawned`
      );
    },
    [newPane]
  );

  // ── Sessions ──────────────────────────────────────────────────
  const handleSaveSession = useCallback(
    (name: string) => {
      const idx = panesRef.current.findIndex(
        (p) => p.id === activeIdRef.current
      );
      const snap = sessions.saveNamed(name, panesRef.current, idx);
      if (!snap) {
        toast.warn(
          "couldn't save session",
          "name is empty, or no eligible panes (parallel panes are skipped)"
        );
        return;
      }
      toast.success(
        `saved · ${snap.name}`,
        `${snap.panes.length} pane${snap.panes.length === 1 ? "" : "s"}`
      );
    },
    []
  );

  const handleLoadSession = useCallback(
    (id: string) => {
      const snap = sessions.getById(id);
      if (!snap) {
        toast.error("session not found");
        return;
      }
      const resolved = sessions.resolveProfiles(snap);
      if (resolved.length === 0) {
        toast.warn("nothing to restore", "snapshot had no valid panes");
        return;
      }
      // Tear down current parallel worktrees gracefully (fire-and-forget)
      for (const p of panesRef.current) {
        if (p.worktreePath) {
          wt.worktreeRemove(p.worktreePath, true).catch(() => {});
        }
      }
      const newPanes = resolved.map(({ profile, snapshot }) => {
        const np = createPane(profile, {
          cwd: snapshot.cwd,
          url: snapshot.url,
        });
        if (snapshot.customTitle) np.customTitle = snapshot.customTitle;
        return np;
      });
      const idx = Math.max(0, Math.min(snap.activeIdx, newPanes.length - 1));
      setPanes(newPanes);
      setActiveId(newPanes[idx].id);
      setBroadcastIds(new Set());
      toast.info(
        `loaded · ${snap.name}`,
        `${newPanes.length} pane${newPanes.length === 1 ? "" : "s"} reopened`
      );
    },
    []
  );

  // Cross-pane share intent. Routes the selected text to the most
  // useful target: prefer the source pane's agent, else fall back to
  // the most recently created agent pane.
  const handleShareIntent = useCallback(
    async (sourcePaneId: string, text: string) => {
      const source = panesRef.current.find((p) => p.id === sourcePaneId);
      let target = source?.agent && source.ptyId ? source : undefined;

      if (!target) {
        // Find most-recent agent pane with a known PTY id
        const candidates = panesRef.current
          .filter((p) => p.agent && p.ptyId)
          .sort((a, b) => b.createdAt - a.createdAt);
        target = candidates[0];
      }

      if (!target || !target.ptyId) {
        toast.warn(
          "no agent to share with",
          "spawn a Claude/Codex pane to use Ctrl+L"
        );
        return;
      }

      try {
        await pty.write(target.ptyId, text);
        const agentName = target.agent
          ? getAgent(target.agent)?.displayName ?? target.agent
          : target.title;
        const fromSelf = target.id === sourcePaneId;
        toast.success(
          fromSelf
            ? `shared with ${agentName}`
            : `shared → ${agentName}`,
          fromSelf
            ? "selection injected into agent input"
            : "switched target — agent is in another pane"
        );
        // If cross-pane, also focus the target pane
        if (!fromSelf) {
          setActiveId(target.id);
        }
        actionHistory.record({
          kind: "share",
          label:
            text.length > 60 ? `${text.slice(0, 60).trim()}…` : text.trim(),
          preview: text,
          targetPaneIds: [target.id],
          targetLabels: [agentName],
          replay: () => handleShareIntent(sourcePaneId, text),
        });
      } catch (e) {
        toast.error("share failed", String(e));
      }
    },
    []
  );

  // Smart-context: panes we've already offered for this session.
  // Keyed by paneId so a reset doesn't re-prompt; dropped when the
  // pane closes naturally (state lives only in this Set).
  const smartOfferedRef = useRef<Set<string>>(new Set());

  const updatePaneAgent = useCallback(
    (paneId: string, agent: AgentId | null) => {
      let transitionToAgent = false;
      let paneAtTransition: Pane | undefined;
      setPanes((prev) =>
        prev.map((p) => {
          if (p.id !== paneId) return p;
          // Detect null → agent transition for the smart-context offer
          if (agent && !p.agent) {
            transitionToAgent = true;
            paneAtTransition = p;
          }
          p.parser.setAgent(agent);
          if (agent === null) p.parser.reset();
          return {
            ...p,
            agent,
            title: defaultTitle(agent),
          };
        })
      );

      // After the state commits, kick off the smart-context probe.
      // (We snapshot the pane locally because the probe is async and
      // panes state will have moved on by the time it returns.)
      if (
        transitionToAgent &&
        paneAtTransition &&
        !smartOfferedRef.current.has(paneId)
      ) {
        smartOfferedRef.current.add(paneId);
        void offerSmartContext(paneAtTransition, agent);
      }
    },
    []
  );

  const offerSmartContext = useCallback(
    async (pane: Pane, agent: AgentId | null) => {
      const cwd = pane.cwd ?? (await wt.cwd()) ?? "";
      if (!cwd) return;

      const found = await smartProbe(cwd);
      const agentName = agent
        ? getAgent(agent)?.displayName ?? agent
        : "agent";

      // Build the inject-buttons list lazily. We only offer the
      // file types that actually exist; repo context only if we can
      // resolve a git root.
      const actions: Array<{
        label: string;
        variant?: "primary" | "secondary";
        run: () => void;
      }> = [];

      if (found.hasClaudeMd) {
        actions.push({
          label: "CLAUDE.md",
          variant: "primary",
          run: () => injectFile(pane, cwd, "CLAUDE.md"),
        });
      }
      if (found.hasAgentsMd) {
        actions.push({
          label: "AGENTS.md",
          variant: found.hasClaudeMd ? "secondary" : "primary",
          run: () => injectFile(pane, cwd, "AGENTS.md"),
        });
      }
      if (found.isGitRepo) {
        actions.push({
          label: "repo",
          variant: actions.length === 0 ? "primary" : "secondary",
          run: () => injectRepoFor(pane, cwd),
        });
      }
      if (actions.length === 0) return; // nothing to offer

      const summary = [
        found.hasClaudeMd ? "CLAUDE.md" : null,
        found.hasAgentsMd ? "AGENTS.md" : null,
        found.isGitRepo ? "git repo" : null,
      ]
        .filter(Boolean)
        .join(" · ");

      toast.custom({
        kind: "info",
        title: `${agentName} started · context available`,
        body: summary,
        glyph: "❮",
        accent: "var(--peacock-emerald)",
        durationMs: 12000,
        actions: actions.slice(0, 3),
      });
    },
    []
  );

  const injectFile = useCallback(
    async (pane: Pane, cwd: string, filename: "CLAUDE.md" | "AGENTS.md") => {
      const text = await loadContextFile(cwd, filename);
      if (!text) {
        toast.warn(`couldn't read ${filename}`, "file may be empty or binary");
        return;
      }
      if (!pane.ptyId) {
        toast.warn("pane has no PTY", "wait for shell to spawn");
        return;
      }
      const brief = `## ${filename}\n\n\`\`\`md\n${text.slice(0, 12_000)}\n\`\`\`\n`;
      try {
        await pty.write(pane.ptyId, brief);
        const agentName = pane.agent
          ? getAgent(pane.agent)?.displayName ?? pane.agent
          : pane.title;
        toast.success(`${filename} → ${agentName}`, "context injected");
        actionHistory.record({
          kind: "file",
          label: filename,
          preview: brief,
          targetPaneIds: [pane.id],
          targetLabels: [agentName],
          replay: () => injectFile(pane, cwd, filename),
        });
      } catch (e) {
        toast.error("inject failed", String(e));
      }
    },
    []
  );

  const injectRepoFor = useCallback(async (pane: Pane, cwd: string) => {
    try {
      const ctx = await fetchContext(cwd);
      const brief = renderBrief(ctx, cwd);
      if (!pane.ptyId) {
        toast.warn("pane has no PTY", "wait for shell to spawn");
        return;
      }
      await pty.write(pane.ptyId, brief);
      const agentName = pane.agent
        ? getAgent(pane.agent)?.displayName ?? pane.agent
        : pane.title;
      toast.success(`repo context → ${agentName}`, "");
      actionHistory.record({
        kind: "context",
        label: `repo context (${ctx.branch ?? "no branch"})`,
        preview: brief,
        targetPaneIds: [pane.id],
        targetLabels: [agentName],
        replay: () => injectRepoFor(pane, cwd),
      });
    } catch (e) {
      toast.error("repo context failed", String(e));
    }
  }, []);

  // ── Keyboard shortcuts ─────────────────────────────────────────
  useEffect(() => {
    if (stage !== "workspace") return;
    const onKey = (e: KeyboardEvent) => {
      const ctrl = e.ctrlKey || e.metaKey;
      if (!ctrl) return;
      // Shift-modified combos first
      if (e.shiftKey) {
        if (e.key === "S") {
          e.preventDefault();
          setSessionsOpen((v) => !v);
          return;
        }
        if (e.key === "C") {
          e.preventDefault();
          setComparisonOpen((v) => !v);
          return;
        }
        // Ctrl+Shift+Tab is handled by the Tab block below.
      }
      if (e.key === "k" || e.key === "K") {
        e.preventDefault();
        setPaletteOpen((v) => !v);
      } else if (e.key === "p" || e.key === "P") {
        e.preventDefault();
        setPromptsOpen((v) => !v);
      } else if (e.key === "o" || e.key === "O") {
        e.preventDefault();
        setWorkspacesOpen((v) => !v);
      } else if (e.key === "r" || e.key === "R") {
        e.preventDefault();
        setQuickCommandsOpen((v) => !v);
      } else if (e.key === "f" || e.key === "F") {
        const active = panesRef.current.find(
          (p) => p.id === activeIdRef.current
        );
        if (active && active.kind === "terminal") {
          e.preventDefault();
          setSearchOpen((v) => !v);
        }
      } else if (e.key === "g" || e.key === "G") {
        e.preventDefault();
        void handleRepoContextInject();
      } else if (e.key === "j" || e.key === "J") {
        e.preventDefault();
        setLauncherOpen((v) => !v);
      } else if (e.key === "h" || e.key === "H") {
        e.preventDefault();
        setHistoryOpen((v) => !v);
      } else if (e.key === "b" || e.key === "B") {
        e.preventDefault();
        setNotesOpen((v) => !v);
      } else if (e.key === "y" || e.key === "Y") {
        e.preventDefault();
        const last = actionHistory.latest();
        if (!last) {
          toast.info(
            "nothing to replay",
            "share, broadcast, or inject something first"
          );
        } else {
          void last.replay();
          toast.info(
            "replayed",
            `${last.label.slice(0, 60)} → ${last.targetLabels.join(", ").slice(0, 40)}`
          );
        }
      } else if (e.key === "\\") {
        e.preventDefault();
        if (e.shiftKey) {
          cycleSecondary();
        } else {
          toggleSplit();
        }
      } else if (e.key === ",") {
        e.preventDefault();
        setSettingsOpen((v) => !v);
      } else if (e.key === ";") {
        e.preventDefault();
        setCostOpen((v) => !v);
      } else if (e.key === "/") {
        e.preventDefault();
        setHelpOpen((v) => !v);
      } else if (e.key === ".") {
        e.preventDefault();
        setActivityOpen((v) => !v);
      } else if (e.key === "t" || e.key === "T") {
        e.preventDefault();
        newPane(DEFAULT_PROFILE);
      } else if (e.key === "w" || e.key === "W") {
        e.preventDefault();
        closePane(activeIdRef.current);
      } else if (e.key >= "1" && e.key <= "9") {
        const idx = parseInt(e.key, 10) - 1;
        const target = panesRef.current[idx];
        if (target) {
          e.preventDefault();
          selectPane(target.id);
        }
      } else if (e.key === "Tab") {
        e.preventDefault();
        const cur = panesRef.current.findIndex(
          (p) => p.id === activeIdRef.current
        );
        if (cur >= 0) {
          const dir = e.shiftKey ? -1 : 1;
          const next =
            (cur + dir + panesRef.current.length) % panesRef.current.length;
          selectPane(panesRef.current[next].id);
        }
      }
    };
    // F2 outside of the ctrl group: rename active pane
    const onF2 = (e: KeyboardEvent) => {
      if (e.key === "F2") {
        e.preventDefault();
        setRenamingId(activeIdRef.current);
      }
    };

    window.addEventListener("keydown", onKey);
    window.addEventListener("keydown", onF2);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("keydown", onF2);
    };
  }, [
    stage,
    newPane,
    closePane,
    selectPane,
    toggleSplit,
    cycleSecondary,
    handleRepoContextInject,
  ]);

  // ── Render ─────────────────────────────────────────────────────
  const enterWorkspace = () => setStage("workspace");
  const activePane = panes.find((p) => p.id === activeId);
  const agentDef = activePane?.agent ? getAgent(activePane.agent) : null;

  // Aggregate cost across active pane (could become global later)
  const [paneStats, setPaneStats] = useState<
    Record<string, { tokens: number; cost: number; edits: number }>
  >({});
  useEffect(() => {
    const unsubs: Array<() => void> = [];
    for (const p of panes) {
      const unsub = p.parser.subscribe((blocks, event) => {
        // Persist new usage records (lifetime + today aggregation).
        if (event.type === "added" && event.block?.kind === "usage") {
          const ub = event.block;
          if (ub.tokens || ub.costUsd) {
            usage.record(ub.tokens ?? 0, ub.costUsd ?? 0);
            // Per-agent quota tracking — attributes this usage to
            // the pane's agent in its monthly or weekly bucket.
            if (p.agent) {
              quota.record(p.agent, ub.tokens ?? 0, ub.costUsd ?? 0);
            }
          }
        }
        // Per-pane current totals.
        let t = 0;
        let c = 0;
        let e = 0;
        for (const b of blocks) {
          if (b.kind === "usage") {
            if (b.tokens) t += b.tokens;
            if (b.costUsd) c += b.costUsd;
          } else if (b.kind === "file-edit") {
            e += 1;
          }
        }
        setPaneStats((prev) => {
          const cur = prev[p.id];
          if (
            cur &&
            cur.tokens === t &&
            cur.cost === c &&
            cur.edits === e
          ) {
            return prev;
          }
          return { ...prev, [p.id]: { tokens: t, cost: c, edits: e } };
        });
      });
      unsubs.push(unsub);
    }
    return () => unsubs.forEach((u) => u());
  }, [panes]);

  // Active-pane git state (branch + dirty). Refetches when the
  // active pane or its cwd changes; also polls slowly while one
  // pane stays active so the status bar reflects external git ops.
  const [activeBranch, setActiveBranch] = useState<string | null>(null);
  const [activeDirty, setActiveDirty] = useState<boolean>(false);
  useEffect(() => {
    const ap = panes.find((p) => p.id === activeId);
    if (!ap?.cwd || ap.kind !== "terminal") {
      setActiveBranch(null);
      setActiveDirty(false);
      return;
    }
    let cancelled = false;
    const fetch = async () => {
      try {
        const ctx = await fetchContext(ap.cwd!);
        if (cancelled) return;
        setActiveBranch(ctx.branch);
        setActiveDirty(ctx.dirty);
      } catch {
        // ignore — leave previous value
      }
    };
    fetch();
    const t = setInterval(fetch, 30_000);
    return () => {
      cancelled = true;
      clearInterval(t);
    };
  }, [activeId, panes]);

  // Mark a new Saarthi session once per app launch.
  useEffect(() => {
    usage.markSession();
  }, []);

  // One-time seed of default workspaces. Currently a no-op in the
  // open-source build — kept as a hook so distros can pre-pin entries
  // (e.g., docs links, sample repos) without code churn. Idempotent.
  useEffect(() => {
    seedDefaults();
  }, []);

  // First-run onboarding tour. Fires the first time the workspace
  // mounts, after the welcome cinematic and DailyWelcome have done
  // their job. Persists the seen-flag immediately so a mid-tour reload
  // doesn't fire it twice.
  useEffect(() => {
    if (stage !== "workspace") return;
    if (settings.get("hasSeenTour")) return;
    const t = setTimeout(() => {
      settings.set("hasSeenTour", true);
      setTourOpen(true);
    }, 700);
    return () => clearTimeout(t);
  }, [stage]);

  // ── Idle watcher ───────────────────────────────────────────────
  // Configure on mount + react to settings changes.
  useEffect(() => {
    const sync = () => {
      idleWatch.setEnabled(settings.get("idleNotify"));
      idleWatch.setThreshold(settings.get("idleThresholdSec") * 1000);
    };
    sync();
    return settings.subscribe((key) => {
      if (key === "idleNotify" || key === "idleThresholdSec") sync();
    });
  }, []);

  // Toast or native ping on idle. One global subscription.
  useEffect(() => {
    const unsub = idleWatch.onIdle((e) => {
      if (!settings.get("idleNotify")) return;
      const sec = Math.round(e.quietMs / 1000);
      void routeNotification(
        `${e.agent ?? "agent"} idle`,
        `${e.paneTitle} · quiet for ${sec}s`,
        { severity: "info" }
      );
    });
    return unsub;
  }, []);

  // Native ping when a plan block arrives while the window is hidden
  // or unfocused — plans need user approval, so they're worth a real OS
  // notification rather than just a toast you might miss.
  useEffect(() => {
    const unsubs: Array<() => void> = [];
    for (const p of panes) {
      const unsub = p.parser.subscribe((_b, event) => {
        if (event.type !== "added" || event.block?.kind !== "plan") return;
        const items = event.block.items.length;
        const agentName = p.agent
          ? getAgent(p.agent)?.displayName ?? p.agent
          : p.title;
        // Only route to native — toast-on-plan is already covered by
        // the existing notifications subscription (unread badge etc).
        if (!document.hasFocus() || document.hidden) {
          void routeNotification(
            `${agentName} · plan ready`,
            `${items} step${items === 1 ? "" : "s"} awaiting approval`,
            { severity: "warn", force: "native" }
          );
        }
      });
      unsubs.push(unsub);
    }
    return () => unsubs.forEach((u) => u());
  }, [panes]);

  // Attach/detach the watcher as panes come and go.
  const watchedPaneIdsRef = useRef<Set<string>>(new Set());
  useEffect(() => {
    const next = new Set(panes.map((p) => p.id));
    // Reap watches for panes that no longer exist.
    for (const id of watchedPaneIdsRef.current) {
      if (!next.has(id)) idleWatch.detach(id);
    }
    watchedPaneIdsRef.current = next;
    // (Re)attach for every current pane. attach() de-dupes internally.
    for (const p of panes) {
      if (p.agent) {
        idleWatch.attach(
          p.id,
          p.parser,
          p.customTitle ?? p.title,
          getAgent(p.agent)?.displayName ?? p.agent
        );
      } else {
        // Plain shell — still update meta so the title is current,
        // but no agent name means we won't fire idle events for it.
        idleWatch.detach(p.id);
      }
    }
  }, [panes]);

  // Final teardown on unmount.
  useEffect(() => {
    return () => {
      idleWatch.detachAll();
    };
  }, []);

  // ── Pipelines ──────────────────────────────────────────────────
  // Runner subscribes to every pane's parser. On each parser event,
  // it evaluates pipeline rules and writes actions to target PTYs.
  // Resync on every pane-set change.
  useEffect(() => {
    pipelineRunner.attachPanes(panes);
  }, [panes]);

  // Telemetry hook: surface a tiny toast when a rule fires so the
  // user sees what's happening behind the scenes.
  useEffect(() => {
    pipelineRunner.onFire((rule, sourcePane) => {
      const sourceName =
        sourcePane.customTitle?.trim() || sourcePane.title;
      toast.info(
        `pipeline · ${rule.name}`,
        `fired from ${sourceName} → ${pipelinesLib.describeTarget(rule.target)}`
      );
      activity.log({
        kind: "user-input",
        paneId: sourcePane.id,
        paneTitle: sourceName,
        agent: sourcePane.agent ?? undefined,
        summary: `pipeline fired: ${rule.name}`,
        meta: { ruleId: rule.id, target: rule.target },
      });
    });
    return () => {
      pipelineRunner.detachAll();
    };
  }, []);

  // Track pipeline rule-list changes so the status bar updates live.
  const [pipelineEnabledCount, setPipelineEnabledCount] = useState(() =>
    pipelinesLib.countEnabled()
  );
  useEffect(() => {
    setPipelineEnabledCount(pipelinesLib.countEnabled());
    return pipelinesLib.subscribe(() =>
      setPipelineEnabledCount(pipelinesLib.countEnabled())
    );
  }, []);

  // Touch workspaces for any pane that already had a cwd on mount
  // (covers initial restore from session snapshot).
  const initialCwdTouchedRef = useRef(false);
  useEffect(() => {
    if (initialCwdTouchedRef.current) return;
    initialCwdTouchedRef.current = true;
    for (const p of initial.panes) {
      if (p.cwd) workspacesModule.touch(p.cwd);
    }
  }, [initial.panes]);

  const activeStats = activePane
    ? paneStats[activePane.id] ?? { tokens: 0, cost: 0, edits: 0 }
    : { tokens: 0, cost: 0, edits: 0 };

  // Build command palette items from current state
  const paletteCommands = useMemo<Command[]>(() => {
    const cmds: Command[] = [];

    // New pane per profile
    for (const profile of PROFILES) {
      cmds.push({
        id: `new-${profile.id}`,
        label: `new pane · ${profile.label}`,
        hint: profile.description,
        glyph: profile.glyph,
        accent: profile.color,
        keywords: ["new", "open", "spawn", profile.id, profile.shortLabel],
        group: "new pane",
        run: () => newPane(profile),
      });
    }

    // Switch to pane
    panes.forEach((p, i) => {
      const ag = p.agent ? getAgent(p.agent) : null;
      cmds.push({
        id: `goto-${p.id}`,
        label: `go to · ${p.title}`,
        hint: ag ? `${ag.displayName} session` : "shell pane",
        glyph: ag?.iconGlyph ?? "▤",
        accent: ag?.color,
        shortcut: i < 9 ? `Ctrl+${i + 1}` : undefined,
        keywords: ["switch", "focus", "go", p.title, p.agent ?? ""],
        group: "panes",
        run: () => selectPane(p.id),
      });
    });

    // Close pane (only when >1 pane)
    if (panes.length > 1) {
      panes.forEach((p) => {
        cmds.push({
          id: `close-${p.id}`,
          label: `close pane · ${p.title}`,
          hint: "destroys the shell session",
          glyph: "✕",
          accent: "var(--crimson-warn)",
          keywords: ["close", "kill", "quit", "exit"],
          group: "panes",
          run: () => closePane(p.id),
        });
      });
    }

    // App-level commands
    cmds.push({
      id: "settings",
      label: "open settings",
      hint: "theme, motion, defaults",
      glyph: "⚙",
      keywords: ["settings", "preferences", "options", "config"],
      shortcut: "Ctrl+,",
      group: "app",
      run: () => setSettingsOpen(true),
    });
    cmds.push({
      id: "cost",
      label: "open cost meter",
      hint: "tokens + spend across panes",
      glyph: "$",
      accent: "var(--peacock-emerald)",
      keywords: ["cost", "tokens", "spend", "money", "usage", "bill"],
      shortcut: "Ctrl+;",
      group: "app",
      run: () => setCostOpen(true),
    });
    cmds.push({
      id: "quota",
      label: "agent quotas",
      hint: "Claude / Codex / Cursor — used vs limit, this period",
      glyph: "▮",
      accent: "var(--saffron)",
      keywords: ["quota", "limit", "monthly", "weekly", "budget", "remaining"],
      group: "app",
      run: () => setQuotaOpen(true),
    });
    cmds.push({
      id: "skills",
      label: "skills",
      hint: "agent skills installed locally (Claude / Cursor / Codex)",
      glyph: "✦",
      accent: "var(--peacock-emerald)",
      keywords: ["skills", "agents", "installed", "abilities"],
      group: "app",
      run: () => setSkillsOpen(true),
    });
    cmds.push({
      id: "mcp",
      label: "MCP servers",
      hint: "configured MCP servers across agents",
      glyph: "⇉",
      accent: "var(--yamuna-teal)",
      keywords: ["mcp", "servers", "tools", "context"],
      group: "app",
      run: () => setMcpOpen(true),
    });
    cmds.push({
      id: "help",
      label: "keyboard shortcuts",
      hint: "all the keys",
      glyph: "?",
      accent: "var(--yashoda-gold)",
      keywords: ["help", "shortcuts", "keys", "bindings"],
      shortcut: "Ctrl+/",
      group: "app",
      run: () => setHelpOpen(true),
    });
    cmds.push({
      id: "activity",
      label: "recent activity",
      hint: "every agent event, searchable",
      glyph: "⟁",
      accent: "var(--yamuna-teal)",
      keywords: ["activity", "log", "history", "audit"],
      shortcut: "Ctrl+.",
      group: "app",
      run: () => setActivityOpen(true),
    });
    cmds.push({
      id: "rename",
      label: "rename active pane",
      hint: "inline edit on the tab",
      glyph: "✎",
      keywords: ["rename", "title", "label"],
      shortcut: "F2",
      group: "app",
      run: () => setRenamingId(activeIdRef.current),
    });
    cmds.push({
      id: "replay-welcome",
      label: "replay welcome cinematic",
      hint: "show the chariot scene again",
      glyph: "✨",
      accent: "var(--yashoda-gold)",
      keywords: ["welcome", "intro", "cinematic", "saarthi"],
      group: "app",
      run: () => {
        settings.set("hasSeenWelcome", false);
        setStage("cinematic");
      },
    });
    cmds.push({
      id: "launcher",
      label: "launcher",
      hint: "big glass tiles — every feature in one view",
      glyph: "◉",
      accent: "var(--saffron)",
      keywords: ["launcher", "tiles", "buttons", "home", "open"],
      shortcut: "Ctrl+J",
      group: "app",
      run: () => setLauncherOpen(true),
    });
    cmds.push({
      id: "show-tour",
      label: "show onboarding tour",
      hint: "walk through Saarthi's main features",
      glyph: "✦",
      accent: "var(--saffron)",
      keywords: ["tour", "onboarding", "welcome", "guide", "help"],
      group: "app",
      run: () => setTourOpen(true),
    });
    cmds.push({
      id: "pipelines",
      label: "pipelines",
      hint: `rules that chain agents · ${pipelineEnabledCount} enabled`,
      glyph: "⇶",
      accent: "var(--peacock-emerald)",
      keywords: ["pipeline", "chain", "rule", "trigger", "auto"],
      group: "app",
      run: () => setPipelinesOpen(true),
    });

    // Phase 7 — sessions
    cmds.push({
      id: "sessions",
      label: "sessions",
      hint: "save & restore pane layouts",
      glyph: "❉",
      accent: "var(--yamuna-teal)",
      keywords: ["session", "save", "restore", "layout", "load"],
      shortcut: "Ctrl+Shift+S",
      group: "app",
      run: () => setSessionsOpen(true),
    });
    // Quick-load palette items for the most recent named sessions
    for (const s of sessions.listNamed().slice(0, 6)) {
      cmds.push({
        id: `load-session-${s.id}`,
        label: `load session · ${s.name}`,
        hint: `${s.panes.length} pane${s.panes.length === 1 ? "" : "s"}`,
        glyph: "↻",
        accent: "var(--yamuna-teal)",
        keywords: ["load", "session", "restore", s.name],
        group: "sessions",
        run: () => handleLoadSession(s.id),
      });
    }

    // Phase 7 — prompts
    cmds.push({
      id: "prompts",
      label: "prompt library",
      hint: "saved snippets · Ctrl+P",
      glyph: "✎",
      accent: "var(--saffron)",
      keywords: ["prompt", "snippet", "library", "preset"],
      shortcut: "Ctrl+P",
      group: "app",
      run: () => setPromptsOpen(true),
    });

    // Phase 8 — workspaces
    cmds.push({
      id: "workspaces",
      label: "workspaces",
      hint: "open a known project folder",
      glyph: "▸",
      accent: "var(--saffron)",
      keywords: ["workspace", "folder", "project", "open", "cwd"],
      shortcut: "Ctrl+O",
      group: "app",
      run: () => setWorkspacesOpen(true),
    });

    // Phase 9 — quick commands
    cmds.push({
      id: "quick-commands",
      label: "quick commands",
      hint: "saved shell snippets · Ctrl+R",
      glyph: "$",
      accent: "var(--peacock-emerald)",
      keywords: ["quick", "run", "shell", "command", "snippet"],
      shortcut: "Ctrl+R",
      group: "app",
      run: () => setQuickCommandsOpen(true),
    });

    // Phase 16 — templates
    cmds.push({
      id: "templates",
      label: "templates",
      hint: "layout blueprints for common workflows",
      glyph: "⫼",
      accent: "var(--saffron)",
      keywords: ["template", "layout", "blueprint", "workflow", "spawn"],
      group: "app",
      run: () => setTemplatesOpen(true),
    });
    // Direct apply commands for each template
    for (const tpl of templates.list().slice(0, 8)) {
      cmds.push({
        id: `apply-template-${tpl.id}`,
        label: `apply · ${tpl.name}`,
        hint: tpl.description ||
          `${tpl.slots.length} pane${tpl.slots.length === 1 ? "" : "s"}`,
        glyph: tpl.glyph ?? "⫼",
        accent: tpl.accent ?? "var(--saffron)",
        keywords: ["apply", "template", tpl.name],
        group: "templates",
        run: () => void handleApplyTemplate(tpl.id),
      });
    }

    // Phase 15 — notes
    cmds.push({
      id: "notes",
      label: "notes",
      hint: "writing surface · auto-saves per workspace",
      glyph: "✎",
      accent: "var(--yashoda-gold)",
      keywords: ["notes", "scratch", "todo", "write", "memo", "journal"],
      shortcut: "Ctrl+B",
      group: "app",
      run: () => setNotesOpen(true),
    });

    // Phase 14 — comparison
    const eligibleForCompare = panes.filter(
      (p) => p.agent && p.kind === "terminal"
    );
    if (eligibleForCompare.length >= 1) {
      cmds.push({
        id: "comparison",
        label: "comparison view",
        hint: `${eligibleForCompare.length} agent pane${eligibleForCompare.length === 1 ? "" : "s"} side-by-side`,
        glyph: "⫼",
        accent: "var(--yamuna-teal)",
        keywords: ["compare", "side-by-side", "diff", "agents"],
        shortcut: "Ctrl+Shift+C",
        group: "app",
        run: () => setComparisonOpen(true),
      });
    }

    // Phase 13 — action history
    cmds.push({
      id: "action-history",
      label: "action history",
      hint: "browse + replay recent injects · Ctrl+H",
      glyph: "↻",
      accent: "var(--saffron)",
      keywords: ["history", "replay", "redo", "recent", "actions"],
      shortcut: "Ctrl+H",
      group: "app",
      run: () => setHistoryOpen(true),
    });
    const lastAction = actionHistory.latest();
    if (lastAction) {
      cmds.push({
        id: "replay-last",
        label: `replay · ${lastAction.label}`,
        hint: `${actionHistory.actionKindLabel(lastAction.kind)} → ${lastAction.targetLabels.join(", ")}`,
        glyph: actionHistory.ACTION_GLYPH[lastAction.kind],
        accent: actionHistory.ACTION_ACCENT[lastAction.kind],
        keywords: ["replay", "again", "repeat", "last"],
        shortcut: "Ctrl+Y",
        group: "app",
        run: () => void lastAction.replay(),
      });
    }

    // Phase 12 — backup / restore
    cmds.push({
      id: "backup",
      label: "backup & restore",
      hint: "export or import all saarthi state",
      glyph: "❒",
      accent: "var(--peacock-emerald)",
      keywords: ["backup", "export", "import", "restore", "sync"],
      group: "app",
      run: () => setBackupOpen(true),
    });

    // Phase 11 — repo context
    cmds.push({
      id: "inject-repo-context",
      label: "inject repo context",
      hint: "git status + branch + recent commits → active agent",
      glyph: "❮",
      accent: "var(--peacock-emerald)",
      keywords: ["context", "repo", "git", "status", "brief", "summarize"],
      shortcut: "Ctrl+G",
      group: "app",
      run: () => handleRepoContextInject(),
    });
    cmds.push({
      id: "hide-window",
      label: "hide Saarthi window",
      hint: "minimize to tray",
      glyph: "○",
      keywords: ["hide", "tray", "minimize"],
      group: "app",
      run: async () => {
        if ("__TAURI_INTERNALS__" in window) {
          const { getCurrentWindow } = await import(
            "@tauri-apps/api/window"
          );
          await getCurrentWindow().hide();
        }
      },
    });
    cmds.push({
      id: "quit-saarthi",
      label: "quit Saarthi",
      hint: "fully exit the app",
      glyph: "✕",
      accent: "var(--crimson-warn)",
      keywords: ["quit", "exit", "close"],
      group: "app",
      run: async () => {
        if (!("__TAURI_INTERNALS__" in window)) return;
        try {
          const { invoke } = await import("@tauri-apps/api/core");
          await invoke("quit_app");
        } catch (e) {
          console.warn("[quit] failed:", e);
        }
      },
    });
    cmds.push({
      id: "restart-saarthi",
      label: "restart Saarthi",
      hint: "relaunch with the welcome cinematic",
      glyph: "↻",
      accent: "var(--saffron)",
      keywords: ["restart", "relaunch", "reload", "reset", "cinematic"],
      group: "app",
      run: () => {
        if (
          !confirm(
            "Restart Saarthi? Every pane will close and the welcome cinematic will play again."
          )
        ) {
          return;
        }
        try {
          settings.set("hasSeenWelcome", false);
        } catch {
          // ignore — proceed to reload anyway
        }
        window.location.reload();
      },
    });

    // Phase 10 — output search
    cmds.push({
      id: "search-output",
      label: "search terminal scrollback",
      hint: "Ctrl+F in the active pane",
      glyph: "🔍",
      accent: "var(--saffron)",
      keywords: ["search", "find", "grep", "scrollback"],
      shortcut: "Ctrl+F",
      group: "app",
      run: () => setSearchOpen(true),
    });

    // Phase 9 — split view toggle
    cmds.push({
      id: "toggle-split",
      label: secondaryPaneId ? "exit split view" : "split view",
      hint: secondaryPaneId
        ? "collapse back to single pane"
        : "show two panes side-by-side",
      glyph: "⫼",
      accent: "var(--yamuna-teal)",
      keywords: ["split", "side", "two", "panes", "view"],
      shortcut: "Ctrl+\\",
      group: "app",
      run: () => toggleSplit(),
    });
    if (secondaryPaneId) {
      cmds.push({
        id: "cycle-secondary",
        label: "rotate split's secondary pane",
        hint: "cycle the right slot through other panes",
        glyph: "↻",
        accent: "var(--yamuna-teal)",
        keywords: ["split", "rotate", "cycle", "secondary"],
        shortcut: "Ctrl+Shift+\\",
        group: "app",
        run: () => cycleSecondary(),
      });
    }
    // Quick-open palette items for pinned workspaces
    for (const ws of workspacesModule.listPinned().slice(0, 8)) {
      const name = ws.name?.trim() || workspacesModule.folderName(ws.path);
      const wsProfile = ws.defaultProfileId
        ? PROFILES.find((p) => p.id === ws.defaultProfileId) ?? DEFAULT_PROFILE
        : DEFAULT_PROFILE;
      const hint = ws.defaultProfileId
        ? `${wsProfile.label} · ${ws.path}`
        : ws.path;
      cmds.push({
        id: `open-workspace-${ws.path}`,
        label: `open · ${name}`,
        hint,
        glyph: wsProfile.glyph,
        accent: wsProfile.color,
        keywords: ["workspace", "open", name, ws.path, wsProfile.id],
        group: "workspaces",
        run: () => newPane(wsProfile, ws.path),
      });
    }

    // Phase 8 — export active agent transcript
    if (activePane?.agent && activePane.parser.getBlocks().length > 0) {
      cmds.push({
        id: "export-transcript",
        label: "copy agent transcript",
        hint: "markdown of every structured block in this pane",
        glyph: "⎘",
        accent: "var(--yashoda-gold)",
        keywords: ["export", "copy", "markdown", "transcript", "share"],
        group: "app",
        run: async () => {
          const ag = activePane.agent
            ? getAgent(activePane.agent) ?? null
            : null;
          const blocks = activePane.parser.getBlocks();
          const md = blocksToMarkdown(blocks, {
            agent: ag,
            paneTitle: activePane.customTitle ?? activePane.title,
          });
          const ok = await copyToClipboard(md);
          if (ok) {
            toast.success(
              "transcript copied",
              `${blocks.length} blocks as markdown`
            );
          } else {
            toast.error("copy failed");
          }
        },
      });
    }

    // Phase 7 — broadcast
    if (broadcastIds.size > 0) {
      cmds.push({
        id: "broadcast-clear",
        label: `clear broadcast selection (${broadcastIds.size})`,
        hint: "remove all panes from the broadcast target set",
        glyph: "⊘",
        keywords: ["broadcast", "clear", "deselect"],
        group: "app",
        run: () => setBroadcastIds(new Set()),
      });
    }

    return cmds;
  }, [
    panes,
    newPane,
    selectPane,
    closePane,
    handleLoadSession,
    broadcastIds,
    activePane,
    secondaryPaneId,
    toggleSplit,
    cycleSecondary,
    handleApplyTemplate,
  ]);

  return (
    <div className="app-root">
      <TitleBar
        showTabs={false}
        onLogoClick={() => setStage("still")}
        onOpenHelp={() => setHelpOpen(true)}
        centerLabel={
          stage === "workspace" && activePane
            ? formatTitleLabel(activePane)
            : undefined
        }
      />

      <main className="app-main">
        <AnimatePresence mode="wait">
          {stage === "cinematic" && (
            <motion.div
              key="cinematic"
              className="stage-host"
              initial={{ opacity: 1 }}
              exit={{ opacity: 0, transition: { duration: 0.4 } }}
            >
              <WelcomeScene
                mode="cinematic"
                onComplete={() => setStage("still")}
              />
            </motion.div>
          )}

          {stage === "still" && (
            <motion.div
              key="still"
              className="stage-host"
              initial={{ opacity: 0 }}
              animate={{
                opacity: 1,
                transition: { duration: 0.6, delay: 0.1 },
              }}
              exit={{ opacity: 0, transition: { duration: 0.3 } }}
            >
              <DailyWelcome
                onBegin={enterWorkspace}
                onOpenPalette={() => {
                  enterWorkspace();
                  setPaletteOpen(true);
                }}
                onNewAgent={() => {
                  // Spawn a Claude pane (closest match to "new agent").
                  const claudeProfile =
                    PROFILES.find((p) => p.id === "claude") ?? DEFAULT_PROFILE;
                  enterWorkspace();
                  void newPane(claudeProfile);
                }}
                onOpenHelp={() => {
                  enterWorkspace();
                  setHelpOpen(true);
                }}
              />
            </motion.div>
          )}

          {stage === "workspace" && (
            <motion.div
              key="workspace"
              className="stage-host workspace"
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0, transition: { duration: 0.4 } }}
            >
              <TabRail
                panes={panes}
                activeId={activeId}
                secondaryId={secondaryPaneId}
                renamingId={renamingId}
                broadcastIds={broadcastIds}
                onSelect={selectPane}
                onClose={closePane}
                onNew={newPane}
                onStartRename={(id) => setRenamingId(id)}
                onCancelRename={() => setRenamingId(null)}
                onRename={(id, title) => {
                  setPanes((prev) =>
                    prev.map((p) =>
                      p.id === id ? { ...p, customTitle: title } : p
                    )
                  );
                  setRenamingId(null);
                }}
                onToggleBroadcast={toggleBroadcast}
                onOpenLauncher={() => setLauncherOpen(true)}
              />
              <div
                className={`workspace-body ${
                  secondaryPaneId ? "split" : ""
                }`}
              >
                {panes.map((p) => {
                  const isPrimary = p.id === activeId;
                  const isSecondary = p.id === secondaryPaneId;
                  const visible = isPrimary || isSecondary;
                  const slotClass = isPrimary
                    ? "pane-slot-primary"
                    : isSecondary
                    ? "pane-slot-secondary"
                    : "pane-slot-hidden";
                  // In split mode, primary/secondary flex sizes are driven
                  // by splitRatio. order positions handle between them.
                  const flexValue = secondaryPaneId
                    ? isPrimary
                      ? splitRatio
                      : isSecondary
                      ? 1 - splitRatio
                      : 1
                    : 1;
                  const orderValue = secondaryPaneId
                    ? isPrimary
                      ? 1
                      : isSecondary
                      ? 3
                      : 99
                    : 0;
                  return (
                    <div
                      key={p.id}
                      className={`pane-slot ${slotClass}`}
                      style={{
                        display: visible ? "flex" : "none",
                        flex: flexValue,
                        order: orderValue,
                      }}
                    >
                      {p.kind === "browser" ? (
                        <div className="pane-term">
                          <BrowserPane initialUrl={p.url} />
                        </div>
                      ) : (
                        <>
                          <div className="pane-term">
                            {searchOpen && isPrimary && (
                              <SearchBar
                                controller={activeSearchController}
                                paneTitle={p.customTitle ?? p.title}
                                onClose={() => setSearchOpen(false)}
                              />
                            )}
                            <Terminal
                              parser={p.parser}
                              activeAgent={p.agent}
                              isActive={isPrimary || isSecondary}
                              onAgentChange={(id) =>
                                updatePaneAgent(p.id, id)
                              }
                              shell={p.shell}
                              autoType={p.autoType}
                              cwd={p.cwd}
                              onPtyReady={(id) => setPanePtyId(p.id, id)}
                              onShareIntent={(text) =>
                                handleShareIntent(p.id, text)
                              }
                              onBroadcastIntent={(text) =>
                                handleBroadcastIntent(p.id, text)
                              }
                              onRegisterSelectionGetter={registerSelectionGetter(
                                p.id
                              )}
                              onRegisterSearch={registerSearch(p.id)}
                            />
                          </div>
                          {/* AgentPanel removed — terminal takes the
                              full pane width. Parser still runs to
                              feed cost / quota / idle / edit-count. */}
                        </>
                      )}
                    </div>
                  );
                })}
                {secondaryPaneId && (
                  <div
                    className="split-handle"
                    style={{ order: 2 }}
                    onMouseDown={(e) => {
                      e.preventDefault();
                      const container = e.currentTarget.parentElement;
                      if (!container) return;
                      const rect = container.getBoundingClientRect();
                      const onMove = (ev: MouseEvent) => {
                        const x = ev.clientX - rect.left;
                        const r = Math.max(
                          0.15,
                          Math.min(0.85, x / rect.width)
                        );
                        setSplitRatio(r);
                      };
                      const onUp = () => {
                        window.removeEventListener("mousemove", onMove);
                        window.removeEventListener("mouseup", onUp);
                        document.body.style.cursor = "";
                        document.body.style.userSelect = "";
                      };
                      window.addEventListener("mousemove", onMove);
                      window.addEventListener("mouseup", onUp);
                      document.body.style.cursor = "col-resize";
                      document.body.style.userSelect = "none";
                    }}
                    onDoubleClick={() => setSplitRatio(0.5)}
                    title="drag to resize · double-click to reset"
                  />
                )}
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </main>

      <AnimatePresence>
        {paletteOpen && (
          <CommandPalette
            commands={paletteCommands}
            onClose={() => setPaletteOpen(false)}
          />
        )}
        {settingsOpen && (
          <SettingsOverlay
            onClose={() => setSettingsOpen(false)}
            onReplayWelcome={() => {
              settings.set("hasSeenWelcome", false);
              setStage("cinematic");
            }}
          />
        )}
        {costOpen && (
          <CostOverlay
            panes={panes}
            paneStats={paneStats}
            onClose={() => setCostOpen(false)}
          />
        )}
        {helpOpen && <HelpOverlay onClose={() => setHelpOpen(false)} />}
        {activityOpen && (
          <ActivityOverlay onClose={() => setActivityOpen(false)} />
        )}
        {sessionsOpen && (
          <SessionsOverlay
            onClose={() => setSessionsOpen(false)}
            onSaveCurrent={handleSaveSession}
            onLoad={handleLoadSession}
          />
        )}
        {promptsOpen && (
          <PromptLibrary
            onClose={() => setPromptsOpen(false)}
            onInject={(body, id) => {
              const meta = promptsModule.get(id);
              handlePromptInject(body, meta?.title);
            }}
            canInject={Boolean(promptInjectTargetLabel)}
            injectTargetLabel={promptInjectTargetLabel}
          />
        )}
        {workspacesOpen && (
          <WorkspacesOverlay
            onClose={() => setWorkspacesOpen(false)}
            onOpen={(cwd, profileId) => {
              // Resolve the workspace's preferred profile (or fall back
              // to the default shell). When a profile carries autoType
              // — like "claude\r" — spawning it here lands the user
              // directly in the agent, no manual `claude` needed.
              const profile = profileId
                ? PROFILES.find((p) => p.id === profileId) ?? DEFAULT_PROFILE
                : DEFAULT_PROFILE;
              newPane(profile, cwd);
            }}
          />
        )}
        {quickCommandsOpen && (
          <QuickCommands
            onClose={() => setQuickCommandsOpen(false)}
            onRun={(body, opts) =>
              handleQuickRun(body, { manualSubmit: opts.manualSubmit })
            }
            canRun={Boolean(quickRunTargetLabel)}
            runTargetLabel={quickRunTargetLabel}
          />
        )}
        {previewFilePath && (
          <FilePreviewOverlay
            path={previewFilePath}
            onClose={() => setPreviewFilePath(null)}
          />
        )}
        {backupOpen && (
          <BackupOverlay onClose={() => setBackupOpen(false)} />
        )}
        {historyOpen && (
          <ActionHistoryOverlay onClose={() => setHistoryOpen(false)} />
        )}
        {comparisonOpen && (
          <ComparisonOverlay
            panes={panes}
            initialSelection={(() => {
              const ids: string[] = [];
              if (broadcastIds.size > 0) {
                for (const id of broadcastIds) ids.push(id);
                if (activeId && !ids.includes(activeId)) ids.push(activeId);
              }
              return ids;
            })()}
            onClose={() => setComparisonOpen(false)}
          />
        )}
        {notesOpen && (
          <NotesOverlay
            onClose={() => setNotesOpen(false)}
            activeWorkspacePath={activePane?.cwd ?? null}
          />
        )}
        {templatesOpen && (
          <TemplatesOverlay
            onClose={() => setTemplatesOpen(false)}
            activeWorkspace={activePane?.cwd ?? null}
            onApply={handleApplyTemplate}
          />
        )}
        {tourOpen && <TourOverlay onClose={() => setTourOpen(false)} />}
        {pipelinesOpen && (
          <PipelinesOverlay onClose={() => setPipelinesOpen(false)} />
        )}
        {quotaOpen && <QuotaOverlay onClose={() => setQuotaOpen(false)} />}
        {skillsOpen && (
          <SkillsOverlay onClose={() => setSkillsOpen(false)} />
        )}
        {mcpOpen && <McpOverlay onClose={() => setMcpOpen(false)} />}
        {launcherOpen && (
          <LauncherOverlay
            onClose={() => setLauncherOpen(false)}
            onSpawn={(profileId, cwd) => {
              const profile =
                PROFILES.find((p) => p.id === profileId) ?? DEFAULT_PROFILE;
              newPane(profile, cwd);
            }}
            onOpenOverlay={(id: OverlayId) => {
              switch (id) {
                case "prompts":
                  setPromptsOpen(true);
                  break;
                case "notes":
                  setNotesOpen(true);
                  break;
                case "quick":
                  setQuickCommandsOpen(true);
                  break;
                case "sessions":
                  setSessionsOpen(true);
                  break;
                case "templates":
                  setTemplatesOpen(true);
                  break;
                case "history":
                  setHistoryOpen(true);
                  break;
                case "cost":
                  setCostOpen(true);
                  break;
                case "quota":
                  setQuotaOpen(true);
                  break;
                case "skills":
                  setSkillsOpen(true);
                  break;
                case "mcp":
                  setMcpOpen(true);
                  break;
                case "activity":
                  setActivityOpen(true);
                  break;
                case "comparison":
                  setComparisonOpen(true);
                  break;
                case "help":
                  setHelpOpen(true);
                  break;
                case "settings":
                  setSettingsOpen(true);
                  break;
                case "backup":
                  setBackupOpen(true);
                  break;
                case "tour":
                  setTourOpen(true);
                  break;
                case "pipelines":
                  setPipelinesOpen(true);
                  break;
                case "workspaces":
                  setWorkspacesOpen(true);
                  break;
              }
            }}
          />
        )}
        {pendingWorktreeClose && (
          <WorktreeCloseDialog
            key={pendingWorktreeClose.paneId}
            worktreePath={pendingWorktreeClose.worktreePath}
            worktreeBranch={pendingWorktreeClose.worktreeBranch}
            paneTitle={pendingWorktreeClose.paneTitle}
            onKeep={() => {
              const id = pendingWorktreeClose.paneId;
              setPendingWorktreeClose(null);
              finalizeClose(id, false);
            }}
            onDiscard={() => {
              const id = pendingWorktreeClose.paneId;
              setPendingWorktreeClose(null);
              finalizeClose(id, true);
            }}
            onCancel={() => setPendingWorktreeClose(null)}
          />
        )}
      </AnimatePresence>

      <ToastHost />
      <VoiceCapture
        onTranscript={(text) =>
          handleShareIntent(activeIdRef.current, text)
        }
      />

      <footer className="status-bar">
        <span
          className="status-dot"
          style={{
            background: agentDef?.color ?? "var(--peacock-emerald)",
            boxShadow: `0 0 6px ${
              agentDef?.color ?? "var(--peacock-emerald)"
            }`,
          }}
        />
        <span>{agentDef ? agentDef.displayName : "Ready"}</span>
        {activeBranch && (
          <>
            <span className="status-sep">·</span>
            <span className="status-branch" title="current git branch">
              ⎇ {activeBranch}
              {activeDirty && <span className="status-dirty">*</span>}
            </span>
          </>
        )}
        {activeStats.edits > 0 && (
          <>
            <span className="status-sep">·</span>
            <span className="status-edits" title="files edited this session">
              {activeStats.edits} edit{activeStats.edits === 1 ? "" : "s"}
            </span>
          </>
        )}
        {pipelineEnabledCount > 0 && (
          <>
            <span className="status-sep">·</span>
            <span
              className="status-pipelines"
              title={`${pipelineEnabledCount} pipeline rule${pipelineEnabledCount === 1 ? "" : "s"} active`}
              onClick={() => setPipelinesOpen(true)}
              style={{ cursor: "pointer" }}
            >
              ⇶ {pipelineEnabledCount}
            </span>
          </>
        )}
        {activePane?.agent && (
          <>
            <span className="status-sep">·</span>
            <span className="status-cost">
              {formatTokens(activeStats.tokens)} tok · $
              {activeStats.cost.toFixed(3)}
            </span>
          </>
        )}
        <span className="status-sep">·</span>
        <span>{stage === "workspace" ? `${panes.length} pane${panes.length === 1 ? "" : "s"}` : "Saarthi v0.1.0"}</span>
        <span className="status-spacer" />
        <span className="status-muted">{settings.get("userName") ? `built for ${settings.get("userName")}` : "steer every agent"}</span>
      </footer>

      <style>{`
        .app-root {
          display: flex;
          flex-direction: column;
          width: 100vw;
          height: 100vh;
          overflow: hidden;
        }
        .app-main { flex: 1; position: relative; overflow: hidden; }
        .stage-host { position: absolute; inset: 0; }
        .workspace { display: flex; }
        .workspace-body {
          flex: 1;
          min-width: 0;
          height: 100%;
          position: relative;
        }
        .pane-slot {
          position: absolute;
          inset: 0;
          display: flex;
          overflow: hidden;
        }
        .pane-term {
          flex: 1;
          min-width: 0;
          height: 100%;
          overflow: hidden;
          position: relative;
        }

        /* Split view: switch from absolute stacking to flex side-by-side */
        .workspace-body.split { display: flex; }
        .workspace-body.split .pane-slot {
          position: relative;
          inset: auto;
          min-width: 0;
        }
        .workspace-body.split .pane-slot-secondary::before {
          content: "";
          position: absolute;
          top: 0;
          left: 0;
          right: 0;
          height: 2px;
          background: var(--yamuna-teal);
          opacity: 0.5;
          z-index: 2;
        }
        .split-handle {
          width: 4px;
          flex-shrink: 0;
          background: var(--border-default);
          cursor: col-resize;
          transition: background var(--duration-fast) var(--ease-out-quart);
          position: relative;
        }
        .split-handle::before {
          content: "";
          position: absolute;
          inset: 0 -3px;
        }
        .split-handle:hover {
          background: var(--saffron);
          box-shadow: 0 0 8px color-mix(in srgb, var(--saffron) 60%, transparent);
        }

        .status-bar {
          display: flex;
          align-items: center;
          gap: var(--space-2);
          height: var(--statusbar-h);
          padding: 0 var(--space-4);
          background: var(--bg-deep);
          border-top: 1px solid var(--border-subtle);
          color: var(--fg-tertiary);
          font-size: var(--fs-xs);
          letter-spacing: var(--tracking-wide);
        }
        .status-dot { width: 6px; height: 6px; border-radius: 50%; }
        .status-sep { opacity: 0.4; }
        .status-cost { font-family: var(--font-mono); color: var(--fg-secondary); }
        .status-branch {
          font-family: var(--font-mono);
          color: var(--yamuna-teal);
          display: inline-flex;
          align-items: center;
          gap: 2px;
        }
        .status-dirty {
          color: var(--yashoda-gold);
          font-weight: 700;
          margin-left: 2px;
        }
        .status-edits {
          font-family: var(--font-mono);
          color: var(--peacock-emerald);
        }
        .status-pipelines {
          font-family: var(--font-mono);
          color: var(--peacock-emerald);
          font-weight: 600;
        }
        .status-pipelines:hover {
          color: var(--saffron);
        }
        .status-spacer { flex: 1; }
        .status-muted { opacity: 0.5; font-style: italic; }
      `}</style>
    </div>
  );
}

function formatTitleLabel(p: Pane): string {
  return p.title;
}

function formatTokens(n: number): string {
  if (!n) return "0";
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(2)}M`;
  if (n >= 1000) return `${(n / 1000).toFixed(1)}k`;
  return String(n);
}
