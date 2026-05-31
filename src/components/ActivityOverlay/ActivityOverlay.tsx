import { useEffect, useMemo, useState } from "react";
import { motion } from "framer-motion";
import * as activity from "@/lib/activity";
import styles from "./styles.module.css";

interface Props {
  onClose: () => void;
}

const KIND_LABELS: Record<activity.ActivityKind, string> = {
  "tool-call": "tool",
  plan: "plan",
  "file-edit": "edit",
  usage: "usage",
  "user-input": "user",
  "session-start": "session",
  "pane-spawn": "spawn",
  "pane-close": "close",
};

const KIND_GLYPHS: Record<activity.ActivityKind, string> = {
  "tool-call": "◇",
  plan: "📋",
  "file-edit": "✏️",
  usage: "$",
  "user-input": "›",
  "session-start": "◉",
  "pane-spawn": "+",
  "pane-close": "✕",
};

const KIND_COLORS: Record<activity.ActivityKind, string> = {
  "tool-call": "var(--saffron)",
  plan: "var(--yashoda-gold)",
  "file-edit": "var(--peacock-emerald)",
  usage: "var(--peacock-emerald)",
  "user-input": "var(--yamuna-teal)",
  "session-start": "var(--mor-pankh-soft)",
  "pane-spawn": "var(--fg-tertiary)",
  "pane-close": "var(--fg-tertiary)",
};

export default function ActivityOverlay({ onClose }: Props) {
  const [entries, setEntries] = useState<activity.ActivityEntry[]>([]);
  const [q, setQ] = useState("");
  const [kindFilter, setKindFilter] = useState<activity.ActivityKind | "all">("all");

  useEffect(() => activity.subscribe(setEntries), []);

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

  const filtered = useMemo(() => {
    let list = entries.slice().reverse(); // newest first
    if (kindFilter !== "all") {
      list = list.filter((e) => e.kind === kindFilter);
    }
    if (q.trim()) {
      const lower = q.toLowerCase();
      list = list.filter(
        (e) =>
          e.summary.toLowerCase().includes(lower) ||
          (e.paneTitle ?? "").toLowerCase().includes(lower) ||
          (e.agent ?? "").toLowerCase().includes(lower)
      );
    }
    return list.slice(0, 500); // never render more than 500 at once
  }, [entries, q, kindFilter]);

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
        transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
      >
        <header className={styles.head}>
          <div>
            <div className={styles.title}>Recent activity</div>
            <div className={styles.subtitle}>
              {entries.length} events logged · last 1000 retained
            </div>
          </div>
          <button className={styles.closeBtn} onClick={onClose} type="button">
            ✕
          </button>
        </header>

        <div className={styles.filters}>
          <input
            className={styles.search}
            placeholder="filter by text…"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            autoFocus
          />
          <div className={styles.kindChips}>
            <KindChip active={kindFilter === "all"} onClick={() => setKindFilter("all")}>
              all
            </KindChip>
            {(["tool-call", "plan", "file-edit", "usage", "user-input"] as const).map(
              (k) => (
                <KindChip
                  key={k}
                  active={kindFilter === k}
                  accent={KIND_COLORS[k]}
                  onClick={() => setKindFilter(k)}
                >
                  {KIND_LABELS[k]}
                </KindChip>
              )
            )}
          </div>
        </div>

        <div className={styles.list}>
          {filtered.length === 0 && (
            <div className={styles.empty}>
              {entries.length === 0
                ? "no activity yet · run an agent to populate"
                : `no events match "${q || kindFilter}"`}
            </div>
          )}
          {filtered.map((e) => (
            <ActivityRow key={e.id} entry={e} />
          ))}
        </div>

        <footer className={styles.foot}>
          <kbd>Esc</kbd>
          <span>close</span>
          <span className={styles.flex} />
          <button
            className={styles.clearBtn}
            onClick={() => {
              if (confirm("clear all activity?")) activity.clear();
            }}
            type="button"
          >
            clear log
          </button>
        </footer>
      </motion.div>
    </motion.div>
  );
}

function KindChip({
  active,
  accent,
  children,
  onClick,
}: {
  active: boolean;
  accent?: string;
  children: React.ReactNode;
  onClick: () => void;
}) {
  return (
    <button
      className={`${styles.chip} ${active ? styles.chipActive : ""}`}
      style={accent ? ({ ["--chip-accent" as string]: accent } as React.CSSProperties) : undefined}
      onClick={onClick}
      type="button"
    >
      {children}
    </button>
  );
}

function ActivityRow({ entry }: { entry: activity.ActivityEntry }) {
  const accent = KIND_COLORS[entry.kind];
  return (
    <div className={styles.row} style={{ ["--row-accent" as string]: accent } as React.CSSProperties}>
      <div className={styles.rowGlyph}>{KIND_GLYPHS[entry.kind]}</div>
      <div className={styles.rowBody}>
        <div className={styles.rowSummary}>{entry.summary}</div>
        <div className={styles.rowMeta}>
          {entry.paneTitle && (
            <span className={styles.rowPane}>{entry.paneTitle}</span>
          )}
          {entry.agent && entry.agent !== entry.paneTitle && (
            <span className={styles.rowAgent}>· {entry.agent}</span>
          )}
        </div>
      </div>
      <div className={styles.rowTime}>{formatAgo(entry.ts)}</div>
    </div>
  );
}

function formatAgo(ts: number): string {
  const dt = Date.now() - ts;
  if (dt < 60_000) return `${Math.max(1, Math.round(dt / 1000))}s`;
  if (dt < 3_600_000) return `${Math.round(dt / 60_000)}m`;
  if (dt < 86_400_000) return `${Math.round(dt / 3_600_000)}h`;
  return `${Math.round(dt / 86_400_000)}d`;
}
