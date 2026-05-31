import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { motion } from "framer-motion";
import * as prompts from "@/lib/prompts";
import { findVars, VAR_HINTS } from "@/lib/promptVars";
import styles from "./styles.module.css";

interface Props {
  onClose: () => void;
  onInject: (body: string, promptId: string) => void;
  /** Whether an active agent pane exists — disables inject if not. */
  canInject: boolean;
  /** Display name of the inject target, for footer hint. */
  injectTargetLabel?: string;
}

type Mode = "browse" | "edit" | "new";

export default function PromptLibrary({
  onClose,
  onInject,
  canInject,
  injectTargetLabel,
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
  }>({ title: "", body: "", tags: "" });

  const searchRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLDivElement>(null);

  const all = useMemo(() => prompts.list(), [tick]);
  const filtered = useMemo(
    () => prompts.filterPrompts(all, q),
    [all, q]
  );

  useEffect(() => {
    if (mode === "browse") searchRef.current?.focus();
  }, [mode]);

  // Clamp selection
  useEffect(() => {
    if (sel >= filtered.length) {
      setSel(Math.max(0, filtered.length - 1));
    }
  }, [filtered.length, sel]);

  // Keep selected row visible
  useEffect(() => {
    const el = listRef.current?.querySelector<HTMLElement>(
      `[data-idx="${sel}"]`
    );
    el?.scrollIntoView({ block: "nearest" });
  }, [sel]);

  const current = filtered[sel];

  const injectCurrent = useCallback(() => {
    if (!current || !canInject) return;
    prompts.markUsed(current.id);
    onInject(current.body, current.id);
    setTick((t) => t + 1);
  }, [current, canInject, onInject]);

  const startNew = useCallback(() => {
    setDraft({ title: "", body: "", tags: "" });
    setMode("new");
  }, []);

  const startEdit = useCallback(() => {
    if (!current) return;
    setDraft({
      id: current.id,
      title: current.title,
      body: current.body,
      tags: (current.tags ?? []).join(", "),
    });
    setMode("edit");
  }, [current]);

  const removeCurrent = useCallback(() => {
    if (!current) return;
    if (current.builtin) return;
    const ok = prompts.remove(current.id);
    if (ok) setTick((t) => t + 1);
  }, [current]);

  const saveDraft = useCallback(() => {
    const t = draft.title.trim();
    if (!t) return;
    const tags = draft.tags
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);
    if (draft.id) {
      prompts.update(draft.id, { title: t, body: draft.body, tags });
    } else {
      prompts.create({ title: t, body: draft.body, tags });
    }
    setTick((t2) => t2 + 1);
    setMode("browse");
  }, [draft]);

  // Global keyboard handlers
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        if (mode !== "browse") {
          setMode("browse");
        } else {
          onClose();
        }
        return;
      }
      if (mode !== "browse") return;
      if (
        (e.ctrlKey || e.metaKey) &&
        (e.key === "p" || e.key === "P")
      ) {
        // toggle off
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
        injectCurrent();
        onClose();
      }
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [mode, filtered, sel, injectCurrent, onClose, startNew]);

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
              <span className={styles.searchGlyph}>✎</span>
              <input
                ref={searchRef}
                className={styles.search}
                placeholder="search prompts by title, tag, body…"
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
                title="New prompt (Ctrl+N)"
              >
                + new
              </button>
            </div>

            <div className={styles.bodyRow}>
              <div className={styles.list} ref={listRef}>
                {filtered.length === 0 && (
                  <div className={styles.empty}>
                    no prompt matches "{q}"
                  </div>
                )}
                {filtered.map((p, i) => {
                  const isSel = i === sel;
                  return (
                    <button
                      key={p.id}
                      data-idx={i}
                      className={`${styles.item} ${
                        isSel ? styles.itemSelected : ""
                      }`}
                      onMouseEnter={() => setSel(i)}
                      onClick={() => {
                        if (isSel) {
                          injectCurrent();
                          onClose();
                        } else {
                          setSel(i);
                        }
                      }}
                      type="button"
                    >
                      <div className={styles.itemTitle}>
                        {p.title}
                        {p.builtin && (
                          <span className={styles.itemBadge}>built-in</span>
                        )}
                      </div>
                      <div className={styles.itemPreview}>
                        {p.body.slice(0, 120)}
                        {p.body.length > 120 ? "…" : ""}
                      </div>
                      {p.tags && p.tags.length > 0 && (
                        <div className={styles.itemTags}>
                          {p.tags.map((t) => (
                            <span key={t} className={styles.tag}>
                              {t}
                            </span>
                          ))}
                        </div>
                      )}
                    </button>
                  );
                })}
              </div>

              <div className={styles.preview}>
                {current ? (
                  <>
                    <div className={styles.previewHead}>
                      <div className={styles.previewTitle}>
                        {current.title}
                      </div>
                      <div className={styles.previewActions}>
                        <button
                          className={styles.actionBtn}
                          onClick={startEdit}
                          type="button"
                          title="Edit this prompt"
                        >
                          edit
                        </button>
                        {!current.builtin && (
                          <button
                            className={`${styles.actionBtn} ${styles.actionBtnDanger}`}
                            onClick={removeCurrent}
                            type="button"
                            title="Delete this prompt"
                          >
                            delete
                          </button>
                        )}
                      </div>
                    </div>
                    {current.tags && current.tags.length > 0 && (
                      <div className={styles.previewTags}>
                        {current.tags.map((t) => (
                          <span key={t} className={styles.tag}>
                            {t}
                          </span>
                        ))}
                      </div>
                    )}
                    <PromptVarHints body={current.body} />
                    <pre className={styles.previewBody}>{current.body}</pre>
                    {current.usageCount ? (
                      <div className={styles.previewMeta}>
                        used {current.usageCount}× ·{" "}
                        {current.lastUsedAt
                          ? formatRelative(current.lastUsedAt)
                          : "never"}
                      </div>
                    ) : (
                      <div className={styles.previewMeta}>not used yet</div>
                    )}
                  </>
                ) : (
                  <div className={styles.previewEmpty}>
                    no prompt selected
                  </div>
                )}
              </div>
            </div>

            <footer className={styles.foot}>
              <kbd>↑↓</kbd>
              <span>navigate</span>
              <span className={styles.sep}>·</span>
              <kbd>↵</kbd>
              <span>{canInject ? `inject → ${injectTargetLabel ?? "active"}` : "no active pane"}</span>
              <span className={styles.sep}>·</span>
              <kbd>Ctrl+N</kbd>
              <span>new</span>
              <span className={styles.flex} />
              <span className={styles.muted}>
                {all.length} prompt{all.length === 1 ? "" : "s"} saved
              </span>
            </footer>
          </>
        ) : (
          <PromptEditor
            mode={mode}
            draft={draft}
            setDraft={setDraft}
            onSave={saveDraft}
            onCancel={() => setMode("browse")}
          />
        )}
      </motion.div>
    </motion.div>
  );
}

