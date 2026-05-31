/**
 * Per-agent quota tracking — used / limit / remaining, with the
 * period (monthly for Claude & Cursor, weekly for Codex) baked into
 * each agent's config.
 *
 * Data flow:
 *   - parser emits a `usage` block with cost/tokens
 *   - App attributes it to the pane's agent via `record()`
 *   - QuotaOverlay reads aggregated period totals via `getUsage()`
 *
 * Limits are user-editable per agent. Defaults match the values you
 * see on each vendor's dashboard at a reasonable plan tier.
 */

import { type AgentId } from "./agents";

const KEY = "saarthi.quota.v1";

export type Period = "monthly" | "weekly";

export interface AgentQuotaSpec {
  agent: AgentId;
  displayName: string;
  iconGlyph: string;
  accent: string;
  period: Period;
  /** USD ceiling for one period. `0` = not configured — the overlay
   *  shows a "set your plan cap" affordance instead of a number, and
   *  utilization stays hidden until the user enters their own value. */
  defaultLimit: number;
  /** Order in the overlay (lower = higher in list). */
  rank: number;
}

/**
 * The set of agents we track quota for. Other agents (Gemini, Amp,
 * Aider, etc.) can be added here without code changes elsewhere.
 *
 * `defaultLimit` ships as 0 — Saarthi can't know which plan tier any
 * given user is on, and baking specific dollar amounts into the
 * defaults would mislead anyone on a different tier. The user sets
 * their own cap once via the inline editor in the QuotaOverlay; the
 * value persists to localStorage from then on.
 */
export const TRACKED_AGENTS: AgentQuotaSpec[] = [
  {
    agent: "claude-code",
    displayName: "Claude",
    iconGlyph: "✻",
    accent: "#d97757",
    period: "monthly",
    defaultLimit: 0,
    rank: 0,
  },
  {
    agent: "codex",
    displayName: "Codex",
    iconGlyph: "◇",
    accent: "#10a37f",
    period: "weekly",
    defaultLimit: 0,
    rank: 1,
  },
  {
    agent: "cursor",
    displayName: "Cursor",
    iconGlyph: "◆",
    accent: "#8c7bdb",
    period: "monthly",
    defaultLimit: 0,
    rank: 2,
  },
];

export function specFor(agent: AgentId): AgentQuotaSpec | null {
  return TRACKED_AGENTS.find((s) => s.agent === agent) ?? null;
}

// ──────────────────────────────────────────────────────────────────
// Storage
// ──────────────────────────────────────────────────────────────────

interface PeriodRecord {
  cost: number;
  tokens: number;
}

interface QuotaStore {
  /** key: "<agent>:<periodKey>" → totals for that period. */
  perPeriod: Record<string, PeriodRecord>;
  /** key: agent → user-overridden limit. */
  limits: Partial<Record<AgentId, number>>;
  /** key: agent → ms timestamp of the most recent recorded event. */
  lastSyncedAt: Partial<Record<AgentId, number>>;
}

function load(): QuotaStore {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      return {
        perPeriod: parsed.perPeriod ?? {},
        limits: parsed.limits ?? {},
        lastSyncedAt: parsed.lastSyncedAt ?? {},
      };
    }
  } catch {
    // fall through
  }
  return { perPeriod: {}, limits: {}, lastSyncedAt: {} };
}

const listeners = new Set<() => void>();

function persist(s: QuotaStore): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(s));
  } catch {
    // quota
  }
  for (const fn of listeners) fn();
}

export function subscribe(fn: () => void): () => void {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
}

// ──────────────────────────────────────────────────────────────────
// Period keys
// ──────────────────────────────────────────────────────────────────

export function monthKey(d: Date = new Date()): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
}

/** ISO 8601 week key, e.g. "2026-W21". */
export function isoWeekKey(d: Date = new Date()): string {
  const date = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()));
  const dayNum = date.getUTCDay() || 7;
  date.setUTCDate(date.getUTCDate() + 4 - dayNum);
  const yearStart = new Date(Date.UTC(date.getUTCFullYear(), 0, 1));
  const weekNum = Math.ceil(
    ((date.getTime() - yearStart.getTime()) / 86_400_000 + 1) / 7
  );
  return `${date.getUTCFullYear()}-W${String(weekNum).padStart(2, "0")}`;
}

function periodKey(period: Period, d: Date = new Date()): string {
  return period === "weekly" ? isoWeekKey(d) : monthKey(d);
}

