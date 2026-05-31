import { useEffect, useState } from "react";
import HeroLogo from "@/components/HeroLogo/HeroLogo";
import styles from "./styles.module.css";

interface Props {
  showTabs?: boolean;        // kept for back-compat; ignored now (rail owns tabs)
  onLogoClick?: () => void;
  onOpenHelp?: () => void;
  centerLabel?: string;      // active pane title shown in center
}

async function windowAction(action: "minimize" | "maximize" | "close") {
  if (!("__TAURI_INTERNALS__" in window)) return;
  try {
    const { getCurrentWindow } = await import("@tauri-apps/api/window");
    const w = getCurrentWindow();
    if (action === "minimize") await w.minimize();
    else if (action === "maximize") await w.toggleMaximize();
    else if (action === "close") await w.close();
  } catch (e) {
    console.warn("[titlebar] window action failed:", e);
  }
}

async function restartApp() {
  if (
    !confirm(
      "Restart Saarthi? Every pane will close and the welcome cinematic will play again."
    )
  ) {
    return;
  }
  try {
    // Reset the welcome flag so the cinematic plays again on reload.
    // The "still → set hasSeenWelcome=true" effect re-flips it after
    // the cinematic, so this stays a one-shot.
    const { settings } = await import("@/lib/store");
    settings.set("hasSeenWelcome", false);
  } catch {
    // ignore — proceed to reload anyway
  }
  // Webview reload is more reliable than Tauri's app.restart() in
  // dev mode (the latter sometimes closes but never re-spawns). Works
  // identically in production builds.
  window.location.reload();
}

export default function TitleBar({ onLogoClick, onOpenHelp, centerLabel }: Props) {
  const [isMaximized, setIsMaximized] = useState(false);

  useEffect(() => {
    if (!("__TAURI_INTERNALS__" in window)) return;
    let unsub: (() => void) | undefined;
    (async () => {
      try {
        const { getCurrentWindow } = await import("@tauri-apps/api/window");
        const w = getCurrentWindow();
        setIsMaximized(await w.isMaximized());
        unsub = await w.onResized(async () => {
          setIsMaximized(await w.isMaximized());
        });
      } catch (e) {
        console.warn("[titlebar] window event subscribe failed:", e);
      }
    })();
    return () => {
      unsub?.();
    };
  }, []);

  return (
    <div className={`${styles.bar} drag-region`}>
      <button
        className={`${styles.brand} no-drag`}
        onClick={onLogoClick}
        title="Saarthi"
      >
        <HeroLogo size={22} className={styles.brandMark} glow={false} />
        <span className={styles.brandText}>SAARTHI</span>
      </button>

      <div className={styles.center}>
        {centerLabel && (
          <span className={styles.centerLabel}>{centerLabel}</span>
        )}
      </div>

      <div className={`${styles.controls} no-drag`}>
        {onOpenHelp && (
          <button
            className={styles.ctlBtn}
            onClick={onOpenHelp}
            title="Help · Ctrl+/"
            aria-label="Help"
          >
            <svg width="11" height="11" viewBox="0 0 12 12">
              <circle
                cx="6"
                cy="6"
                r="5"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.2"
              />
              <path
                d="M 4.3 4.5 A 1.7 1.7 0 1 1 6 6.3 L 6 7.4"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.2"
                strokeLinecap="round"
              />
              <circle cx="6" cy="9.2" r="0.55" fill="currentColor" />
            </svg>
          </button>
        )}
        <button
          className={styles.ctlBtn}
          onClick={restartApp}
          title="Restart Saarthi"
          aria-label="Restart"
        >
          <svg width="11" height="11" viewBox="0 0 12 12">
            <path
              d="M 10 6 A 4 4 0 1 1 6 2 L 6 0.5 L 8.5 2.5 L 6 4.5 L 6 3 A 3 3 0 1 0 9 6"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.2"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
        </button>
        <button
          className={styles.ctlBtn}
          onClick={() => windowAction("minimize")}
          title="Minimize"
          aria-label="Minimize"
        >
          <svg width="10" height="10" viewBox="0 0 10 10">
            <line
              x1="1"
              y1="5"
              x2="9"
              y2="5"
              stroke="currentColor"
              strokeWidth="1.4"
            />
          </svg>
        </button>
        <button
          className={styles.ctlBtn}
          onClick={() => windowAction("maximize")}
          title={isMaximized ? "Restore" : "Maximize"}
          aria-label="Maximize"
        >
          {isMaximized ? (
            <svg width="10" height="10" viewBox="0 0 10 10">
              <rect
                x="2"
                y="1"
                width="6"
                height="6"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.2"
              />
              <rect
                x="1"
                y="3"
                width="6"
                height="6"
                fill="var(--bg-base)"
                stroke="currentColor"
                strokeWidth="1.2"
              />
            </svg>
          ) : (
            <svg width="10" height="10" viewBox="0 0 10 10">
              <rect
                x="1"
                y="1"
                width="8"
                height="8"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.2"
              />
            </svg>
          )}
        </button>
        <button
          className={`${styles.ctlBtn} ${styles.ctlClose}`}
          onClick={() => windowAction("close")}
          title="Close"
          aria-label="Close"
        >
          <svg width="10" height="10" viewBox="0 0 10 10">
            <line
              x1="1"
              y1="1"
              x2="9"
              y2="9"
              stroke="currentColor"
              strokeWidth="1.4"
            />
            <line
              x1="9"
              y1="1"
              x2="1"
              y2="9"
              stroke="currentColor"
              strokeWidth="1.4"
            />
          </svg>
        </button>
      </div>
    </div>
  );
}
