import { useEffect, useState } from "react";
import { motion } from "framer-motion";
import { settings } from "@/lib/store";
import { PROFILES } from "@/lib/profiles";
import styles from "./styles.module.css";

interface Props {
  onClose: () => void;
  onReplayWelcome: () => void;
}

type Theme = "dark" | "light";

export default function SettingsOverlay({ onClose, onReplayWelcome }: Props) {
  const [theme, setTheme] = useState<Theme>(() => settings.get("theme"));
  const [reducedMotion, setReducedMotion] = useState(() =>
    settings.get("reducedMotion")
  );
  const [defaultShell, setDefaultShell] = useState(() =>
    settings.get("defaultShell")
  );
  const [idleNotify, setIdleNotify] = useState(() =>
    settings.get("idleNotify")
  );
  const [idleThresholdSec, setIdleThresholdSec] = useState(() =>
    settings.get("idleThresholdSec")
  );
  const [closeToTray, setCloseToTray] = useState(() =>
    settings.get("closeToTray")
  );
  const [nativeNotifications, setNativeNotifications] = useState(() =>
    settings.get("nativeNotifications")
  );

  // Apply theme live
  useEffect(() => {
    document.documentElement.setAttribute("data-theme", theme);
    settings.set("theme", theme);
  }, [theme]);

  useEffect(() => {
    settings.set("reducedMotion", reducedMotion);
    document.documentElement.style.setProperty(
      "--motion-scale",
      reducedMotion ? "0.001" : "1"
    );
  }, [reducedMotion]);

  useEffect(() => {
    settings.set("defaultShell", defaultShell);
  }, [defaultShell]);

  useEffect(() => {
    settings.set("idleNotify", idleNotify);
  }, [idleNotify]);

  useEffect(() => {
    settings.set("idleThresholdSec", idleThresholdSec);
  }, [idleThresholdSec]);

  useEffect(() => {
    settings.set("closeToTray", closeToTray);
  }, [closeToTray]);

  useEffect(() => {
    settings.set("nativeNotifications", nativeNotifications);
  }, [nativeNotifications]);

  // ESC to close
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [onClose]);

  const resetAll = () => {
    if (
      confirm(
        "Reset all Saarthi settings? This clears localStorage (welcome flag, theme, etc.) and reloads."
      )
    ) {
      settings.reset();
      location.reload();
    }
  };

  const shells = PROFILES.filter((p) => p.group === "shell");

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
            <div className={styles.title}>Settings</div>
            <div className={styles.subtitle}>preferences saved locally</div>
          </div>
          <button className={styles.closeBtn} onClick={onClose} type="button">
            ✕
          </button>
        </header>

        <div className={styles.body}>
          <Section label="appearance">
            <Row
              label="Theme"
              hint="dark uses the dawn-of-Kurukshetra palette"
            >
              <Toggle
                value={theme}
                options={[
                  { value: "dark", label: "Dark" },
                  { value: "light", label: "Light" },
                ]}
                onChange={(v) => setTheme(v as Theme)}
              />
            </Row>
            <Row
              label="Reduce motion"
              hint="disable parallax, dust drift, and entrance animations"
            >
              <Switch
                checked={reducedMotion}
                onChange={setReducedMotion}
              />
            </Row>
          </Section>

          <Section label="terminal">
            <Row label="Default shell" hint="new tabs open in this shell">
              <Select
                value={defaultShell}
                options={shells.map((s) => ({
                  value: s.id,
                  label: s.label,
                }))}
                onChange={(v) =>
                  setDefaultShell(
                    v as "pwsh" | "powershell" | "cmd" | "wsl"
                  )
                }
              />
            </Row>
          </Section>

          <Section label="notifications">
            <Row
              label="Idle agent toast"
              hint="ping when an agent stops producing output"
            >
              <Switch checked={idleNotify} onChange={setIdleNotify} />
            </Row>
            {idleNotify && (
              <Row
                label="Quiet threshold"
                hint="seconds of silence before the toast fires"
              >
                <Select
                  value={String(idleThresholdSec)}
                  options={[
                    { value: "3", label: "3s" },
                    { value: "5", label: "5s" },
                    { value: "8", label: "8s" },
                    { value: "15", label: "15s" },
                    { value: "30", label: "30s" },
                  ]}
                  onChange={(v) => setIdleThresholdSec(parseInt(v, 10))}
                />
              </Row>
            )}
            <Row
              label="Native notifications"
              hint="OS-level toasts when Saarthi is unfocused (idle, plans)"
            >
              <Switch
                checked={nativeNotifications}
                onChange={setNativeNotifications}
              />
            </Row>
          </Section>

          <Section label="window">
            <Row
              label="Close button minimizes to tray"
              hint="off: X actually quits Saarthi"
            >
              <Switch checked={closeToTray} onChange={setCloseToTray} />
            </Row>
          </Section>

          <Section label="welcome">
            <Row
              label="Replay cinematic"
              hint="show the chariot scene again"
            >
              <button
                className={styles.button}
                onClick={() => {
                  onReplayWelcome();
                  onClose();
                }}
                type="button"
              >
                Replay
              </button>
            </Row>
          </Section>

          <Section label="danger zone">
            <Row label="Restart Saarthi" hint="relaunch with the welcome cinematic">
              <button
                className={styles.button}
                onClick={() => {
                  if (
                    !confirm(
                      "Restart Saarthi? Every pane will close and the welcome cinematic will play again."
                    )
                  ) {
                    return;
                  }
                  settings.set("hasSeenWelcome", false);
                  window.location.reload();
                }}
                type="button"
              >
                Restart
              </button>
            </Row>
            <Row label="Reset Saarthi" hint="clears all local settings">
              <button
                className={`${styles.button} ${styles.buttonDanger}`}
                onClick={resetAll}
                type="button"
              >
                Reset
              </button>
            </Row>
          </Section>
        </div>

        <footer className={styles.foot}>
          <kbd>Esc</kbd>
          <span>close</span>
          <span className={styles.flex} />
          <span className={styles.version}>Saarthi v0.1.0</span>
        </footer>
      </motion.div>
    </motion.div>
  );
}

