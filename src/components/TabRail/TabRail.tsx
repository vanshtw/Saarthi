import { useEffect, useRef, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { type Pane, effectiveTitle } from "@/lib/panes";
import { type Profile } from "@/lib/profiles";
import { getAgent } from "@/lib/agents";
import HeroLogo from "@/components/HeroLogo/HeroLogo";
import ProfilePicker from "@/components/ProfilePicker/ProfilePicker";
import styles from "./styles.module.css";

interface Props {
  panes: Pane[];
  activeId: string;
  secondaryId: string | null;
  renamingId: string | null;
  broadcastIds: Set<string>;
  onSelect: (id: string) => void;
  onClose: (id: string) => void;
  onNew: (profile: Profile) => void;
  onRename: (id: string, title: string) => void;
  onStartRename: (id: string) => void;
  onCancelRename: () => void;
  onToggleBroadcast: (id: string) => void;
  onOpenLauncher: () => void;
}

export default function TabRail({
  panes,
  activeId,
  secondaryId,
  renamingId,
  broadcastIds,
  onSelect,
  onClose,
  onNew,
  onRename,
  onStartRename,
  onCancelRename,
  onToggleBroadcast,
  onOpenLauncher,
}: Props) {
  const [pickerOpen, setPickerOpen] = useState(false);

  const handlePick = (profile: Profile) => {
    setPickerOpen(false);
    onNew(profile);
  };

  return (
    <aside className={styles.rail}>
      <div className={styles.brandSlot}>
        <HeroLogo
          size={36}
          className={styles.brandMark}
          title="Saarthi — Krishna at Kurukshetra"
        />
      </div>

      <button
        className={styles.launcherBtn}
        onClick={onOpenLauncher}
        type="button"
        title="Launcher (Ctrl+J) — workspaces, agents, every feature"
      >
        <span className={styles.launcherGlyph}>◉</span>
        <span className={styles.launcherLabel}>open</span>
      </button>

      <div className={styles.divider} />

      <div className={styles.tabs}>
        <AnimatePresence initial={false}>
          {panes.map((p) => (
            <TabButton
              key={p.id}
              pane={p}
              active={p.id === activeId}
              secondary={p.id === secondaryId}
              broadcastTarget={broadcastIds.has(p.id)}
              canClose={panes.length > 1}
              renaming={p.id === renamingId}
              onSelect={() => onSelect(p.id)}
              onClose={() => onClose(p.id)}
              onStartRename={() => onStartRename(p.id)}
              onCommitRename={(t) => onRename(p.id, t)}
              onCancelRename={onCancelRename}
              onToggleBroadcast={() => onToggleBroadcast(p.id)}
            />
          ))}
        </AnimatePresence>
      </div>

      <div className={styles.newWrap}>
        <button
          className={styles.newBtn}
          onClick={() => setPickerOpen((v) => !v)}
          title="New pane (Ctrl+T)"
          type="button"
        >
          +
        </button>
        <AnimatePresence>
          {pickerOpen && (
            <ProfilePicker
              onPick={handlePick}
              onClose={() => setPickerOpen(false)}
            />
          )}
        </AnimatePresence>
      </div>
    </aside>
  );
}

function TabButton({
  pane,
  active,
  secondary,
  broadcastTarget,
  canClose,
  renaming,
  onSelect,
  onClose,
  onStartRename,
  onCommitRename,
  onCancelRename,
  onToggleBroadcast,
}: {
  pane: Pane;
  active: boolean;
  secondary: boolean;
  broadcastTarget: boolean;
  canClose: boolean;
  renaming: boolean;
  onSelect: () => void;
  onClose: () => void;
  onStartRename: () => void;
  onCommitRename: (title: string) => void;
  onCancelRename: () => void;
  onToggleBroadcast: () => void;
}) {
  const agent = pane.agent ? getAgent(pane.agent) : null;
  const accent = agent?.color ?? "var(--saffron)";
  const glyph = agent?.iconGlyph ?? "▤";
  const baseLabel = pane.customTitle?.trim() || agent?.shortName || pane.title;
  const label = baseLabel;
  const isParallel = Boolean(pane.worktreePath);

  const [draft, setDraft] = useState(label);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (renaming) {
      setDraft(label);
      // focus + select on mount
      requestAnimationFrame(() => {
        inputRef.current?.focus();
        inputRef.current?.select();
      });
    }
  }, [renaming, label]);

  const canBroadcast = Boolean(pane.agent);
  const tooltip = [
    effectiveTitle(pane),
    agent?.displayName,
    pane.worktreeBranch ? `branch ${pane.worktreeBranch}` : null,
    pane.cwd ? `cwd ${pane.cwd}` : null,
    pane.kind !== "terminal" ? `pane: ${pane.kind}` : null,
    canBroadcast ? "shift+click to add to broadcast" : null,
    broadcastTarget ? "broadcast target (Ctrl+Shift+L)" : null,
  ]
    .filter(Boolean)
    .join("\n");

  const handleClick = (e: React.MouseEvent) => {
    if (e.shiftKey && canBroadcast) {
      e.preventDefault();
      e.stopPropagation();
      onToggleBroadcast();
      return;
    }
    onSelect();
  };

  return (
    <motion.div
      className={`${styles.tab} ${active ? styles.tabActive : ""} ${
        secondary ? styles.tabSecondary : ""
      } ${pane.unread > 0 ? styles.tabUnread : ""} ${
        broadcastTarget ? styles.tabBroadcast : ""
      }`}
      style={{ ["--tab-accent" as string]: accent }}
      initial={{ opacity: 0, x: -12 }}
      animate={{ opacity: 1, x: 0 }}
      exit={{ opacity: 0, x: -12 }}
      transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
      onClick={handleClick}
      onDoubleClick={(e) => {
        e.stopPropagation();
        onStartRename();
      }}
      title={tooltip}
    >
      <div className={styles.tabGlyph}>{glyph}</div>
      {renaming ? (
        <input
          ref={inputRef}
          className={styles.tabRenameInput}
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onClick={(e) => e.stopPropagation()}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              onCommitRename(draft.trim());
            } else if (e.key === "Escape") {
              e.preventDefault();
              onCancelRename();
            }
          }}
          onBlur={() => onCommitRename(draft.trim())}
        />
      ) : (
        <div className={styles.tabLabel}>{shortTitle(label)}</div>
      )}
      {isParallel && (
        <span className={styles.worktreeMark} title="isolated git worktree">
          🌿
        </span>
      )}
      {broadcastTarget && (
        <span
          className={styles.broadcastDot}
          title="broadcast target — Ctrl+Shift+L sends here"
        />
      )}
      {secondary && (
        <span
          className={styles.splitMark}
          title="in split view (secondary slot)"
        >
          ⫼
        </span>
      )}
      {pane.unread > 0 && !renaming && (
        <span className={styles.tabBadge}>{pane.unread}</span>
      )}
      {canClose && active && !renaming && (
        <button
          className={styles.tabClose}
          onClick={(e) => {
            e.stopPropagation();
            onClose();
          }}
          title="Close pane (Ctrl+W)"
          type="button"
        >
          ×
        </button>
      )}
    </motion.div>
  );
}

function shortTitle(t: string): string {
  if (t.length <= 10) return t;
  return t.slice(0, 9) + "…";
}
