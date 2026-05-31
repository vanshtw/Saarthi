/**
 * Idle-pane watcher.
 *
 * Subscribes to each pane's BlockParser and fires a single event when
 * the pane transitions from "actively producing output" to "idle"
 * (no block events for `thresholdMs`). Used by App to surface a
 * one-shot toast like "Claude idle · ready for input".
 *
 * Single-shot per active→idle transition: a fresh block resets the
 * pane to "active", and the next quiet period will fire another event.
 *
 * The watcher is OPT-IN — call `setEnabled(true)` before anything
 * fires. This keeps it from being noisy on first launch.
 */

import { type BlockParser } from "./blockParser";

export interface IdleEvent {
  paneId: string;
  paneTitle: string;
  agent: string | null;
  quietMs: number;
}

type Status = "fresh" | "active" | "idle";

interface Watch {
  lastEventAt: number;
  status: Status;
  paneTitle: string;
  agentName: string | null;
  unsub: () => void;
}

const watches = new Map<string, Watch>();
const listeners = new Set<(e: IdleEvent) => void>();

let thresholdMs = 5000;
let enabled = false;
let ticker: ReturnType<typeof setInterval> | null = null;

function startTicker() {
  if (ticker) return;
  ticker = setInterval(tick, 1000);
}

function stopTicker() {
  if (!ticker) return;
  clearInterval(ticker);
  ticker = null;
}

function tick() {
  if (!enabled) return;
  const now = Date.now();
  for (const [paneId, w] of watches) {
    if (w.status !== "active") continue;
    const quiet = now - w.lastEventAt;
    if (quiet < thresholdMs) continue;
    w.status = "idle";
    for (const fn of listeners) {
      try {
        fn({
          paneId,
          paneTitle: w.paneTitle,
          agent: w.agentName,
          quietMs: quiet,
        });
      } catch {
        // a listener throwing shouldn't break the watcher loop
      }
    }
  }
}

// ──────────────────────────────────────────────────────────────────
// Public API
// ──────────────────────────────────────────────────────────────────

export function setEnabled(b: boolean): void {
  enabled = b;
  if (enabled) {
    startTicker();
  } else {
    stopTicker();
  }
}

export function isEnabled(): boolean {
  return enabled;
}

export function setThreshold(ms: number): void {
  thresholdMs = Math.max(1000, ms);
}

export function getThreshold(): number {
  return thresholdMs;
}

export function attach(
  paneId: string,
  parser: BlockParser,
  paneTitle: string,
  agentName: string | null
): void {
  detach(paneId);
  const unsub = parser.subscribe((_blocks, event) => {
    const w = watches.get(paneId);
    if (!w) return;
    if (event.type === "added") {
      w.lastEventAt = Date.now();
      // Don't trip on user-input or status alone — focus on real
      // agent activity (tool calls, plans, edits, usage records).
      const k = event.block?.kind;
      if (
        k === "tool-call" ||
        k === "plan" ||
        k === "file-edit" ||
        k === "usage" ||
        k === "message"
      ) {
        w.status = "active";
      }
    }
  });
  watches.set(paneId, {
    lastEventAt: Date.now(),
    status: "fresh",
    paneTitle,
    agentName,
    unsub,
  });
}

export function updateMeta(
  paneId: string,
  paneTitle: string,
  agentName: string | null
): void {
  const w = watches.get(paneId);
  if (!w) return;
  w.paneTitle = paneTitle;
  w.agentName = agentName;
}

export function detach(paneId: string): void {
  const w = watches.get(paneId);
  if (!w) return;
  w.unsub();
  watches.delete(paneId);
}

export function detachAll(): void {
  for (const [, w] of watches) w.unsub();
  watches.clear();
}

export function onIdle(fn: (e: IdleEvent) => void): () => void {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
}
