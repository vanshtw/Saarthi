import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { motion } from "framer-motion";
import * as notes from "@/lib/notes";
import { folderName } from "@/lib/workspaces";
import { copyToClipboard } from "@/lib/exporter";
import { toast } from "@/lib/toast";
import styles from "./styles.module.css";

interface Props {
  onClose: () => void;
  /** cwd of the active pane — drives the workspace tab. */
  activeWorkspacePath: string | null;
}

type Scope = "workspace" | "all" | "scratch";

export default function NotesOverlay({
  onClose,
  activeWorkspacePath,
}: Props) {
  const [tick, setTick] = useState(0);
  const all = useMemo(() => notes.list(), [tick]);

  // If we have a workspace, default to its notes; otherwise scratch.
  const [scope, setScope] = useState<Scope>(() =>
    activeWorkspacePath ? "workspace" : "scratch"
  );
  const [search, setSearch] = useState("");
  const [selectedId, setSelectedId] = useState<string | null>(null);

  useEffect(() => {
    return notes.subscribe(() => setTick((t) => t + 1));
  }, []);

  const filtered = useMemo(() => {
    const scoped = notes.filterByWorkspace(all, activeWorkspacePath, scope);
    const q = search.trim().toLowerCase();
    const matched = q
      ? scoped.filter(
          (n) =>
            n.title.toLowerCase().includes(q) ||
            n.body.toLowerCase().includes(q)
        )
      : scoped;
    return notes.sortNotes(matched);
  }, [all, scope, activeWorkspacePath, search]);

  // Auto-select the first note when the filtered list changes, unless
  // the current selection is still in view.
  useEffect(() => {
    if (selectedId && filtered.some((n) => n.id === selectedId)) return;
    setSelectedId(filtered[0]?.id ?? null);
  }, [filtered, selectedId]);

  const selected = useMemo(
    () => filtered.find((n) => n.id === selectedId) ?? null,
    [filtered, selectedId]
  );

  // Local draft buffer for the editor — avoids re-rendering the entire
  // app on every keystroke. Synced to disk via debounced effect.
  const [draftBody, setDraftBody] = useState(selected?.body ?? "");
  const [draftTitle, setDraftTitle] = useState(selected?.title ?? "");
  const draftRef = useRef({ id: selected?.id ?? null });

  // When the selected note changes, snap drafts to the new note.
  useEffect(() => {
    if (selected?.id !== draftRef.current.id) {
      draftRef.current.id = selected?.id ?? null;
      setDraftBody(selected?.body ?? "");
      setDraftTitle(selected?.title ?? "");
    }
  }, [selected]);

  // Debounced auto-save: 600ms after last keystroke flushes to storage.
  useEffect(() => {
    if (!selected) return;
    const id = selected.id;
    if (draftRef.current.id !== id) return; // mid-snap, skip
    const t = setTimeout(() => {
      const cur = notes.get(id);
      if (!cur) return;
      const titleChanged = draftTitle.trim() && cur.title !== draftTitle;
      const bodyChanged = cur.body !== draftBody;
      if (titleChanged || bodyChanged) {
        notes.update(id, {
          title: titleChanged ? draftTitle : undefined,
          body: bodyChanged ? draftBody : undefined,
        });
      }
    }, 600);
    return () => clearTimeout(t);
  }, [draftBody, draftTitle, selected]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        onClose();
        return;
      }
      if (
        (e.ctrlKey || e.metaKey) &&
        (e.key === "b" || e.key === "B")
      ) {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [onClose]);

  const handleNew = useCallback(() => {
    const ws = scope === "scratch" ? null : activeWorkspacePath;
    const note = notes.create({ workspacePath: ws });
    setSelectedId(note.id);
  }, [scope, activeWorkspacePath]);

  const handleDelete = useCallback(() => {
    if (!selected) return;
    notes.remove(selected.id);
  }, [selected]);

  const handlePin = useCallback(() => {
    if (!selected) return;
    notes.togglePin(selected.id);
  }, [selected]);

  const handleCopy = useCallback(async () => {
    if (!selected) return;
    const ok = await copyToClipboard(draftBody);
    if (ok) toast.success("note copied");
    else toast.error("copy failed");
  }, [selected, draftBody]);

  const handleScopeChange = useCallback((next: Scope) => {
    setScope(next);
    setSelectedId(null); // re-select first of new filter
  }, []);

  const workspaceLabel = activeWorkspacePath
    ? folderName(activeWorkspacePath)
    : null;

  const wc = useMemo(() => notes.wordCount(draftBody), [draftBody]);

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
            <div className={styles.title}>Notes</div>
            <div className={styles.subtitle}>
              {workspaceLabel
                ? `${all.length} total · workspace: ${workspaceLabel}`
                : `${all.length} total · no active workspace`}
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

        <div className={styles.bodyRow}>
          <aside className={styles.sidebar}>
            <div className={styles.scopeRow}>
              {workspaceLabel && (
                <button
                  className={`${styles.scopeBtn} ${
                    scope === "workspace" ? styles.scopeBtnActive : ""
                  }`}
                  onClick={() => handleScopeChange("workspace")}
                  type="button"
                >
                  ★ {workspaceLabel}
                </button>
              )}
              <button
                className={`${styles.scopeBtn} ${
                  scope === "all" ? styles.scopeBtnActive : ""
                }`}
                onClick={() => handleScopeChange("all")}
                type="button"
              >
                all
              </button>
              <button
                className={`${styles.scopeBtn} ${
                  scope === "scratch" ? styles.scopeBtnActive : ""
                }`}
                onClick={() => handleScopeChange("scratch")}
                type="button"
              >
                scratch
              </button>
            </div>

            <div className={styles.searchRow}>
              <input
                className={styles.search}
                placeholder="filter…"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
              <button
                className={styles.newBtn}
                onClick={handleNew}
                type="button"
                title="New note"
              >
                + new
              </button>
            </div>

            <div className={styles.list}>
              {filtered.length === 0 ? (
                <div className={styles.listEmpty}>
                  {all.length === 0
                    ? "no notes yet — click + new to start"
                    : "no notes in this view"}
                </div>
              ) : (
                filtered.map((n) => {
                  const isSel = n.id === selectedId;
                  return (
                    <button
                      key={n.id}
                      className={`${styles.item} ${
                        isSel ? styles.itemSelected : ""
                      }`}
                      onClick={() => setSelectedId(n.id)}
                      type="button"
                    >
                      <div className={styles.itemTitle}>
                        {n.pinned && (
                          <span className={styles.pinDot} title="pinned">
                            ★
                          </span>
                        )}
                        {n.title || "untitled"}
                      </div>
                      <div className={styles.itemMeta}>
                        {n.workspacePath && (
                          <span
                            className={styles.itemWorkspace}
                            title={n.workspacePath}
                          >
                            {folderName(n.workspacePath)}
                          </span>
                        )}
                        <span>{formatRelative(n.updatedAt)}</span>
                      </div>
                      {n.body && (
                        <div className={styles.itemPreview}>
                          {n.body.slice(0, 80).trim()}
                          {n.body.length > 80 ? "…" : ""}
                        </div>
                      )}
                    </button>
                  );
                })
              )}
            </div>
          </aside>

          <main className={styles.editor}>
            {!selected ? (
              <div className={styles.editorEmpty}>
                <div className={styles.editorEmptyGlyph}>✎</div>
                <div className={styles.editorEmptyTitle}>
                  no note selected
                </div>
                <div className={styles.editorEmptyHint}>
                  pick one on the left or hit "+ new" to start
                </div>
              </div>
            ) : (
              <>
                <div className={styles.editorHead}>
                  <input
                    className={styles.titleInput}
                    value={draftTitle}
                    onChange={(e) => setDraftTitle(e.target.value)}
                    placeholder="title"
                  />
                  <div className={styles.editorActions}>
                    <button
                      className={styles.iconBtn}
                      onClick={handlePin}
                      type="button"
                      title={selected.pinned ? "Unpin" : "Pin to top"}
                    >
                      {selected.pinned ? "★" : "☆"}
                    </button>
                    <button
                      className={styles.iconBtn}
                      onClick={handleCopy}
                      type="button"
                      title="Copy note body"
                    >
                      ⎘
                    </button>
                    <button
                      className={`${styles.iconBtn} ${styles.iconBtnDanger}`}
                      onClick={handleDelete}
                      type="button"
                      title="Delete note"
                    >
                      ✕
                    </button>
                  </div>
                </div>
                <textarea
                  className={styles.bodyArea}
                  value={draftBody}
                  onChange={(e) => setDraftBody(e.target.value)}
                  placeholder="write whatever — auto-saves while you type"
                />
                <div className={styles.editorMeta}>
                  <span>
                    {selected.workspacePath ? (
                      <>
                        ✦ tagged to{" "}
                        <code className={styles.path}>
                          {folderName(selected.workspacePath)}
                        </code>
                      </>
                    ) : (
                      "✦ scratch (no workspace)"
                    )}
                  </span>
                  <span className={styles.flex} />
                  <span className={styles.metaCounter}>
                    {wc} word{wc === 1 ? "" : "s"} ·{" "}
                    {draftBody.length} char
                    {draftBody.length === 1 ? "" : "s"}
                  </span>
                </div>
              </>
            )}
          </main>
        </div>

        <footer className={styles.foot}>
          <kbd>Esc</kbd>
          <span>close</span>
          <span className={styles.sep}>·</span>
          <kbd>Ctrl+B</kbd>
          <span>toggle</span>
          <span className={styles.flex} />
          <span className={styles.muted}>auto-saves on type</span>
        </footer>
      </motion.div>
    </motion.div>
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
