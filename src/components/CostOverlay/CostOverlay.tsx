import { useEffect, useMemo, useState } from "react";
import { motion } from "framer-motion";
import { type Pane } from "@/lib/panes";
import { type AgentDef, getAgent } from "@/lib/agents";
import * as usage from "@/lib/usage";
import * as activity from "@/lib/activity";
import styles from "./styles.module.css";

interface Props {
  panes: Pane[];
  paneStats: Record<string, { tokens: number; cost: number }>;
  onClose: () => void;
}

export default function CostOverlay({ panes, paneStats, onClose }: Props) {
  // Re-read persistent usage on each open + on visibility change
  const [tick, setTick] = useState(0);
  const today = useMemo(() => usage.getToday(), [tick]);
  const lifetime = useMemo(() => usage.getLifetime(), [tick]);
  const recent = useMemo(() => usage.getRecentDays(7), [tick]);
  const activityLog = useMemo(() => activity.all(), [tick]);

  // ── Per-agent aggregation (session-scope) ─────────────────────
  const perAgent = useMemo(() => {
    const map = new Map<
      string,
      { agent: AgentDef | null; agentLabel: string; tokens: number; cost: number; panes: number }
    >();
    for (const p of panes) {
      const stats = paneStats[p.id] ?? { tokens: 0, cost: 0 };
      const key = p.agent ?? "__shell__";
      const agent = p.agent ? getAgent(p.agent) ?? null : null;
      const cur = map.get(key) ?? {
        agent,
        agentLabel: agent?.displayName ?? "shell pane",
        tokens: 0,
        cost: 0,
        panes: 0,
      };
      cur.tokens += stats.tokens;
      cur.cost += stats.cost;
      cur.panes += 1;
      map.set(key, cur);
    }
    return Array.from(map.values())
      .filter((r) => r.tokens > 0 || r.cost > 0 || r.panes > 0)
      .sort((a, b) => b.cost - a.cost);
  }, [panes, paneStats]);

  // ── Top tools (from rolling activity log) ─────────────────────
  const topTools = useMemo(() => {
    const counts = new Map<string, { count: number; lastAgent: string | null }>();
    for (const entry of activityLog) {
      if (entry.kind !== "tool-call") continue;
      const tool = (entry.meta?.tool as string) ?? "tool";
      const cur = counts.get(tool) ?? { count: 0, lastAgent: null };
      cur.count += 1;
      cur.lastAgent = entry.agent ?? cur.lastAgent;
      counts.set(tool, cur);
    }
    return Array.from(counts.entries())
      .map(([tool, info]) => ({ tool, ...info }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 10);
  }, [activityLog]);

  useEffect(() => {
    // Refresh periodically while open
    const t = setInterval(() => setTick((v) => v + 1), 1500);
    return () => clearInterval(t);
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [onClose]);

  // Session-scope aggregate
  let totalTokens = 0;
  let totalCost = 0;
  for (const p of panes) {
    const s = paneStats[p.id] ?? { tokens: 0, cost: 0 };
    totalTokens += s.tokens;
    totalCost += s.cost;
  }

  const maxRecentCost = Math.max(0.001, ...recent.map((r) => r.usage.cost));

  // Sort panes by cost desc
  const sorted = [...panes].sort((a, b) => {
    const ca = paneStats[a.id]?.cost ?? 0;
    const cb = paneStats[b.id]?.cost ?? 0;
    return cb - ca;
  });

  return (
    <motion.div
      className={styles.backdrop}
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.18 }}
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <motion.div
        className={styles.modal}
        initial={{ opacity: 0, y: -8, scale: 0.98 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        exit={{ opacity: 0, y: -8, scale: 0.98 }}
        transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
      >
        <header className={styles.head}>
          <div>
            <div className={styles.title}>Cost meter</div>
            <div className={styles.subtitle}>
              token + dollar usage across the fleet · this session
            </div>
          </div>
          <button className={styles.closeBtn} onClick={onClose} type="button">
            ✕
          </button>
        </header>

        <div className={styles.totals}>
          <div className={styles.totalCell}>
            <div className={styles.totalLabel}>session · tokens</div>
            <div className={styles.totalValue}>
              {formatTokens(totalTokens)}
            </div>
          </div>
          <div className={styles.totalCell}>
            <div className={styles.totalLabel}>today · cost</div>
            <div className={styles.totalValue}>${today.cost.toFixed(3)}</div>
          </div>
          <div className={styles.totalCell}>
            <div className={styles.totalLabel}>lifetime</div>
            <div className={styles.totalValue}>
              ${lifetime.cost.toFixed(2)}
            </div>
          </div>
        </div>

        {/* 7-day sparkline */}
        <div className={styles.spark}>
          <div className={styles.sparkLabel}>last 7 days · $/day</div>
          <div className={styles.sparkBars}>
            {recent.map((r) => {
              const h = Math.max(
                2,
                Math.round((r.usage.cost / maxRecentCost) * 28)
              );
              const isToday = r === recent[recent.length - 1];
              return (
                <div key={r.date} className={styles.sparkCol}>
                  <div
                    className={`${styles.sparkBar} ${
                      isToday ? styles.sparkBarToday : ""
                    }`}
                    style={{ height: `${h}px` }}
                    title={`${r.date}: $${r.usage.cost.toFixed(3)} (${formatTokens(
                      r.usage.tokens
                    )} tok)`}
                  />
                  <div className={styles.sparkDay}>
                    {r.date.slice(-5)}
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {perAgent.length > 0 && (
          <section className={styles.section}>
            <div className={styles.sectionLabel}>by agent · session</div>
            <div className={styles.agentBars}>
              {perAgent.map((row) => {
                const accent = row.agent?.color ?? "var(--saffron)";
                const maxCost = Math.max(
                  0.001,
                  ...perAgent.map((r) => r.cost)
                );
                const pct = Math.max(
                  2,
                  Math.round((row.cost / maxCost) * 100)
                );
                return (
                  <div
                    key={row.agentLabel}
                    className={styles.agentRow}
                    style={{ ["--row-accent" as string]: accent }}
                  >
                    <span className={styles.agentGlyph}>
                      {row.agent?.iconGlyph ?? "▤"}
                    </span>
                    <span className={styles.agentLabel}>
                      {row.agentLabel}
                      <span className={styles.agentCount}>
                        · {row.panes} pane{row.panes === 1 ? "" : "s"}
                      </span>
                    </span>
                    <span className={styles.agentTokens}>
                      {formatTokens(row.tokens)}
                    </span>
                    <span className={styles.agentCost}>
                      ${row.cost.toFixed(3)}
                    </span>
                    <div className={styles.agentBarTrack}>
                      <div
                        className={styles.agentBarFill}
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
        )}

        {topTools.length > 0 && (
          <section className={styles.section}>
            <div className={styles.sectionLabel}>
              top tools · activity log
            </div>
            <div className={styles.toolGrid}>
              {topTools.map((t) => {
                const max = Math.max(...topTools.map((x) => x.count));
                const pct = Math.max(8, Math.round((t.count / max) * 100));
                return (
                  <div key={t.tool} className={styles.toolRow}>
                    <span className={styles.toolName}>{t.tool}</span>
                    <div className={styles.toolBarTrack}>
                      <div
                        className={styles.toolBarFill}
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                    <span className={styles.toolCount}>{t.count}</span>
                  </div>
                );
              })}
            </div>
          </section>
        )}

        <div className={styles.tableHead}>
          <span>pane</span>
          <span>tokens</span>
          <span>cost</span>
        </div>

        <div className={styles.tableBody}>
          {sorted.map((p) => {
            const stats = paneStats[p.id] ?? { tokens: 0, cost: 0 };
            const agent = p.agent ? getAgent(p.agent) : null;
            const accent = agent?.color ?? "var(--saffron)";
            const pct =
              totalCost > 0
                ? Math.max(2, Math.round((stats.cost / totalCost) * 100))
                : 0;
            return (
              <div
                key={p.id}
                className={styles.tableRow}
                style={{ ["--row-accent" as string]: accent }}
              >
                <div className={styles.rowIdentity}>
                  <span className={styles.rowGlyph}>
                    {agent?.iconGlyph ?? "▤"}
                  </span>
                  <div className={styles.rowText}>
                    <div className={styles.rowName}>
                      {agent?.displayName ?? p.title}
                    </div>
                    <div className={styles.rowSub}>
                      {p.shell}{p.agent ? " · agent session" : " · shell"}
                    </div>
                  </div>
                </div>

                <div className={styles.rowValue}>
                  {formatTokens(stats.tokens)}
                </div>

                <div className={styles.rowCostCol}>
                  <span className={styles.rowValue}>
                    ${stats.cost.toFixed(3)}
                  </span>
                  <div className={styles.rowBarTrack}>
                    <div
                      className={styles.rowBarFill}
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                </div>
              </div>
            );
          })}
        </div>

        <footer className={styles.foot}>
          <kbd>Esc</kbd>
          <span>close</span>
          <span className={styles.flex} />
          <span className={styles.muted}>
            session-scope · resets when Saarthi closes
          </span>
        </footer>
      </motion.div>
    </motion.div>
  );
}

function formatTokens(n: number): string {
  if (!n) return "0";
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(2)}M`;
  if (n >= 1000) return `${(n / 1000).toFixed(1)}k`;
  return String(n);
}
