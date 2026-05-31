import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { motion } from "framer-motion";
import * as quickCommands from "@/lib/quickCommands";
import { findVars, VAR_HINTS } from "@/lib/promptVars";
import styles from "./styles.module.css";

interface Props {
  onClose: () => void;
  onRun: (body: string, opts: { manualSubmit?: boolean; id: string }) => void;
  canRun: boolean;
  runTargetLabel?: string;
}

type Mode = "browse" | "edit" | "new";

export default function QuickCommands({
  onClose,
  onRun,
  canRun,
  runTargetLabel,
}: Props) {
  const [q, setQ] = useState("");
  const [sel, setSel] = useState(0);
  const [tick, setTick] = useState(0);
  const [mode, setMode] = useState<Mode>("browse");
  const [draft, setDraft] = useState<{
    id?: string;
    title: string;
    body: string;
    tags: string;
    manualSubmit: boolean;
  }>({ title: "", body: "", tags: "", manualSubmit: false });

  const searchRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLDivElement>(null);

  const all = useMemo(() => quickCommands.list(), [tick]);
  const filtered = useMemo(
    () => quickCommands.filterCommands(all, q),
    [all, q]
  );

  useEffect(() => {
    if (mode === "browse") searchRef.current?.focus();
  }, [mode]);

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

  const current = filtered[sel];

  const runCurrent = useCallback(() => {
    if (!current || !canRun) return;
    quickCommands.markUsed(current.id);
    onRun(current.body, {
      manualSubmit: current.manualSubmit,
      id: current.id,
    });
    setTick((t) => t + 1);
  }, [current, canRun, onRun]);

  const startNew = useCallback(() => {
    setDraft({
      title: "",
      body: "",
      tags: "",
      manualSubmit: false,
    });
    setMode("new");
  }, []);

  const startEdit = useCallback(() => {
    if (!current) return;
    setDraft({
      id: current.id,
      title: current.title,
      body: current.body,
      tags: (current.tags ?? []).join(", "),
      manualSubmit: Boolean(current.manualSubmit),
    });
    setMode("edit");
  }, [current]);

  const removeCurrent = useCallback(() => {
    if (!current || current.builtin) return;
    if (quickCommands.remove(current.id)) {
      setTick((t) => t + 1);
    }
  }, [current]);

  const saveDraft = useCallback(() => {
    const t = draft.title.trim();
    if (!t) return;
    const tags = draft.tags
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);
    if (draft.id) {
      quickCommands.update(draft.id, {
        title: t,
        body: draft.body,
        tags,
        manualSubmit: draft.manualSubmit,
      });
    } else {
      quickCommands.create({
        title: t,
        body: draft.body,
        tags,
        manualSubmit: draft.manualSubmit,
      });
    }
    setTick((t2) => t2 + 1);
    setMode("browse");
  }, [draft]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        if (mode !== "browse") setMode("browse");
        else onClose();
        return;
      }
      if (mode !== "browse") return;
      if (
        (e.ctrlKey || e.metaKey) &&
        (e.key === "r" || e.key === "R")
      ) {
        e.preventDefault();
        onClose();
        return;
      }
      if (
        (e.ctrlKey || e.metaKey) &&
        (e.key === "n" || e.key === "N")
      ) {
        e.preventDefault();
        startNew();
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
        runCurrent();
        onClose();
      }
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [mode, filtered, sel, runCurrent, onClose, startNew]);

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
        {mode === "browse" ? (
          <>
            <div className={styles.searchRow}>
              <span className={styles.searchGlyph}>$</span>
              <input
                ref={searchRef}
                className={styles.search}
                placeholder="quick command — type to filter…"
                value={q}
                onChange={(e) => {
                  setQ(e.target.value);
                  setSel(0);
                }}
              />
              <button
                className={styles.newBtn}
                onClick={startNew}
                type="button"
                title="New command (Ctrl+N)"
              >
                + new
              </button>
            </div>

            <div className={styles.list} ref={listRef}>
              {filtered.length === 0 && (
                <div className={styles.empty}>no command matches "{q}"</div>
              )}
              {filtered.map((c, i) => {
                const isSel = i === sel;
                const vars = findVars(c.body);
                return (
                  <div
                    key={c.id}
                    data-idx={i}
                    className={`${styles.item} ${
                      isSel ? styles.itemSelected : ""
                    }`}
                    onMouseEnter={() => setSel(i)}
                    onClick={() => {
                      if (isSel) {
                        runCurrent();
                        onClose();
                      } else {
                        setSel(i);
                      }
                    }}
                    role="button"
                    tabIndex={-1}
                  >
                    <div className={styles.itemHead}>
                      <div className={styles.itemTitle}>
                        {c.title}
                        {c.builtin && (
                          <span className={styles.itemBadge}>built-in</span>
                        )}
                        {c.manualSubmit && (
                          <span className={styles.itemBadgeYellow}>
                            no auto-run
                          </span>
                        )}
                      </div>
                      <div className={styles.itemActions}>
                        {isSel && c.usageCount ? (
                          <span className={styles.itemUsage}>
                            {c.usageCount}× used
                          </span>
                        ) : null}
                        {isSel && (
                          <>
                            <button
                              className={styles.itemActionBtn}
                              onClick={(e) => {
                                e.stopPropagation();
                                startEdit();
                              }}
                              type="button"
                              title="Edit"
                            >
                              ✎
                            </button>
                            {!c.builtin && (
                              <button
                                className={`${styles.itemActionBtn} ${styles.itemActionDanger}`}
                                onClick={(e) => {
                                  e.stopPropagation();
                                  removeCurrent();
                                }}
                                type="button"
                                title="Delete"
                              >
                                ✕
                              </button>
                            )}
                          </>
                        )}
                      </div>
                    </div>
                    <pre className={styles.itemBody}>{c.body}</pre>
                    <div className={styles.itemFoot}>
                      {c.tags?.map((t) => (
                        <span key={t} className={styles.tag}>
                          {t}
                        </span>
                      ))}
                      {vars.length > 0 && (
                        <span
                          className={styles.varHint}
                          title={vars
                            .map((v) => `{{${v}}}: ${VAR_HINTS[v]}`)
                            .join("\n")}
                        >
                          uses {vars.map((v) => `{{${v}}}`).join(", ")}
                        </span>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>

            <footer className={styles.foot}>
              <kbd>↑↓</kbd>
              <span>navigate</span>
              <span className={styles.sep}>·</span>
              <kbd>↵</kbd>
              <span>{canRun ? `run → ${runTargetLabel ?? "active"}` : "no active pane"}</span>
              <span className={styles.sep}>·</span>
              <kbd>Ctrl+N</kbd>
              <span>new</span>
              <span className={styles.flex} />
              <span className={styles.muted}>
                {all.length} command{all.length === 1 ? "" : "s"}
              </span>
            </footer>
          </>
        ) : (
          <Editor
            mode={mode}
            draft={draft}
            setDraft={setDraft}
            onSave={saveDraft}
            onCancel={() => setMode("browse")}
            onDelete={
              draft.id && !quickCommands.get(draft.id)?.builtin
                ? () => {
                    if (draft.id) {
                      quickCommands.remove(draft.id);
                      setTick((t) => t + 1);
                      setMode("browse");
                    }
                  }
                : undefined
            }
          />
        )}

      </motion.div>
    </motion.div>
  );
}

function Editor({
  mode,
  draft,
  setDraft,
  onSave,
  onCancel,
  onDelete,
}: {
  mode: Mode;
  draft: {
    id?: string;
    title: string;
    body: string;
    tags: string;
    manualSubmit: boolean;
  };
  setDraft: (d: {
    id?: string;
    title: string;
    body: string;
    tags: string;
    manualSubmit: boolean;
  }) => void;
  onSave: () => void;
  onCancel: () => void;
  onDelete?: () => void;
}) {
  const titleRef = useRef<HTMLInputElement>(null);
  useEffect(() => titleRef.current?.focus(), []);
  const canSave = draft.title.trim().length > 0;

  return (
    <div className={styles.editor}>
      <header className={styles.editorHead}>
        <div className={styles.editorTitle}>
          {mode === "new" ? "New quick command" : "Edit quick command"}
        </div>
        <button
          className={styles.closeBtn}
          onClick={onCancel}
          type="button"
        >
          ✕
        </button>
      </header>

      <div className={styles.editorBody}>
        <label className={styles.field}>
          <span className={styles.fieldLabel}>Title</span>
          <input
            ref={titleRef}
            className={styles.input}
            value={draft.title}
            onChange={(e) => setDraft({ ...draft, title: e.target.value })}
            placeholder="e.g. start dev server"
          />
        </label>
        <label className={styles.field}>
          <span className={styles.fieldLabel}>
            Shell command — runs in the active pane (supports {`{{vars}}`})
          </span>
          <textarea
            className={styles.textarea}
            value={draft.body}
            onChange={(e) => setDraft({ ...draft, body: e.target.value })}
            placeholder="npm run dev --port {{port}}"
            rows={4}
          />
        </label>
        <label className={styles.field}>
          <span className={styles.fieldLabel}>Tags (comma-separated)</span>
          <input
            className={styles.input}
            value={draft.tags}
            onChange={(e) => setDraft({ ...draft, tags: e.target.value })}
            placeholder="dev, npm, ..."
          />
        </label>
        <label className={styles.fieldRow}>
          <input
            type="checkbox"
            checked={draft.manualSubmit}
            onChange={(e) =>
              setDraft({ ...draft, manualSubmit: e.target.checked })
            }
          />
          <span>Don't auto-execute (let me edit before pressing Enter)</span>
        </label>
      </div>

      <footer className={styles.editorFoot}>
        {onDelete && (
          <button
            className={styles.deleteBtn}
            onClick={onDelete}
            type="button"
          >
            Delete
          </button>
        )}
        <span className={styles.flex} />
        <button
          className={styles.cancelBtn}
          onClick={onCancel}
          type="button"
        >
          Cancel
        </button>
        <button
          className={styles.primaryBtn}
          onClick={onSave}
          disabled={!canSave}
          type="button"
        >
          {mode === "new" ? "Create" : "Save"}
        </button>
      </footer>
    </div>
  );
}
