import { useEffect, useRef, useState } from "react";
import { motion } from "framer-motion";
import { type TerminalSearchController } from "@/components/Terminal/Terminal";
import styles from "./styles.module.css";

interface Props {
  controller: TerminalSearchController | null;
  paneTitle: string;
  onClose: () => void;
}

export default function SearchBar({ controller, paneTitle, onClose }: Props) {
  const [q, setQ] = useState("");
  const [status, setStatus] = useState<"idle" | "found" | "miss">("idle");
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    inputRef.current?.focus();
    inputRef.current?.select();
  }, []);

  const findNext = (query: string) => {
    if (!controller) return;
    if (!query.trim()) {
      controller.clear();
      setStatus("idle");
      return;
    }
    const ok = controller.findNext(query);
    setStatus(ok ? "found" : "miss");
  };

  const findPrevious = () => {
    if (!controller || !q.trim()) return;
    const ok = controller.findPrevious(q);
    setStatus(ok ? "found" : "miss");
  };

  // Live search as user types
  useEffect(() => {
    const t = setTimeout(() => findNext(q), 150);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [q]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        controller?.clear();
        onClose();
      } else if (
        (e.ctrlKey || e.metaKey) &&
        (e.key === "f" || e.key === "F")
      ) {
        // Toggle off
        e.preventDefault();
        controller?.clear();
        onClose();
      }
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [controller, onClose]);

  return (
    <motion.div
      className={styles.bar}
      initial={{ opacity: 0, y: -10 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: -10 }}
      transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
      data-status={status}
    >
      <span className={styles.glyph}>🔍</span>
      <input
        ref={inputRef}
        className={styles.input}
        value={q}
        placeholder={`search ${paneTitle} scrollback…`}
        onChange={(e) => setQ(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter") {
            e.preventDefault();
            if (e.shiftKey) findPrevious();
            else findNext(q);
          }
        }}
      />
      <div className={styles.actions}>
        <button
          className={styles.iconBtn}
          onClick={findPrevious}
          type="button"
          title="Previous match (Shift+Enter)"
          disabled={!q.trim()}
        >
          ↑
        </button>
        <button
          className={styles.iconBtn}
          onClick={() => findNext(q)}
          type="button"
          title="Next match (Enter)"
          disabled={!q.trim()}
        >
          ↓
        </button>
        <span className={styles.statusText}>
          {q.trim()
            ? status === "miss"
              ? "no match"
              : status === "found"
              ? "found"
              : ""
            : ""}
        </span>
        <button
          className={styles.iconBtn}
          onClick={() => {
            controller?.clear();
            onClose();
          }}
          type="button"
          title="Close (Esc)"
        >
          ✕
        </button>
      </div>
    </motion.div>
  );
}
