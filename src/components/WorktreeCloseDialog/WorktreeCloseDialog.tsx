import { useEffect, useState } from "react";
import { motion } from "framer-motion";
import * as wt from "@/lib/worktree";
import styles from "./styles.module.css";

interface Props {
  worktreePath: string;
  worktreeBranch: string;
  paneTitle: string;
  onKeep: () => void;
  onDiscard: () => void;
  onCancel: () => void;
}

interface State {
  loading: boolean;
  stat: string;
  files: Array<{ path: string; added: number; removed: number }>;
  error: string | null;
}

export default function WorktreeCloseDialog({
  worktreePath,
  worktreeBranch,
  paneTitle,
  onKeep,
  onDiscard,
  onCancel,
}: Props) {
  const [state, setState] = useState<State>({
    loading: true,
    stat: "",
    files: [],
    error: null,
  });

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const diff = await wt.worktreeDiff(worktreePath);
        if (cancelled) return;
        setState({
          loading: false,
          stat: diff.stat.trim(),
          files: diff.files,
          error: null,
        });
      } catch (e) {
        if (cancelled) return;
        setState({
          loading: false,
          stat: "",
          files: [],
          error: String(e),
        });
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [worktreePath]);

  // ESC = cancel
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        onCancel();
      }
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [onCancel]);

  const totalAdded = state.files.reduce((s, f) => s + f.added, 0);
  const totalRemoved = state.files.reduce((s, f) => s + f.removed, 0);
  const hasChanges = state.files.length > 0;

  return (
    <motion.div
      className={styles.backdrop}
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.18 }}
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onCancel();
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
          <div className={styles.headIcon}>🌿</div>
          <div className={styles.headText}>
            <div className={styles.title}>Closing parallel pane</div>
            <div className={styles.subtitle}>
              {paneTitle} ·{" "}
              <span className={styles.branchPill}>{worktreeBranch}</span>
            </div>
          </div>
        </header>

        {state.loading ? (
          <div className={styles.loading}>
            <span className={styles.spinner}>⠋</span>
            <span>scanning worktree…</span>
          </div>
        ) : state.error ? (
          <div className={styles.error}>
            <div className={styles.errorTitle}>could not read worktree</div>
            <div className={styles.errorBody}>{state.error}</div>
          </div>
        ) : !hasChanges ? (
          <div className={styles.noChanges}>
            <div className={styles.noChangesTitle}>no changes</div>
            <div className={styles.noChangesHint}>
              this worktree's working tree matches its base. safe to discard.
            </div>
          </div>
        ) : (
          <>
            <div className={styles.summary}>
              <div className={styles.summaryCell}>
                <div className={styles.summaryLabel}>files</div>
                <div className={styles.summaryValue}>{state.files.length}</div>
              </div>
              <div className={styles.summaryCell}>
                <div className={styles.summaryLabel}>added</div>
                <div className={`${styles.summaryValue} ${styles.added}`}>
                  +{totalAdded}
                </div>
              </div>
              <div className={styles.summaryCell}>
                <div className={styles.summaryLabel}>removed</div>
                <div className={`${styles.summaryValue} ${styles.removed}`}>
                  −{totalRemoved}
                </div>
              </div>
            </div>

            <div className={styles.fileList}>
              {state.files.slice(0, 24).map((f) => (
                <div key={f.path} className={styles.fileRow}>
                  <span className={styles.filePath}>{f.path}</span>
                  <span className={styles.fileStats}>
                    {f.added > 0 && (
                      <span className={styles.added}>+{f.added}</span>
                    )}
                    {f.removed > 0 && (
                      <span className={styles.removed}>−{f.removed}</span>
                    )}
                  </span>
                </div>
              ))}
              {state.files.length > 24 && (
                <div className={styles.fileMore}>
                  + {state.files.length - 24} more files…
                </div>
              )}
            </div>
          </>
        )}

        <footer className={styles.actions}>
          <button
            className={`${styles.btn} ${styles.btnSubtle}`}
            onClick={onCancel}
            type="button"
          >
            Cancel
          </button>
          <button
            className={`${styles.btn} ${styles.btnDanger}`}
            onClick={onDiscard}
            type="button"
          >
            Discard worktree
          </button>
          <button
            className={`${styles.btn} ${styles.btnPrimary}`}
            onClick={onKeep}
            type="button"
            disabled={!hasChanges && !state.loading}
            title={
              hasChanges
                ? "Close the pane; keep the worktree + branch on disk"
                : "Nothing to keep"
            }
          >
            Keep &amp; close
          </button>
        </footer>
      </motion.div>
    </motion.div>
  );
}
