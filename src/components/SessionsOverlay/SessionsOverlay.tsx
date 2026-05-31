import { useEffect, useMemo, useState } from "react";
import { motion } from "framer-motion";
import * as sessions from "@/lib/sessions";
import styles from "./styles.module.css";

interface Props {
  onClose: () => void;
  onSaveCurrent: (name: string) => void;
  onLoad: (id: string) => void;
}

export default function SessionsOverlay({
  onClose,
  onSaveCurrent,
  onLoad,
}: Props) {
  const [name, setName] = useState("");
  const [tick, setTick] = useState(0);

  // Pull on every tick (cheap — localStorage read).
  const named = useMemo(() => sessions.listNamed(), [tick]);
  const auto = useMemo(() => sessions.getAutoSnapshot(), [tick]);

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

  const handleSave = () => {
    const trimmed = name.trim();
    if (!trimmed) return;
    onSaveCurrent(trimmed);
    setName("");
    setTick((t) => t + 1);
  };

  const handleDelete = (id: string) => {
    sessions.deleteNamed(id);
    setTick((t) => t + 1);
  };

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
            <div className={styles.title}>Sessions</div>
            <div className={styles.subtitle}>
              save & restore pane layouts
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

        <div className={styles.body}>
          <section className={styles.section}>
            <div className={styles.sectionLabel}>save current layout</div>
            <div className={styles.saveRow}>
              <input
                className={styles.input}
                placeholder="name this session…"
                value={name}
                onChange={(e) => setName(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    handleSave();
                  }
                }}
                autoFocus
              />
              <button
                className={styles.primaryBtn}
                onClick={handleSave}
                disabled={!name.trim()}
                type="button"
              >
                Save
              </button>
            </div>
          </section>

          {auto && (
            <section className={styles.section}>
              <div className={styles.sectionLabel}>auto-saved</div>
              <div className={styles.list}>
                <SessionRow
                  snap={auto}
                  badge="auto"
                  onLoad={() => {
                    onLoad(auto.id);
                    onClose();
                  }}
                />
              </div>
            </section>
          )}

          <section className={styles.section}>
            <div className={styles.sectionLabel}>
              named ({named.length})
            </div>
            {named.length === 0 ? (
              <div className={styles.empty}>
                no named sessions yet — save the current layout above
              </div>
            ) : (
              <div className={styles.list}>
                {named.map((s) => (
                  <SessionRow
                    key={s.id}
                    snap={s}
                    onLoad={() => {
                      onLoad(s.id);
                      onClose();
                    }}
                    onDelete={() => handleDelete(s.id)}
                  />
                ))}
              </div>
            )}
          </section>
        </div>

        <footer className={styles.foot}>
          <kbd>↵</kbd>
          <span>save</span>
          <span className={styles.sep}>·</span>
          <kbd>Esc</kbd>
          <span>close</span>
          <span className={styles.flex} />
          <span className={styles.muted}>
            sessions persist across saarthi.exe restarts
          </span>
        </footer>
      </motion.div>
    </motion.div>
  );
}

function SessionRow({
  snap,
  badge,
  onLoad,
  onDelete,
}: {
  snap: sessions.SessionSnapshot;
  badge?: string;
  onLoad: () => void;
  onDelete?: () => void;
}) {
  const when = formatRelative(snap.savedAt);
  const paneSummary = summarizePanes(snap);
  return (
    <div className={styles.row}>
      <div className={styles.rowMain} onClick={onLoad} role="button">
        <div className={styles.rowName}>
          {snap.name}
          {badge && <span className={styles.badge}>{badge}</span>}
        </div>
        <div className={styles.rowMeta}>
          <span>{snap.panes.length} pane{snap.panes.length === 1 ? "" : "s"}</span>
          <span className={styles.sep}>·</span>
          <span className={styles.rowSummary}>{paneSummary}</span>
          <span className={styles.sep}>·</span>
          <span>{when}</span>
        </div>
      </div>
      <div className={styles.rowActions}>
        <button
          className={styles.actionBtn}
          onClick={onLoad}
          type="button"
          title="Load this session"
        >
          Load
        </button>
        {onDelete && (
          <button
            className={`${styles.actionBtn} ${styles.actionBtnDanger}`}
            onClick={onDelete}
            type="button"
            title="Delete this saved session"
          >
            ✕
          </button>
        )}
      </div>
    </div>
  );
}

function summarizePanes(snap: sessions.SessionSnapshot): string {
  const counts = new Map<string, number>();
  for (const p of snap.panes) {
    counts.set(p.profileId, (counts.get(p.profileId) ?? 0) + 1);
  }
  return Array.from(counts.entries())
    .map(([id, n]) => (n > 1 ? `${n}×${id}` : id))
    .join(" + ");
}

function formatRelative(ts: number): string {
  const delta = Date.now() - ts;
  const sec = Math.round(delta / 1000);
  if (sec < 60) return "just now";
  const min = Math.round(sec / 60);
  if (min < 60) return `${min}m ago`;
  const hr = Math.round(min / 60);
  if (hr < 24) return `${hr}h ago`;
  const day = Math.round(hr / 24);
  if (day < 30) return `${day}d ago`;
  const d = new Date(ts);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}
