import { useEffect, useMemo, useState } from "react";
import { motion } from "framer-motion";
import { SHORTCUTS, shortcutsByGroup } from "@/lib/shortcuts";
import styles from "./styles.module.css";

interface Props {
  onClose: () => void;
}

const GROUP_TITLES: Record<string, string> = {
  essentials: "essentials",
  panes: "panes & tabs",
  agents: "agents",
  library: "library & sessions",
  voice: "voice",
  overlays: "overlays",
};

export default function HelpOverlay({ onClose }: Props) {
  const [q, setQ] = useState("");

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        onClose();
      } else if (
        (e.ctrlKey || e.metaKey) &&
        e.key === "/"
      ) {
        e.preventDefault();
        onClose(); // toggle off
      }
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [onClose]);

  const filtered = useMemo(() => {
    if (!q.trim()) return shortcutsByGroup();
    const lower = q.toLowerCase();
    return shortcutsByGroup()
      .map(([g, items]): [typeof g, typeof items] => [
        g,
        items.filter(
          (s) =>
            s.description.toLowerCase().includes(lower) ||
            s.keys.toLowerCase().includes(lower) ||
            s.group.toLowerCase().includes(lower)
        ),
      ])
      .filter(([, items]) => items.length > 0);
  }, [q]);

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
            <div className={styles.title}>Keyboard shortcuts</div>
            <div className={styles.subtitle}>
              {SHORTCUTS.length} shortcuts · type to filter
            </div>
          </div>
          <button className={styles.closeBtn} onClick={onClose} type="button">
            ✕
          </button>
        </header>

        <div className={styles.searchRow}>
          <input
            className={styles.search}
            placeholder="search shortcuts…"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            autoFocus
          />
        </div>

        <div className={styles.body}>
          {filtered.length === 0 && (
            <div className={styles.empty}>no shortcut matches “{q}”</div>
          )}
          {filtered.map(([group, items]) => (
            <section key={group} className={styles.group}>
              <h3 className={styles.groupTitle}>
                {GROUP_TITLES[group] ?? group}
              </h3>
              <div className={styles.grid}>
                {items.map((s) => (
                  <div key={s.id} className={styles.row}>
                    <span className={styles.desc}>{s.description}</span>
                    <KeysDisplay keys={s.keys} />
                  </div>
                ))}
              </div>
            </section>
          ))}
        </div>

        <footer className={styles.foot}>
          <kbd>Esc</kbd>
          <span>close</span>
          <span className={styles.flex} />
          <span className={styles.muted}>
            forgot a shortcut? Ctrl+K finds everything by name
          </span>
        </footer>
      </motion.div>
    </motion.div>
  );
}

function KeysDisplay({ keys }: { keys: string }) {
  // Split on +, render each as a kbd
  const parts = keys.split("+").map((p) => p.trim());
  return (
    <span className={styles.keys}>
      {parts.map((p, i) => (
        <span key={i} className={styles.keyWrap}>
          <kbd className={styles.kbd}>{p}</kbd>
          {i < parts.length - 1 && (
            <span className={styles.plus}>+</span>
          )}
        </span>
      ))}
    </span>
  );
}
