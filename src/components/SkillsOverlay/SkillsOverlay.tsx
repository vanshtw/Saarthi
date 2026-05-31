import { useEffect, useMemo, useState } from "react";
import { motion } from "framer-motion";
import * as skills from "@/lib/skills";
import styles from "./styles.module.css";

interface Props {
  onClose: () => void;
}

const SOURCE_ACCENT: Record<string, string> = {
  Claude: "#d97757",
  Cursor: "#8c7bdb",
  Codex: "#10a37f",
};

export default function SkillsOverlay({ onClose }: Props) {
  const [items, setItems] = useState<skills.SkillEntry[] | null>(null);
  const [q, setQ] = useState("");
  const [filter, setFilter] = useState<string>("all");

  useEffect(() => {
    let cancelled = false;
    void skills.listAll().then((list) => {
      if (!cancelled) setItems(list);
    });
    return () => {
      cancelled = true;
    };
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

  const sources = useMemo(() => {
    if (!items) return [];
    return Array.from(new Set(items.map((i) => i.source))).sort();
  }, [items]);

  const filtered = useMemo(() => {
    if (!items) return [];
    const lower = q.trim().toLowerCase();
    return items.filter((s) => {
      if (filter !== "all" && s.source !== filter) return false;
      if (!lower) return true;
      return (
        s.name.toLowerCase().includes(lower) ||
        s.description.toLowerCase().includes(lower)
      );
    });
  }, [items, q, filter]);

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
            <div className={styles.title}>Skills</div>
            <div className={styles.subtitle}>
              {items === null
                ? "scanning…"
                : `${items.length} installed across ${sources.length} agent${sources.length === 1 ? "" : "s"}`}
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

        <div className={styles.toolbar}>
          <input
            className={styles.search}
            placeholder="filter by name or description…"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            autoFocus
          />
          <div className={styles.chips}>
            <button
              className={`${styles.chip} ${filter === "all" ? styles.chipActive : ""}`}
              onClick={() => setFilter("all")}
              type="button"
            >
              all
              <span className={styles.chipCount}>{items?.length ?? 0}</span>
            </button>
            {sources.map((src) => {
              const count = items?.filter((s) => s.source === src).length ?? 0;
              return (
                <button
                  key={src}
                  className={`${styles.chip} ${filter === src ? styles.chipActive : ""}`}
                  style={{
                    ["--chip-accent" as string]: SOURCE_ACCENT[src] ?? "var(--saffron)",
                  }}
                  onClick={() => setFilter(src)}
                  type="button"
                >
                  {src}
                  <span className={styles.chipCount}>{count}</span>
                </button>
              );
            })}
          </div>
        </div>

        <div className={styles.body}>
          {items === null && (
            <div className={styles.empty}>scanning skill folders…</div>
          )}
          {items !== null && filtered.length === 0 && (
            <div className={styles.empty}>
              {items.length === 0
                ? "no skills found in ~/.claude/skills, ~/.cursor/skills, or ~/.codex/skills"
                : `no skill matches "${q}"`}
            </div>
          )}
          <div className={styles.grid}>
            {filtered.map((s) => (
              <div
                key={`${s.source}-${s.path}`}
                className={styles.card}
                style={{
                  ["--card-accent" as string]: SOURCE_ACCENT[s.source] ?? "var(--saffron)",
                }}
                title={s.path}
              >
                <div className={styles.cardHead}>
                  <span className={styles.cardSource}>{s.source}</span>
                  {s.version && (
                    <span className={styles.cardVersion}>v{s.version}</span>
                  )}
                </div>
                <div className={styles.cardName}>{s.name}</div>
                {s.description && (
                  <div className={styles.cardDesc}>{s.description}</div>
                )}
              </div>
            ))}
          </div>
        </div>

        <footer className={styles.foot}>
          <kbd>Esc</kbd>
          <span>close</span>
          <span className={styles.flex} />
          <span className={styles.muted}>
            scanned from each agent's local skills folder
          </span>
        </footer>
      </motion.div>
    </motion.div>
  );
}
