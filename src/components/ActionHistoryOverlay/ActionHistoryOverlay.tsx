import { useEffect, useMemo, useRef, useState } from "react";
import { motion } from "framer-motion";
import {
  type Action,
  type ActionKind,
  ACTION_ACCENT,
  ACTION_GLYPH,
  actionKindLabel,
  list,
  remove,
  subscribe,
} from "@/lib/actionHistory";
import styles from "./styles.module.css";

interface Props {
  onClose: () => void;
}

const KIND_ORDER: ActionKind[] = [
  "share",
  "broadcast",
  "prompt",
  "quick",
  "context",
  "file",
];

export default function ActionHistoryOverlay({ onClose }: Props) {
  const [actions, setActions] = useState<Action[]>(() => list());
  const [q, setQ] = useState("");
  const [sel, setSel] = useState(0);
  const [filter, setFilter] = useState<ActionKind | "all">("all");
  const searchRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLDivElement>(null);

  useEffect(() => subscribe(setActions), []);

  useEffect(() => {
    searchRef.current?.focus();
  }, []);

  const filtered = useMemo(() => {
    const lower = q.trim().toLowerCase();
    return actions.filter((a) => {
      if (filter !== "all" && a.kind !== filter) return false;
      if (!lower) return true;
      return (
        a.label.toLowerCase().includes(lower) ||
        a.preview.toLowerCase().includes(lower) ||
        a.targetLabels.some((l) => l.toLowerCase().includes(lower))
      );
    });
  }, [actions, q, filter]);

  // Counts per kind for the filter chips
  const counts = useMemo(() => {
    const c = new Map<ActionKind, number>();
    for (const a of actions) {
      c.set(a.kind, (c.get(a.kind) ?? 0) + 1);
    }
    return c;
  }, [actions]);

  useEffect(() => {
    if (sel >= filtered.length) {
      setSel(Math.max(0, filtered.length - 1));
    }
  }, [filtered.length, sel]);

  useEffect(() => {
    const el = listRef.current?.querySelector<HTMLElement>(
      `[data-idx="${sel}"]`
    );
    el?.scrollIntoView({ block: "nearest" });
  }, [sel]);

  const replay = (a: Action) => {
    void a.replay();
    onClose();
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        onClose();
        return;
      }
      if (
        (e.ctrlKey || e.metaKey) &&
        (e.key === "h" || e.key === "H")
      ) {
        e.preventDefault();
        onClose();
        return;
      }
      if (e.key === "ArrowDown") {
        e.preventDefault();
        setSel((s) => Math.min(filtered.length - 1, s + 1));
      } else if (e.key === "ArrowUp") {
        e.preventDefault();
        setSel((s) => Math.max(0, s - 1));
      } else if (e.key === "Enter") {
        e.preventDefault();
        const a = filtered[sel];
        if (a) replay(a);
      } else if (e.key === "Delete") {
        e.preventDefault();
        const a = filtered[sel];
        if (a) remove(a.id);
      }
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [filtered, sel, onClose]);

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
            <div className={styles.title}>Action history</div>
            <div className={styles.subtitle}>
              recent injects · click or ↵ to replay
            </div>
          </div>
          <button
            className={styles.closeBtn}
            onClick={onClose}
            type="button"
          >
            ✕
          </button>
        </header>

        <div className={styles.searchRow}>
          <input
            ref={searchRef}
            className={styles.search}
            placeholder="filter by text or target…"
            value={q}
            onChange={(e) => {
              setQ(e.target.value);
              setSel(0);
            }}
          />
        </div>

        <div className={styles.filterRow}>
          <button
            className={`${styles.filterBtn} ${
              filter === "all" ? styles.filterBtnActive : ""
            }`}
            onClick={() => setFilter("all")}
            type="button"
          >
            all
            <span className={styles.filterCount}>{actions.length}</span>
          </button>
          {KIND_ORDER.map((k) => {
            const c = counts.get(k) ?? 0;
            if (c === 0) return null;
            return (
              <button
                key={k}
                className={`${styles.filterBtn} ${
                  filter === k ? styles.filterBtnActive : ""
                }`}
                style={{
                  ["--filter-accent" as string]: ACTION_ACCENT[k],
                }}
                onClick={() => setFilter(k)}
                type="button"
              >
                <span className={styles.filterGlyph}>
                  {ACTION_GLYPH[k]}
                </span>
                {actionKindLabel(k)}
                <span className={styles.filterCount}>{c}</span>
              </button>
            );
          })}
        </div>

        <div className={styles.list} ref={listRef}>
          {filtered.length === 0 && (
            <div className={styles.empty}>
              {actions.length === 0
                ? "no actions yet — share, broadcast, or inject something"
                : `no action matches "${q || filter}"`}
            </div>
          )}
          {filtered.map((a, i) => {
            const isSel = i === sel;
            return (
              <div
                key={a.id}
                data-idx={i}
                className={`${styles.item} ${
                  isSel ? styles.itemSelected : ""
                }`}
                style={{
                  ["--item-accent" as string]: ACTION_ACCENT[a.kind],
                }}
                onMouseEnter={() => setSel(i)}
                onClick={() => replay(a)}
                role="button"
                tabIndex={-1}
              >
                <div className={styles.itemHead}>
                  <span className={styles.itemGlyph}>
                    {ACTION_GLYPH[a.kind]}
                  </span>
                  <span className={styles.itemLabel}>{a.label}</span>
                  <span className={styles.itemKind}>
                    {actionKindLabel(a.kind)}
                  </span>
                  <span className={styles.itemTime}>
                    {formatRelative(a.ts)}
                  </span>
                </div>
                {a.preview && (
                  <pre className={styles.itemPreview}>{a.preview}</pre>
                )}
                {a.targetLabels.length > 0 && (
                  <div className={styles.itemTargets}>
                    <span className={styles.itemTargetsLabel}>→</span>
                    {a.targetLabels.map((t, idx) => (
                      <span key={idx} className={styles.itemTarget}>
                        {t}
                      </span>
                    ))}
                  </div>
                )}
                {isSel && (
                  <div className={styles.itemActions}>
                    <button
                      className={styles.replayBtn}
                      onClick={(e) => {
                        e.stopPropagation();
                        replay(a);
                      }}
                      type="button"
                    >
                      replay ↵
                    </button>
                    <button
                      className={styles.dropBtn}
                      onClick={(e) => {
                        e.stopPropagation();
                        remove(a.id);
                      }}
                      type="button"
                      title="Remove from history (Del)"
                    >
                      ✕
                    </button>
                  </div>
                )}
              </div>
            );
          })}
        </div>

        <footer className={styles.foot}>
          <kbd>↑↓</kbd>
          <span>navigate</span>
          <span className={styles.sep}>·</span>
          <kbd>↵</kbd>
          <span>replay</span>
          <span className={styles.sep}>·</span>
          <kbd>Del</kbd>
          <span>drop</span>
          <span className={styles.sep}>·</span>
          <kbd>Esc</kbd>
          <span>close</span>
          <span className={styles.flex} />
          <span className={styles.muted}>
            Ctrl+Y replays the most recent
          </span>
        </footer>
      </motion.div>
    </motion.div>
  );
}

function formatRelative(ts: number): string {
  const delta = Date.now() - ts;
  const sec = Math.round(delta / 1000);
  if (sec < 5) return "just now";
  if (sec < 60) return `${sec}s ago`;
  const min = Math.round(sec / 60);
  if (min < 60) return `${min}m ago`;
  const hr = Math.round(min / 60);
  if (hr < 24) return `${hr}h ago`;
  const day = Math.round(hr / 24);
  return `${day}d ago`;
}