// ── Tiny UI primitives ───────────────────────────────────────────

function Section({
  label,
  children,
}: {
  label: string;
  children: React.ReactNode;
}) {
  return (
    <div className={styles.section}>
      <div className={styles.sectionLabel}>{label}</div>
      <div className={styles.sectionBody}>{children}</div>
    </div>
  );
}

function Row({
  label,
  hint,
  children,
}: {
  label: string;
  hint?: string;
  children: React.ReactNode;
}) {
  return (
    <div className={styles.row}>
      <div className={styles.rowText}>
        <div className={styles.rowLabel}>{label}</div>
        {hint && <div className={styles.rowHint}>{hint}</div>}
      </div>
      <div className={styles.rowControl}>{children}</div>
    </div>
  );
}

function Toggle<T extends string>({
  value,
  options,
  onChange,
}: {
  value: T;
  options: { value: T; label: string }[];
  onChange: (v: T) => void;
}) {
  return (
    <div className={styles.toggle}>
      {options.map((o) => (
        <button
          key={o.value}
          className={`${styles.toggleBtn} ${
            value === o.value ? styles.toggleBtnActive : ""
          }`}
          onClick={() => onChange(o.value)}
          type="button"
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

function Switch({
  checked,
  onChange,
}: {
  checked: boolean;
  onChange: (v: boolean) => void;
}) {
  return (
    <button
      className={`${styles.switch} ${checked ? styles.switchOn : ""}`}
      onClick={() => onChange(!checked)}
      type="button"
      aria-pressed={checked}
    >
      <span className={styles.switchKnob} />
    </button>
  );
}

function Select<T extends string>({
  value,
  options,
  onChange,
}: {
  value: T;
  options: { value: T; label: string }[];
  onChange: (v: T) => void;
}) {
  return (
    <select
      className={styles.select}
      value={value}
      onChange={(e) => onChange(e.target.value as T)}
    >
      {options.map((o) => (
        <option key={o.value} value={o.value}>
          {o.label}
        </option>
      ))}
    </select>
  );
}
