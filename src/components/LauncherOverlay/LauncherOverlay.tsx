import { useEffect, useMemo, useState } from "react";
import { motion } from "framer-motion";
import * as workspaces from "@/lib/workspaces";
import { PROFILES, getProfile, type Profile } from "@/lib/profiles";
import styles from "./styles.module.css";

export type OverlayId =
  | "prompts"
  | "notes"
  | "quick"
  | "sessions"
  | "templates"
  | "history"
  | "cost"
  | "quota"
  | "skills"
  | "mcp"
  | "activity"
  | "comparison"
  | "help"
  | "settings"
  | "backup"
  | "tour"
  | "pipelines"
  | "workspaces";

interface Props {
  onClose: () => void;
  onSpawn: (profileId: string, cwd?: string) => void;
  onOpenOverlay: (id: OverlayId) => void;
}

interface ActionTile {
  id: string;
  label: string;
  glyph: string;
  accent: string;
  shortcut?: string;
  sub?: string;
  onClick: () => void;
}

export default function LauncherOverlay({
  onClose,
  onSpawn,
  onOpenOverlay,
}: Props) {
  const [tick, setTick] = useState(0);

  const pinned = useMemo(() => workspaces.listPinned(), [tick]);
  void tick; // keep ref alive

  useEffect(() => {
    return workspaces.subscribe(() => setTick((t) => t + 1));
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        onClose();
      } else if (
        (e.ctrlKey || e.metaKey) &&
        (e.key === "j" || e.key === "J")
      ) {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [onClose]);

  // Build workspace tiles for pinned entries
  const workspaceTiles = pinned.map((ws) => {
    const profile = ws.defaultProfileId
      ? getProfile(ws.defaultProfileId)
      : null;
    return {
      id: `ws-${ws.path}`,
      name: ws.name ?? workspaces.folderName(ws.path),
      sub: profile ? profile.label : "default shell",
      glyph: profile?.glyph ?? "▤",
      accent: profile?.color ?? "var(--saffron)",
      path: ws.path,
      profileId: ws.defaultProfileId,
    };
  });

  // Spawn tiles (agents + shells + browser)
  const agentProfiles = PROFILES.filter((p) => p.group === "agent");
  const shellProfiles = PROFILES.filter((p) => p.group === "shell");
  const otherProfiles = PROFILES.filter((p) => p.group === "tool");

  // Library tiles
  const libraryTiles: ActionTile[] = [
    {
      id: "prompts",
      label: "Prompts",
      glyph: "✎",
      accent: "var(--saffron)",
      shortcut: "Ctrl+P",
      sub: "saved snippets",
      onClick: () => fire(() => onOpenOverlay("prompts")),
    },
    {
      id: "notes",
      label: "Notes",
      glyph: "✦",
      accent: "var(--yashoda-gold)",
      shortcut: "Ctrl+B",
      sub: "writing surface",
      onClick: () => fire(() => onOpenOverlay("notes")),
    },
    {
      id: "quick",
      label: "Quick commands",
      glyph: "$",
      accent: "var(--peacock-emerald)",
      shortcut: "Ctrl+R",
      sub: "shell snippets",
      onClick: () => fire(() => onOpenOverlay("quick")),
    },
    {
      id: "templates",
      label: "Templates",
      glyph: "⫼",
      accent: "var(--saffron)",
      sub: "layout blueprints",
      onClick: () => fire(() => onOpenOverlay("templates")),
    },
    {
      id: "sessions",
      label: "Sessions",
      glyph: "❉",
      accent: "var(--yamuna-teal)",
      shortcut: "Ctrl+Shift+S",
      sub: "save / restore layouts",
      onClick: () => fire(() => onOpenOverlay("sessions")),
    },
    {
      id: "history",
      label: "Action history",
      glyph: "↻",
      accent: "var(--saffron)",
      shortcut: "Ctrl+H",
      sub: "replay recent injects",
      onClick: () => fire(() => onOpenOverlay("history")),
    },
  ];

  // Tools tiles
  const toolsTiles: ActionTile[] = [
    {
      id: "comparison",
      label: "Comparison",
      glyph: "⫼",
      accent: "var(--yamuna-teal)",
      shortcut: "Ctrl+Shift+C",
      sub: "agents side-by-side",
      onClick: () => fire(() => onOpenOverlay("comparison")),
    },
    {
      id: "cost",
      label: "Cost meter",
      glyph: "$",
      accent: "var(--peacock-emerald)",
      shortcut: "Ctrl+;",
      sub: "tokens + spend",
      onClick: () => fire(() => onOpenOverlay("cost")),
    },
    {
      id: "quota",
      label: "Agent quotas",
      glyph: "▮",
      accent: "var(--saffron)",
      sub: "used vs limit",
      onClick: () => fire(() => onOpenOverlay("quota")),
    },
    {
      id: "skills",
      label: "Skills",
      glyph: "✦",
      accent: "var(--peacock-emerald)",
      sub: "installed agent skills",
      onClick: () => fire(() => onOpenOverlay("skills")),
    },
    {
      id: "mcp",
      label: "MCP servers",
      glyph: "⇉",
      accent: "var(--yamuna-teal)",
      sub: "configured MCP endpoints",
      onClick: () => fire(() => onOpenOverlay("mcp")),
    },
    {
      id: "activity",
      label: "Activity log",
      glyph: "⟁",
      accent: "var(--yamuna-teal)",
      shortcut: "Ctrl+.",
      sub: "every agent event",
      onClick: () => fire(() => onOpenOverlay("activity")),
    },
    {
      id: "pipelines",
      label: "Pipelines",
      glyph: "⇶",
      accent: "var(--peacock-emerald)",
      sub: "agents react to each other",
      onClick: () => fire(() => onOpenOverlay("pipelines")),
    },
    {
      id: "workspaces",
      label: "Workspaces",
      glyph: "▸",
      accent: "var(--saffron)",
      shortcut: "Ctrl+O",
      sub: "all project folders",
      onClick: () => fire(() => onOpenOverlay("workspaces")),
    },
    {
      id: "help",
      label: "Help",
      glyph: "?",
      accent: "var(--yashoda-gold)",
      shortcut: "Ctrl+/",
      sub: "all keyboard shortcuts",
      onClick: () => fire(() => onOpenOverlay("help")),
    },
    {
      id: "settings",
      label: "Settings",
      glyph: "⚙",
      accent: "var(--fg-secondary)",
      shortcut: "Ctrl+,",
      sub: "theme, notifications, tray",
      onClick: () => fire(() => onOpenOverlay("settings")),
    },
    {
      id: "backup",
      label: "Backup",
      glyph: "❒",
      accent: "var(--peacock-emerald)",
      sub: "export / import state",
      onClick: () => fire(() => onOpenOverlay("backup")),
    },
    {
      id: "tour",
      label: "Tour",
      glyph: "✦",
      accent: "var(--saffron)",
      sub: "feature walkthrough",
      onClick: () => fire(() => onOpenOverlay("tour")),
    },
  ];

  function fire(action: () => void) {
    action();
    onClose();
  }

  return (
    <motion.div
      className={styles.backdrop}
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.2 }}
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <motion.div
        className={styles.modal}
        initial={{ opacity: 0, y: 12, scale: 0.98 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        exit={{ opacity: 0, y: 12, scale: 0.98 }}
        transition={{ duration: 0.24, ease: [0.16, 1, 0.3, 1] }}
      >
        <header className={styles.head}>
          <div>
            <div className={styles.title}>Launcher</div>
            <div className={styles.subtitle}>
              everything's a click — shortcuts optional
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

        <div className={styles.body}>
          {/* Workspaces section */}
          {workspaceTiles.length > 0 && (
            <section className={styles.section}>
              <div className={styles.sectionLabel}>
                <span>your workspaces</span>
                <button
                  className={styles.sectionAction}
                  onClick={() => fire(() => onOpenOverlay("workspaces"))}
                  type="button"
                >
                  manage →
                </button>
              </div>
              <div className={styles.workspaceGrid}>
                {workspaceTiles.map((t) => (
                  <button
                    key={t.id}
                    className={styles.workspaceTile}
                    style={{
                      ["--tile-accent" as string]: t.accent,
                    }}
                    onClick={() =>
                      fire(() =>
                        onSpawn(t.profileId ?? "pwsh", t.path)
                      )
                    }
                    type="button"
                  >
                    <span className={styles.workspaceGlyph}>{t.glyph}</span>
                    <div className={styles.workspaceText}>
                      <div className={styles.workspaceName}>{t.name}</div>
                      <div className={styles.workspaceSub}>{t.sub}</div>
                    </div>
                    <div className={styles.workspacePath} title={t.path}>
                      {t.path}
                    </div>
                  </button>
                ))}
              </div>
            </section>
          )}

          {/* Spawn section */}
          <section className={styles.section}>
            <div className={styles.sectionLabel}>spawn a pane</div>
            <div className={styles.tileGrid}>
              {agentProfiles.map((p) => (
                <ProfileTile
                  key={p.id}
                  profile={p}
                  onClick={() => fire(() => onSpawn(p.id))}
                />
              ))}
              {shellProfiles.map((p) => (
                <ProfileTile
                  key={p.id}
                  profile={p}
                  onClick={() => fire(() => onSpawn(p.id))}
                />
              ))}
              {otherProfiles.map((p) => (
                <ProfileTile
                  key={p.id}
                  profile={p}
                  onClick={() => fire(() => onSpawn(p.id))}
                />
              ))}
            </div>
          </section>

          {/* Library section */}
          <section className={styles.section}>
            <div className={styles.sectionLabel}>library</div>
            <div className={styles.tileGrid}>
              {libraryTiles.map((t) => (
                <Tile key={t.id} tile={t} />
              ))}
            </div>
          </section>

          {/* Tools section */}
          <section className={styles.section}>
            <div className={styles.sectionLabel}>tools &amp; settings</div>
            <div className={styles.tileGrid}>
              {toolsTiles.map((t) => (
                <Tile key={t.id} tile={t} />
              ))}
            </div>
          </section>
        </div>

        <footer className={styles.foot}>
          <kbd>Esc</kbd>
          <span>close</span>
          <span className={styles.sep}>·</span>
          <kbd>Ctrl+J</kbd>
          <span>open launcher anywhere</span>
          <span className={styles.flex} />
          <span className={styles.muted}>
            shortcuts are in the corners — totally optional
          </span>
        </footer>
      </motion.div>
    </motion.div>
  );
}

function ProfileTile({
  profile,
  onClick,
}: {
  profile: Profile;
  onClick: () => void;
}) {
  return (
    <button
      className={styles.tile}
      style={{ ["--tile-accent" as string]: profile.color }}
      onClick={onClick}
      type="button"
    >
      <span className={styles.tileGlyph}>{profile.glyph}</span>
      <div className={styles.tileLabel}>{profile.label}</div>
      <div className={styles.tileSub}>{profile.description}</div>
    </button>
  );
}

function Tile({ tile }: { tile: ActionTile }) {
  return (
    <button
      className={styles.tile}
      style={{ ["--tile-accent" as string]: tile.accent }}
      onClick={tile.onClick}
      type="button"
    >
      <span className={styles.tileGlyph}>{tile.glyph}</span>
      <div className={styles.tileLabel}>{tile.label}</div>
      {tile.sub && <div className={styles.tileSub}>{tile.sub}</div>}
      {tile.shortcut && (
        <div className={styles.tileShortcut}>{tile.shortcut}</div>
      )}
    </button>
  );
}
