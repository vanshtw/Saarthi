import { useEffect, useMemo, useRef, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import * as workspaces from "@/lib/workspaces";
import { PROFILES, getProfile, type Profile } from "@/lib/profiles";
import styles from "./styles.module.css";

interface Props {
  onClose: () => void;
  onOpen: (cwd: string, profileId?: string) => void;
}

export default function WorkspacesOverlay({ onClose, onOpen }: Props) {
  const [tick, setTick] = useState(0);
  const [q, setQ] = useState("");

  const pinned = useMemo(() => workspaces.listPinned(), [tick]);
  const recents = useMemo(() => workspaces.listRecents(), [tick]);

  const filtered = useMemo(() => {
    const lower = q.trim().toLowerCase();
    const matches = (e: workspaces.WorkspaceEntry) =>
      !lower ||
      (e.name?.toLowerCase().includes(lower) ?? false) ||
      e.path.toLowerCase().includes(lower) ||
      workspaces.folderName(e.path).toLowerCase().includes(lower);
    return {
      pinned: pinned.filter(matches),
      recents: recents.filter(matches),
    };
  }, [pinned, recents, q]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        onClose();
      } else if (
        (e.ctrlKey || e.metaKey) &&
        (e.key === "o" || e.key === "O")
      ) {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [onClose]);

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
            <div className={styles.title}>Workspaces</div>
            <div className={styles.subtitle}>
              spawn a pane in a known project folder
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
            placeholder="filter by name or path…"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            autoFocus
          />
        </div>

        <div className={styles.body}>
          {filtered.pinned.length === 0 && filtered.recents.length === 0 && (
            <div className={styles.empty}>
              {pinned.length === 0 && recents.length === 0
                ? "no workspaces yet — open a pane in a folder and it'll appear here"
                : `no workspace matches "${q}"`}
            </div>
          )}

          {filtered.pinned.length > 0 && (
            <section className={styles.section}>
              <div className={styles.sectionLabel}>
                pinned ({filtered.pinned.length})
              </div>
              <div className={styles.list}>
                {filtered.pinned.map((e) => (
                  <Row
                    key={e.path}
                    entry={e}
                    isPinned
                    onOpen={(profileId) => {
                      onOpen(e.path, profileId);
                      onClose();
                    }}
                    onPinToggle={() => {
                      workspaces.unpin(e.path);
                      setTick((t) => t + 1);
                    }}
                    onRename={(name) => {
                      workspaces.rename(e.path, name);
                      setTick((t) => t + 1);
                    }}
                    onSetDefaultProfile={(profileId) => {
                      workspaces.setDefaultProfile(e.path, profileId);
                      setTick((t) => t + 1);
                    }}
                  />
                ))}
              </div>
            </section>
          )}

          {filtered.recents.length > 0 && (
            <section className={styles.section}>
              <div className={styles.sectionLabel}>
                recents ({filtered.recents.length})
                {recents.length > 0 && (
                  <button
                    className={styles.clearBtn}
                    onClick={() => {
                      workspaces.clearRecents();
                      setTick((t) => t + 1);
                    }}
                    type="button"
                  >
                    clear all
                  </button>
                )}
              </div>
              <div className={styles.list}>
                {filtered.recents.map((e) => (
                  <Row
                    key={e.path}
                    entry={e}
                    isPinned={false}
                    onOpen={(profileId) => {
                      onOpen(e.path, profileId);
                      onClose();
                    }}
                    onPinToggle={() => {
                      workspaces.pin(e.path);
                      setTick((t) => t + 1);
                    }}
                    onRemove={() => {
                      workspaces.removeRecent(e.path);
                      setTick((t) => t + 1);
                    }}
                    onRename={(name) => {
                      workspaces.rename(e.path, name);
                      setTick((t) => t + 1);
                    }}
                    onSetDefaultProfile={(profileId) => {
                      workspaces.setDefaultProfile(e.path, profileId);
                      setTick((t) => t + 1);
                    }}
                  />
                ))}
              </div>
            </section>
          )}
        </div>

        <footer className={styles.foot}>
          <kbd>↵</kbd>
          <span>open</span>
          <span className={styles.sep}>·</span>
          <kbd>Esc</kbd>
          <span>close</span>
          <span className={styles.flex} />
          <span className={styles.muted}>
            opens a new pane in the chosen folder
          </span>
        </footer>
      </motion.div>
    </motion.div>
  );
}