function storeKey(agent: AgentId, period: Period): string {
  return `${agent}:${periodKey(period)}`;
}

// ──────────────────────────────────────────────────────────────────
// Public API
// ──────────────────────────────────────────────────────────────────

export function record(agent: AgentId, tokens: number, cost: number): void {
  const spec = specFor(agent);
  if (!spec) return;
  if (!tokens && !cost) return;

  const s = load();
  const key = storeKey(agent, spec.period);
  const cur = s.perPeriod[key] ?? { cost: 0, tokens: 0 };
  s.perPeriod[key] = {
    cost: cur.cost + cost,
    tokens: cur.tokens + tokens,
  };
  s.lastSyncedAt[agent] = Date.now();
  persist(s);
}

/**
 * Replaces the current period's `used` value for an agent. Unlike
 * `record()` (which accumulates), this overwrites. Used for one-shot
 * manual seeding from values the user reads off their vendor dashboard.
 */
export function setUsed(agent: AgentId, cost: number): void {
  const spec = specFor(agent);
  if (!spec) return;
  const s = load();
  const key = storeKey(agent, spec.period);
  const cur = s.perPeriod[key] ?? { cost: 0, tokens: 0 };
  s.perPeriod[key] = {
    cost: Math.max(0, cost),
    tokens: cur.tokens,
  };
  s.lastSyncedAt[agent] = Date.now();
  persist(s);
}

export interface AgentUsage {
  cost: number;
  tokens: number;
  lastSyncedAt: number | null;
  limit: number;
  period: Period;
  /** ISO date when the period resets next. */
  resetsAt: Date;
}

export function getUsage(agent: AgentId): AgentUsage | null {
  const spec = specFor(agent);
  if (!spec) return null;
  const s = load();
  const key = storeKey(agent, spec.period);
  const rec = s.perPeriod[key] ?? { cost: 0, tokens: 0 };
  return {
    cost: rec.cost,
    tokens: rec.tokens,
    lastSyncedAt: s.lastSyncedAt[agent] ?? null,
    limit: s.limits[agent] ?? spec.defaultLimit,
    period: spec.period,
    resetsAt: nextReset(spec.period),
  };
}

export function getLimit(agent: AgentId): number {
  const s = load();
  const spec = specFor(agent);
  return s.limits[agent] ?? spec?.defaultLimit ?? 0;
}

export function setLimit(agent: AgentId, limit: number): void {
  const s = load();
  if (limit <= 0) {
    delete s.limits[agent];
  } else {
    s.limits[agent] = limit;
  }
  persist(s);
}

/** Manually log a usage amount (e.g., from the vendor's website). */
export function logManual(agent: AgentId, costUsd: number): void {
  if (costUsd <= 0) return;
  record(agent, 0, costUsd);
}

/** Reset the current period for an agent — useful after vendor sync. */
export function resetCurrentPeriod(agent: AgentId): void {
  const spec = specFor(agent);
  if (!spec) return;
  const s = load();
  const key = storeKey(agent, spec.period);
  delete s.perPeriod[key];
  persist(s);
}

function nextReset(period: Period): Date {
  const now = new Date();
  if (period === "monthly") {
    return new Date(now.getFullYear(), now.getMonth() + 1, 1);
  }
  // Weekly → next Monday at 00:00 local
  const dayNum = now.getDay() || 7; // Sun = 7
  const daysUntilMonday = (8 - dayNum) % 7 || 7;
  const next = new Date(now);
  next.setDate(now.getDate() + daysUntilMonday);
  next.setHours(0, 0, 0, 0);
  return next;
}

// ──────────────────────────────────────────────────────────────────
// Display helpers
// ──────────────────────────────────────────────────────────────────

export function formatRelative(ts: number | null): string {
  if (!ts) return "never";
  const delta = Date.now() - ts;
  const sec = Math.round(delta / 1000);
  if (sec < 10) return "just now";
  if (sec < 60) return `${sec}s ago`;
  const min = Math.round(sec / 60);
  if (min < 60) return `${min}m ago`;
  const hr = Math.round(min / 60);
  if (hr < 24) return `${hr}h ago`;
  const day = Math.round(hr / 24);
  return `${day}d ago`;
}

export function formatResetDate(d: Date, period: Period): string {
  const month = d.toLocaleString(undefined, { month: "short" });
  const day = d.getDate();
  if (period === "weekly") {
    return `Weekly · resets ${month} ${day}`;
  }
  return `Monthly · resets ${month} ${day}`;
}
