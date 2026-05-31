import { useCallback, useEffect, useMemo, useState } from "react";
import { motion } from "framer-motion";
import * as templates from "@/lib/templates";
import { getProfile } from "@/lib/profiles";
import { folderName } from "@/lib/workspaces";
import { toast } from "@/lib/toast";
import styles from "./styles.module.css";

interface Props {
  onClose: () => void;
  /** Active pane's cwd — drives {{workspace}} substitution. */
  activeWorkspace: string | null;
  /** Apply a template by id; App handles the actual pane spawning. */
  onApply: (id: string) => void;
}

export default function TemplatesOverlay({
  onClose,
  activeWorkspace,
  onApply,
}: Props) {
  const [tick, setTick] = useState(0);
  const [search, setSearch] = useState("");
  const [selectedId, setSelectedId] = useState<string | null>(null);

  const all = useMemo(() => templates.list(), [tick]);

  useEffect(() => {
    return templates.subscribe(() => setTick((t) => t + 1));
  }, []);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return all;
    return all.filter(
      (t) =>
        t.name.toLowerCase().includes(q) ||
        t.description.toLowerCase().includes(q)
    );
  }, [all, search]);

  useEffect(() => {
    if (selectedId && filtered.some((t) => t.id === selectedId)) return;
    setSelectedId(filtered[0]?.id ?? null);
  }, [filtered, selectedId]);

  const selected = useMemo(
    () => filtered.find((t) => t.id === selectedId) ?? null,
    [filtered, selectedId]
  );

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        onClose();
        return;
      }
      if (e.key === "Enter" && selected) {
        e.preventDefault();
        onApply(selected.id);
        onClose();
      }
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [selected, onApply, onClose]);

  const handleDelete = useCallback(() => {
    if (!selected || selected.builtin) return;
    const ok = templates.remove(selected.id);
    if (ok) {
      toast.info("template removed", selected.name);
    }
  }, [selected]);

  const workspaceLabel = activeWorkspace
    ? folderName(activeWorkspace)
    : null;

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
            <div className={styles.title}>Templates</div>
            <div className={styles.subtitle}>
              {workspaceLabel
                ? `apply into · ${workspaceLabel}`
                : "no workspace · {{workspace}} won't substitute"}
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
            className={styles.search}
            placeholder="filter templates…"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            autoFocus
          />
        </div>

        <div className={styles.bodyRow}>
          <aside className={styles.list}>
            {filtered.length === 0 ? (
              <div className={styles.empty}>no templates match "{search}"</div>
            ) : (
              filtered.map((t) => {
                const isSel = t.id === selectedId;
                return (
                  <button
                    key={t.id}
                    className={`${styles.item} ${
                      isSel ? styles.itemSelected : ""
                    }`}
                    style={{
                      ["--item-accent" as string]: t.accent ?? "var(--saffron)",
                    }}
                    onClick={() => setSelectedId(t.id)}
                    type="button"
                  >
                    <div className={styles.itemHead}>
                      <span className={styles.itemGlyph}>
                        {t.glyph ?? "◇"}
                      </span>
                      <span className={styles.itemName}>{t.name}</span>
                      {t.builtin && (
                        <span className={styles.itemBadge}>built-in</span>
                      )}
                    </div>
                    {t.description && (
                      <div className={styles.itemDesc}>{t.description}</div>
                    )}
                    <div className={styles.itemSlots}>
                      {t.slots.length} pane
                      {t.slots.length === 1 ? "" : "s"}
                    </div>
                  </button>
                );
              })
            )}
          </aside>

          <main className={styles.preview}>
            {!selected ? (
              <div className={styles.previewEmpty}>
                pick a template on the left
              </div>
            ) : (
              <>
                <div className={styles.previewHead}>
                  <div>
                    <div className={styles.previewName}>
                      {selected.glyph} {selected.name}
                    </div>
                    {selected.description && (
                      <div className={styles.previewDesc}>
                        {selected.description}
                      </div>
                    )}
                  </div>
                  <div className={styles.previewActions}>
                    {!selected.builtin && (
                      <button
                        className={`${styles.actionBtn} ${styles.actionBtnDanger}`}
                        onClick={handleDelete}
                        type="button"
                      >
                        delete
                      </button>
                    )}
                    <button
                      className={styles.primaryBtn}
                      onClick={() => {
                        onApply(selected.id);
                        onClose();
                      }}
                      type="button"
                    >
                      apply ↵
                    </button>
                  </div>
                </div>

                <div className={styles.slotList}>
                  <div className={styles.slotLabel}>
                    panes to spawn ({selected.slots.length})
                  </div>
                  {selected.slots.map((slot, i) => {
                    const profile = getProfile(slot.profileId);
                    const cwd = slot.cwd ?? "";
                    const resolvedCwd =
                      cwd && cwd.includes("{{workspace}}")
                        ? cwd.replace(
                            /\{\{workspace\}\}/g,
                            activeWorkspace ?? "(no workspace)"
                          )
                        : cwd;
                    return (
                      <div key={i} className={styles.slot}>
                        <span
                          className={styles.slotGlyph}
                          style={
                            profile?.color
                              ? {
                                  ["--slot-accent" as string]:
                                    profile.color,
                                }
                              : undefined
                          }
                        >
                          {profile?.glyph ?? "?"}
                        </span>
                        <div className={styles.slotBody}>
                          <div className={styles.slotName}>
                            {profile?.label ?? slot.profileId}
                          </div>
                          {(resolvedCwd || slot.url) && (
                            <div className={styles.slotMeta}>
                              {slot.url ? (
                                <span>url · {slot.url}</span>
                              ) : (
                                <span>cwd · {resolvedCwd}</span>
                              )}
                            </div>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>

                <div className={styles.previewFoot}>
                  apply spawns these panes in sequence — existing panes stay
                  open
                </div>
              </>
            )}
          </main>
        </div>

        <footer className={styles.foot}>
          <kbd>↵</kbd>
          <span>apply selected</span>
          <span className={styles.sep}>·</span>
          <kbd>Esc</kbd>
          <span>close</span>
          <span className={styles.flex} />
          <span className={styles.muted}>
            {all.length} template{all.length === 1 ? "" : "s"}
          </span>
        </footer>
      </motion.div>
    </motion.div>
  );
}