function PromptEditor({
  mode,
  draft,
  setDraft,
  onSave,
  onCancel,
}: {
  mode: Mode;
  draft: { id?: string; title: string; body: string; tags: string };
  setDraft: (
    d: { id?: string; title: string; body: string; tags: string }
  ) => void;
  onSave: () => void;
  onCancel: () => void;
}) {
  const titleRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    titleRef.current?.focus();
  }, []);

  const canSave = draft.title.trim().length > 0;

  return (
    <div className={styles.editor}>
      <header className={styles.editorHead}>
        <div className={styles.editorTitle}>
          {mode === "new" ? "New prompt" : "Edit prompt"}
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
            onChange={(e) =>
              setDraft({ ...draft, title: e.target.value })
            }
            placeholder="e.g. Refactor for readability"
            onKeyDown={(e) => {
              if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) {
                e.preventDefault();
                if (canSave) onSave();
              }
            }}
          />
        </label>

        <label className={styles.field}>
          <span className={styles.fieldLabel}>
            Body — what gets sent to the agent
          </span>
          <textarea
            className={styles.textarea}
            value={draft.body}
            onChange={(e) =>
              setDraft({ ...draft, body: e.target.value })
            }
            placeholder="The prompt text. Multi-line is fine."
            rows={8}
            onKeyDown={(e) => {
              if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) {
                e.preventDefault();
                if (canSave) onSave();
              }
            }}
          />
        </label>

        <label className={styles.field}>
          <span className={styles.fieldLabel}>
            Tags — comma-separated
          </span>
          <input
            className={styles.input}
            value={draft.tags}
            onChange={(e) =>
              setDraft({ ...draft, tags: e.target.value })
            }
            placeholder="refactor, code-review, ..."
          />
        </label>
      </div>

      <footer className={styles.editorFoot}>
        <kbd>Esc</kbd>
        <span>cancel</span>
        <span className={styles.sep}>·</span>
        <kbd>Ctrl+↵</kbd>
        <span>save</span>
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

function PromptVarHints({ body }: { body: string }) {
  const vars = findVars(body);
  if (vars.length === 0) return null;
  return (
    <div className={styles.varHints}>
      <span className={styles.varHintsLabel}>uses</span>
      {vars.map((v) => (
        <span
          key={v}
          className={styles.varHintChip}
          title={VAR_HINTS[v]}
        >
          {`{{${v}}}`}
        </span>
      ))}
    </div>
  );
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
