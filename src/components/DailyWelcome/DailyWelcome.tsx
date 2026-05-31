import { useEffect, useRef, useState } from "react";
import { motion } from "framer-motion";
import ChariotSvg from "@/components/WelcomeScene/ChariotSvg";
import { settings } from "@/lib/store";
import styles from "./styles.module.css";

// Landing page uses a different image than the cinematic — the
// banner is a developer-themed scene of Krishna helping the dev
// at their desk, more day-to-day vibe than the battlefield epic.
const HERO_SRC = "/welcome-banner.png";

interface Props {
  onBegin: () => void;
  onOpenPalette: () => void;
  onNewAgent: () => void;
  onOpenHelp: () => void;
}

// Greeting flexes around the stored userName. Empty name → no comma,
// just the time-of-day phrase. The first-launch flow swaps this row
// out for a name input until the user submits.
const greetingFor = (name: string) => {
  const h = new Date().getHours();
  const base =
    h < 5  ? "burning the midnight oil" :
    h < 12 ? "good morning" :
    h < 17 ? "good afternoon" :
    h < 21 ? "good evening" :
             "late night";
  return name ? `${base}, ${name}` : base;
};

const timeString = () =>
  new Date().toLocaleTimeString([], {
    hour: "2-digit",
    minute: "2-digit",
    hour12: true,
  });

export default function DailyWelcome({
  onBegin,
  onOpenPalette,
  onNewAgent,
  onOpenHelp,
}: Props) {
  const [heroFailed, setHeroFailed] = useState(false);

  // First-launch name capture. Stored once, never re-prompted.
  // Empty string means "not asked yet" → render the input row.
  const [userName, setUserName] = useState<string>(() =>
    settings.get("userName")
  );
  const [draftName, setDraftName] = useState<string>("");
  const nameInputRef = useRef<HTMLInputElement | null>(null);
  const nameNeeded = userName.trim() === "";

  // When the prompt is showing, focus the input and intercept
  // Enter so it commits the name rather than launching the app.
  useEffect(() => {
    if (nameNeeded) {
      nameInputRef.current?.focus();
    }
  }, [nameNeeded]);

  const commitName = (raw: string) => {
    const clean = raw.trim().slice(0, 40); // cap so layout stays sane
    if (!clean) return;
    settings.set("userName", clean);
    setUserName(clean);
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      // While the name prompt is active, the form owns Enter/Space —
      // skip the global "begin" shortcut so typing your name doesn't
      // accidentally launch the workspace.
      if (nameNeeded) return;
      if (e.key === "Enter" || e.key === " ") {
        e.preventDefault();
        onBegin();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onBegin, nameNeeded]);

  return (
    <div className={styles.root}>
      <div className={styles.sky} />
      <div className={styles.sunGlow} />

      <div className={styles.layout}>
        {/* Left: the welcome painting (Krishna driving Arjuna's chariot).
            Falls back to the silhouette SVG if the file is missing. */}
        <motion.div
          className={styles.sceneCol}
          initial={{ opacity: 0, x: -24 }}
          animate={{ opacity: 1, x: 0 }}
          transition={{ duration: 0.7, ease: [0.16, 1, 0.3, 1] }}
        >
          {heroFailed ? (
            <ChariotSvg variant="full" className={styles.chariot} />
          ) : (
            <img
              src={HERO_SRC}
              alt="Krishna driving Arjuna's chariot at Kurukshetra"
              className={styles.heroImg}
              onError={() => setHeroFailed(true)}
              draggable={false}
            />
          )}
        </motion.div>

        {/* Right: greeting card */}
        <motion.div
          className={styles.cardCol}
          initial={{ opacity: 0, x: 24 }}
          animate={{ opacity: 1, x: 0 }}
          transition={{
            duration: 0.7,
            delay: 0.15,
            ease: [0.16, 1, 0.3, 1],
          }}
        >
          <div className={styles.wordmarkRow}>
            <span className={styles.wordmark}>SAARTHI</span>
            <span className={styles.version}>v0.1.0</span>
          </div>

          <div className={styles.divider} />

          <div className={styles.greetRow}>
            {nameNeeded ? (
              <form
                className={styles.nameForm}
                onSubmit={(e) => {
                  e.preventDefault();
                  commitName(draftName);
                }}
              >
                <label className={styles.nameLabel} htmlFor="saarthi-name">
                  what should I call you?
                </label>
                <div className={styles.nameRow}>
                  <input
                    id="saarthi-name"
                    ref={nameInputRef}
                    className={styles.nameInput}
                    type="text"
                    placeholder="your name"
                    autoComplete="off"
                    spellCheck={false}
                    maxLength={40}
                    value={draftName}
                    onChange={(e) => setDraftName(e.target.value)}
                  />
                  <button
                    type="submit"
                    className={styles.nameSubmit}
                    disabled={draftName.trim() === ""}
                  >
                    set
                  </button>
                </div>
              </form>
            ) : (
              <>
                <span className={styles.greeting}>{greetingFor(userName)}.</span>
                <span className={styles.time}>{timeString()}</span>
              </>
            )}
          </div>

          <div className={styles.divider} />

          <ul className={styles.facts}>
            <li>
              <span className={styles.bullet}>▸</span>
              <span>no sessions yet — your first agent awaits</span>
            </li>
            <li>
              <span className={styles.bullet}>▸</span>
              <span>shell ready · pwsh detected</span>
            </li>
            <li>
              <span className={styles.bullet}>▸</span>
              <span>brand built, animation primed, ready to ride</span>
            </li>
          </ul>

          <div className={styles.keys}>
            <Key label="⏎" hint="begin" primary onClick={onBegin} />
            <Key label="⌘K" hint="palette" onClick={onOpenPalette} />
            <Key label="N" hint="new agent" onClick={onNewAgent} />
            <Key label="?" hint="help" onClick={onOpenHelp} />
          </div>

          <div className={styles.tagline}>steer every agent.</div>
        </motion.div>
      </div>
    </div>
  );
}

function Key({
  label,
  hint,
  primary,
  onClick,
}: {
  label: string;
  hint: string;
  primary?: boolean;
  onClick?: () => void;
}) {
  return (
    <button
      className={`${styles.key} ${primary ? styles.keyPrimary : ""}`}
      onClick={onClick}
      type="button"
    >
      <span className={styles.keyLabel}>{label}</span>
      <span className={styles.keyHint}>{hint}</span>
    </button>
  );
}
