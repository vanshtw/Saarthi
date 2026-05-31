import { useEffect, useMemo, useRef, useState } from "react";
import { motion } from "framer-motion";
import { type Command, fuzzyFilter } from "@/lib/commands";
import styles from "./styles.module.css";

interface Props {
  commands: Command[];
  onClose: () => void;
}

export default function CommandPalette({ commands, onClose }: Props) {
  const [q, setQ] = useState("");
  const [sel, setSel] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLDivElement>(null);

  const filtered = useMemo(() => fuzzyFilter(commands, q), [commands, q]);

  useEffect(() => {
    inputRef.current?.focus();
  }, []);

  // Clamp selection if filter narrows
  useEffect(() => {
    if (sel >= filtered.length) setSel(Math.max(0, filtered.length - 1));
  }, [filtered.length, sel]);

  // Keep selected item in view
  useEffect(() => {
    const el = listRef.current?.querySelector<HTMLElement>(
      `[data-idx="${sel}"]`
    );
    el?.scrollIntoView({ block: "nearest" });
  }, [sel]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        onClose();
      } else if (e.key === "ArrowDown") {
        e.preventDefault();
        setSel((s) => Math.min(filtered.length - 1, s + 1));
      } else if (e.key === "ArrowUp") {
        e.preventDefault();
        setSel((s) => Math.max(0, s - 1));
      } else if (e.key === "Enter") {
        e.preventDefault();
        filtered[sel]?.run();
        onClose();
      } else if (
        (e.ctrlKey || e.metaKey) &&
        (e.key === "k" || e.key === "K")
      ) {
        // toggling closes
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [filtered, sel, onClose]);

  // Group filtered commands by group
  const groups = useMemo(() => {
    const map = new Map<string, Command[]>();
    for (const c of filtered) {
      const g = c.group ?? "actions";
      const arr = map.get(g) ?? [];
      arr.push(c);
      map.set(g, arr);
    }
    return Array.from(map.entries());
  }, [filtered]);

  let runningIdx = -1;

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
        className={styles.palette}
        initial={{ opacity: 0, y: -8, scale: 0.98 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        exit={{ opacity: 0, y: -8, scale: 0.98 }}
        transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
      >
        <div className={styles.searchRow}>
          <span className={styles.searchGlyph}>⌘</span>
          <input
            ref={inputRef}
            className={styles.search}
            placeholder="type a command, profile, or pane name…"
            value={q}
            onChange={(e) => {
              setQ(e.target.value);
              setSel(0);
            }}
          />
          <span className={styles.searchHint}>esc</span>
        </div>

        <div className={styles.list} ref={listRef}>
          {filtered.length === 0 && (
            <div className={styles.empty}>no matches</div>
          )}

          {groups.map(([groupName, cmds]) => (
            <div key={groupName} className={styles.group}>
              <div className={styles.groupLabel}>{groupName}</div>
              {cmds.map((c) => {
                runningIdx += 1;
                const isSel = runningIdx === sel;
                return (
                  <button
                    key={c.id}
                    data-idx={runningIdx}
                    className={`${styles.item} ${isSel ? styles.itemSelected : ""}`}
                    style={
                      c.accent
                        ? ({ ["--cmd-accent" as string]: c.accent } as React.CSSProperties)
                        : undefined
                    }
                    onMouseEnter={() => setSel(runningIdx)}
                    onClick={() => {
                      c.run();
                      onClose();
                    }}
                    type="button"
                  >
                    <span className={styles.itemGlyph}>
                      {c.glyph ?? "◇"}
                    </span>
                    <span className={styles.itemBody}>
                      <span className={styles.itemLabel}>{c.label}</span>
                      {c.hint && (
                        <span className={styles.itemHint}>{c.hint}</span>
                      )}
                    </span>
                    {c.shortcut && (
                      <span className={styles.itemShortcut}>{c.shortcut}</span>
                    )}
                  </button>
                );
              })}
            </div>
          ))}
        </div>

        <div className={styles.footer}>
          <span>
            <kbd>↑</kbd> <kbd>↓</kbd> navigate
          </span>
          <span>
            <kbd>↵</kbd> run
          </span>
          <span>
            <kbd>esc</kbd> close
          </span>
        </div>
      </motion.div>
    </motion.div>
  );
}