function Row({
  entry,
  isPinned,
  onOpen,
  onPinToggle,
  onRemove,
  onRename,
  onSetDefaultProfile,
}: {
  entry: workspaces.WorkspaceEntry;
  isPinned: boolean;
  onOpen: (profileId?: string) => void;
  onPinToggle: () => void;
  onRemove?: () => void;
  onRename: (name: string) => void;
  onSetDefaultProfile: (profileId: string | null) => void;
}) {
  const [renaming, setRenaming] = useState(false);
  const [draft, setDraft] = useState(entry.name ?? "");
  const [pickerOpen, setPickerOpen] = useState(false);
  const pickerRef = useRef<HTMLDivElement>(null);

  const displayName =
    entry.name?.trim() || workspaces.folderName(entry.path);

  const defaultProfile = entry.defaultProfileId
    ? getProfile(entry.defaultProfileId)
    : null;

  // Close picker on outside click
  useEffect(() => {
    if (!pickerOpen) return;
    const onDocClick = (e: MouseEvent) => {
      if (
        pickerRef.current &&
        !pickerRef.current.contains(e.target as Node)
      ) {
        setPickerOpen(false);
      }
    };
    document.addEventListener("mousedown", onDocClick);
    return () => document.removeEventListener("mousedown", onDocClick);
  }, [pickerOpen]);

  if (renaming) {
    return (
      <div className={styles.row}>
        <input
          className={styles.renameInput}
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          autoFocus
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              onRename(draft);
              setRenaming(false);
            } else if (e.key === "Escape") {
              setRenaming(false);
            }
          }}
          onBlur={() => {
            onRename(draft);
            setRenaming(false);
          }}
        />
      </div>
    );
  }

  return (
    <div className={styles.row}>
      <button
        className={styles.rowMain}
        onClick={() => onOpen(entry.defaultProfileId)}
        type="button"
        title={
          defaultProfile
            ? `Open ${defaultProfile.label} in this folder`
            : "Open default shell in this folder"
        }
      >
        <div className={styles.rowName}>
          {isPinned && <span className={styles.pinIcon}>★</span>}
          {displayName}
          {defaultProfile && (
            <span
              className={styles.profileBadge}
              style={{
                ["--badge-accent" as string]: defaultProfile.color,
              }}
              title={`Default profile: ${defaultProfile.label}`}
            >
              <span className={styles.profileBadgeGlyph}>
                {defaultProfile.glyph}
              </span>
              {defaultProfile.shortLabel}
            </span>
          )}
        </div>
        <div className={styles.rowPath}>{entry.path}</div>
        <div className={styles.rowMeta}>
          <span>visits: {entry.visits}</span>
          <span className={styles.sep}>·</span>
          <span>{formatRelative(entry.lastAccessedAt)}</span>
        </div>
      </button>
      <div className={styles.rowActions}>
        <div className={styles.pickerWrap} ref={pickerRef}>
          <button
            className={`${styles.actionBtn} ${
              defaultProfile ? styles.actionBtnAccent : ""
            }`}
            onClick={(e) => {
              e.stopPropagation();
              setPickerOpen((v) => !v);
            }}
            type="button"
            title="Default profile (what opens on click)"
          >
            ⇲
          </button>
          <AnimatePresence>
            {pickerOpen && (
              <ProfilePopover
                currentId={entry.defaultProfileId ?? null}
                onPick={(id) => {
                  onSetDefaultProfile(id);
                  setPickerOpen(false);
                }}
              />
            )}
          </AnimatePresence>
        </div>
        <button
          className={styles.actionBtn}
          onClick={(e) => {
            e.stopPropagation();
            setDraft(entry.name ?? "");
            setRenaming(true);
          }}
          type="button"
          title="Rename"
        >
          ✎
        </button>
        <button
          className={styles.actionBtn}
          onClick={(e) => {
            e.stopPropagation();
            onPinToggle();
          }}
          type="button"
          title={isPinned ? "Unpin" : "Pin to top"}
        >
          {isPinned ? "★" : "☆"}
        </button>
        {onRemove && (
          <button
            className={`${styles.actionBtn} ${styles.actionBtnDanger}`}
            onClick={(e) => {
              e.stopPropagation();
              onRemove();
            }}
            type="button"
            title="Remove from recents"
          >
            ✕
          </button>
        )}
      </div>
    </div>
  );
}

function ProfilePopover({
  currentId,
  onPick,
}: {
  currentId: string | null;
  onPick: (id: string | null) => void;
}) {
  // Group profiles by their group field, agents first
  const groups: Array<{ label: string; items: Profile[] }> = [
    {
      label: "agents",
      items: PROFILES.filter((p) => p.group === "agent"),
    },
    {
      label: "shells",
      items: PROFILES.filter((p) => p.group === "shell"),
    },
    {
      label: "parallel",
      items: PROFILES.filter((p) => p.group === "parallel"),
    },
  ];

  return (
    <motion.div
      className={styles.popover}
      initial={{ opacity: 0, y: -4, scale: 0.96 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      exit={{ opacity: 0, y: -4, scale: 0.96 }}
      transition={{ duration: 0.14, ease: [0.16, 1, 0.3, 1] }}
    >
      <div className={styles.popoverHead}>open this workspace with…</div>
      <button
        className={`${styles.popoverItem} ${
          !currentId ? styles.popoverItemActive : ""
        }`}
        onClick={() => onPick(null)}
        type="button"
      >
        <span className={styles.popoverGlyph}>○</span>
        <span>default shell</span>
        {!currentId && <span className={styles.popoverCheck}>✓</span>}
      </button>
      {groups.map((g) => (
        <div key={g.label}>
          <div className={styles.popoverGroup}>{g.label}</div>
          {g.items.map((p) => {
            const isActive = currentId === p.id;
            return (
              <button
                key={p.id}
                className={`${styles.popoverItem} ${
                  isActive ? styles.popoverItemActive : ""
                }`}
                style={{ ["--popover-accent" as string]: p.color }}
                onClick={() => onPick(p.id)}
                type="button"
              >
                <span className={styles.popoverGlyph}>{p.glyph}</span>
                <span>{p.label}</span>
                {isActive && <span className={styles.popoverCheck}>✓</span>}
              </button>
            );
          })}
        </div>
      ))}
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
