import { useEffect, useRef, useState } from "react";
import { motion, useReducedMotion } from "framer-motion";
import styles from "./styles.module.css";

/**
 * Hero image — Krishna driving Arjuna's chariot, sunrise at
 * Kurukshetra. Ships in public/welcome-hero.png; if absent at
 * runtime the dharmachakra placeholder renders silently.
 */
const HERO_SRC = "/welcome-hero.png";

interface Props {
  mode: "cinematic" | "still";
  onComplete?: () => void;
}

const WORDMARK = "SAARTHI";
const TAGLINE = "steer every agent";

// Phonetic spelling "Saarthee" forces the trailing "ee" sound — TTS
// engines were pronouncing "Saarthi" with a short "ih" ending. The
// exclamation hints at rising intonation. Single utterance, normal
// pace, slight pitch lift for excitement.
const VOICE_TEXT = "Welcome to Saarthee!";

// ── Cinematic timing ──────────────────────────────────────────────
// Stage:
//   0.0s   sky + sun glow bloom, chariot fades in
//   0.5s   "Welcome to Saaaaarthiiii." voiceover starts (~2.5s)
//   0.5s   wordmark begins typing — letters land as voice speaks them
//   2.8s   tagline fades in below the wordmark
//   3.8s   voice + tagline both settled
//   7.0s   onComplete — lingers ~3s on the finished frame so the
//          painting and tagline can be admired
const VOICE_START_MS = 500;
const WORDMARK_START_MS = 500;
const TAGLINE_DELAY_S = 2.8;
const SCENE_END_MS = 7000;
export default function WelcomeScene({ mode, onComplete }: Props) {
  const reduced = useReducedMotion();
  const [skipped, setSkipped] = useState(false);
  const [wordmarkIndex, setWordmarkIndex] = useState(0);
  const [heroLoaded, setHeroLoaded] = useState(false);
  const completedRef = useRef(false);

  const cinematic = mode === "cinematic" && !reduced;

  // Auto-complete after cinematic finishes
  useEffect(() => {
    if (!cinematic) return;
    const t = setTimeout(() => {
      if (!completedRef.current) {
        completedRef.current = true;
        onComplete?.();
      }
    }, SCENE_END_MS);
    return () => clearTimeout(t);
  }, [cinematic, onComplete]);

  // "Welcome to Saaartheee" voiceover — male voice when available.
  // Web Speech API is fire-and-forget; we cancel on unmount so a
  // skipped cinematic doesn't leave it speaking.
  useEffect(() => {
    if (!cinematic) return;
    if (typeof window === "undefined") return;
    const synth = window.speechSynthesis;
    if (!synth) return;

    let cancelled = false;

    const speak = () => {
      if (cancelled) return;
      const voices = synth.getVoices();
      // Prefer a female voice when we can identify one. Windows ships
      // "Microsoft Zira" (female) by default; macOS has Samantha /
      // Victoria / Karen / Moira; on Linux it varies.
      const femalePreferences = [
        "zira",
        "samantha",
        "victoria",
        "karen",
        "moira",
        "tessa",
        "fiona",
        "susan",
        "aria",
        "jenny",
        "michelle",
      ];
      let voice =
        voices.find((v) =>
          femalePreferences.some((p) => v.name.toLowerCase().includes(p))
        ) ??
        voices.find((v) => /female/i.test(v.name)) ??
        voices.find((v) => v.lang.toLowerCase().startsWith("en")) ??
        voices[0];

      // Normal pace, pitch lift 1.12 brightens the delivery without
      // sounding chipmunked. Volume up to 1.0 — voice should feel
      // confident, not timid.
      const utter = new SpeechSynthesisUtterance(VOICE_TEXT);
      if (voice) utter.voice = voice;
      utter.rate = 1.0;
      utter.pitch = 1.12;
      utter.volume = 1.0;
      synth.speak(utter);
    };

    // Voices load async on most platforms. If they're already loaded,
    // schedule right away; otherwise wait for voiceschanged.
    const scheduleSpeak = () => setTimeout(speak, VOICE_START_MS);
    if (synth.getVoices().length > 0) {
      const t = scheduleSpeak();
      return () => {
        cancelled = true;
        clearTimeout(t);
        synth.cancel();
      };
    } else {
      const cleanupRef = { current: () => {} };
      const onVoices = () => {
        synth.removeEventListener("voiceschanged", onVoices);
        const t = scheduleSpeak();
        cleanupRef.current = () => clearTimeout(t);
      };
      synth.addEventListener("voiceschanged", onVoices);
      return () => {
        cancelled = true;
        synth.removeEventListener("voiceschanged", onVoices);
        cleanupRef.current();
        synth.cancel();
      };
    }
  }, [cinematic]);

  // Wordmark typewriter — synced with the voiceover so the brand name
  // appears as it's being spoken.
  useEffect(() => {
    if (!cinematic) {
      setWordmarkIndex(WORDMARK.length);
      return;
    }
    let i = 0;
    const stepDelay = 120; // slower paced — matches the voice cadence
    const start = setTimeout(() => {
      const tick = () => {
        i += 1;
        setWordmarkIndex(i);
        if (i < WORDMARK.length) setTimeout(tick, stepDelay);
      };
      tick();
    }, WORDMARK_START_MS);
    return () => clearTimeout(start);
  }, [cinematic]);

  // Skip on any key
  useEffect(() => {
    if (!cinematic || skipped) return;
    const skip = (e: KeyboardEvent | MouseEvent) => {
      if ("key" in e && e.key === "Escape") {
        // hard skip
      }
      setSkipped(true);
      if (!completedRef.current) {
        completedRef.current = true;
        onComplete?.();
      }
    };
    window.addEventListener("keydown", skip);
    window.addEventListener("click", skip);
    return () => {
      window.removeEventListener("keydown", skip);
      window.removeEventListener("click", skip);
    };
  }, [cinematic, onComplete, skipped]);

  return (
    <div className={styles.scene}>
      {/* Dawn backdrop */}
      <motion.div
        className={styles.sky}
        initial={cinematic ? { opacity: 0 } : false}
        animate={{ opacity: 1 }}
        transition={{ duration: 1.2, ease: "easeOut" }}
      />

      {/* Sun glow */}
      <motion.div
        className={styles.sunGlow}
        initial={cinematic ? { opacity: 0, scale: 0.6 } : false}
        animate={{ opacity: 0.85, scale: 1 }}
        transition={{ duration: 1.6, delay: 0.2, ease: "easeOut" }}
      />

      {/* Stars / particles */}
      <div className={styles.particles} aria-hidden>
        {Array.from({ length: 24 }).map((_, i) => (
          <motion.span
            key={i}
            className={styles.particle}
            style={{
              left: `${(i * 137) % 100}%`,
              top: `${(i * 53) % 75}%`,
              width: 2 + ((i * 7) % 3),
              height: 2 + ((i * 7) % 3),
            }}
            initial={cinematic ? { opacity: 0 } : false}
            animate={{
              opacity: [0, 0.7, 0.4, 0.7, 0.4],
            }}
            transition={{
              duration: 3 + (i % 4),
              delay: 0.4 + (i % 8) * 0.1,
              repeat: Infinity,
              repeatType: "reverse",
            }}
          />
        ))}
      </div>

      {/* Hero image (full-bleed) — only if the user dropped one at
          public/welcome-hero.jpg. Failures stay silent (we just keep
          the placeholder behind it). */}
      <motion.img
        src={HERO_SRC}
        alt=""
        className={styles.hero}
        initial={cinematic ? { scale: 1.08, opacity: 0 } : false}
        animate={
          heroLoaded
            ? { scale: 1, opacity: 0.95 }
            : { scale: 1.08, opacity: 0 }
        }
        transition={{ duration: 1.8, ease: [0.16, 1, 0.3, 1] }}
        onLoad={() => setHeroLoaded(true)}
        onError={() => setHeroLoaded(false)}
        draggable={false}
      />
      {heroLoaded && <div className={styles.heroVignette} />}

      {/* Dharmachakra — atmospheric placeholder when no hero image.
          Slow rotation, sun-glow behind, gold rim. No figures. */}
      {!heroLoaded && (
        <motion.div
          className={styles.chakraWrap}
          initial={cinematic ? { opacity: 0, scale: 0.94 } : false}
          animate={{ opacity: 1, scale: 1 }}
          transition={{ duration: 1.6, ease: [0.16, 1, 0.3, 1] }}
        >
          <Dharmachakra spin={cinematic} />
        </motion.div>
      )}

      {/* Wordmark + tagline */}
      <div className={styles.brand}>
        <div
          className={styles.wordmark}
          aria-label={WORDMARK}
        >
          {WORDMARK.split("").map((ch, i) => (
            <motion.span
              key={i}
              className={styles.wordmarkChar}
              initial={cinematic ? { y: 12, opacity: 0 } : false}
              animate={
                i < wordmarkIndex
                  ? { y: 0, opacity: 1 }
                  : cinematic
                  ? { y: 12, opacity: 0 }
                  : { y: 0, opacity: 1 }
              }
              transition={{ duration: 0.25, ease: [0.16, 1, 0.3, 1] }}
            >
              {ch}
            </motion.span>
          ))}
        </div>
        <motion.div
          className={styles.tagline}
          initial={cinematic ? { opacity: 0, letterSpacing: "1em" } : false}
          animate={{ opacity: 0.85, letterSpacing: "0.32em" }}
          transition={{
            duration: 1.1,
            delay: cinematic ? TAGLINE_DELAY_S : 0.3,
            ease: "easeOut",
          }}
        >
          {TAGLINE}
        </motion.div>
      </div>

      {/* Skip hint */}
      {cinematic && (
        <motion.div
          className={styles.skipHint}
          initial={{ opacity: 0 }}
          animate={{ opacity: 0.5 }}
          transition={{ delay: 0.8, duration: 0.6 }}
        >
          press any key to skip
        </motion.div>
      )}
    </div>
  );
}

// ──────────────────────────────────────────────────────────────────
// Dharmachakra — the 24-spoke wheel of dharma. Slow rotation, no
// figures. Reads instantly as "Indic / chariot-adjacent" without
// committing to a flat 1990s-cartoon illustration.
// ──────────────────────────────────────────────────────────────────
function Dharmachakra({ spin }: { spin: boolean }) {
  const SPOKES = 24;
  const spokes = Array.from({ length: SPOKES }).map((_, i) => {
    const angle = (Math.PI * 2 * i) / SPOKES;
    const x1 = 400 + Math.cos(angle) * 64;
    const y1 = 400 + Math.sin(angle) * 64;
    const x2 = 400 + Math.cos(angle) * 360;
    const y2 = 400 + Math.sin(angle) * 360;
    return { x1, y1, x2, y2, i };
  });

  return (
    <motion.svg
      viewBox="0 0 800 800"
      className={styles.chakra}
      animate={spin ? { rotate: 360 } : undefined}
      transition={{ duration: 180, repeat: Infinity, ease: "linear" }}
      aria-hidden
    >
      <defs>
        <radialGradient id="chakraGlow" cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="var(--yashoda-gold, #f4c430)" stopOpacity="0.55" />
          <stop offset="60%" stopColor="var(--saffron, #ff6b1a)" stopOpacity="0.18" />
          <stop offset="100%" stopColor="var(--saffron, #ff6b1a)" stopOpacity="0" />
        </radialGradient>
        <linearGradient id="rimGrad" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="var(--yashoda-gold, #f4c430)" stopOpacity="0.85" />
          <stop offset="50%" stopColor="var(--saffron, #ff6b1a)" stopOpacity="0.95" />
          <stop offset="100%" stopColor="var(--yashoda-gold, #f4c430)" stopOpacity="0.8" />
        </linearGradient>
      </defs>

      {/* Background glow */}
      <circle cx={400} cy={400} r={400} fill="url(#chakraGlow)" />

      {/* Outer rim */}
      <circle
        cx={400}
        cy={400}
        r={380}
        fill="none"
        stroke="url(#rimGrad)"
        strokeWidth="5"
        opacity="0.9"
      />
      <circle
        cx={400}
        cy={400}
        r={368}
        fill="none"
        stroke="var(--yashoda-gold, #f4c430)"
        strokeWidth="1.5"
        opacity="0.45"
      />

      {/* Inner ring */}
      <circle
        cx={400}
        cy={400}
        r={64}
        fill="none"
        stroke="var(--saffron, #ff6b1a)"
        strokeWidth="4"
        opacity="0.92"
      />
      <circle
        cx={400}
        cy={400}
        r={48}
        fill="none"
        stroke="var(--yashoda-gold, #f4c430)"
        strokeWidth="1.5"
        opacity="0.6"
      />

      {/* Hub */}
      <circle cx={400} cy={400} r={26} fill="var(--saffron, #ff6b1a)" opacity="0.95" />
      <circle cx={400} cy={400} r={14} fill="var(--yashoda-gold, #f4c430)" opacity="0.9" />
      <circle cx={400} cy={400} r={5} fill="var(--bg-base, #1a1825)" />

      {/* Spokes */}
      {spokes.map((s) => (
        <line
          key={s.i}
          x1={s.x1}
          y1={s.y1}
          x2={s.x2}
          y2={s.y2}
          stroke="var(--saffron, #ff6b1a)"
          strokeWidth="2.2"
          strokeLinecap="round"
          opacity={0.65}
        />
      ))}

      {/* Decorative inner spokes — half-length, between main spokes */}
      {spokes.map((s, i) => {
        const angle = (Math.PI * 2 * (i + 0.5)) / SPOKES;
        const x1 = 400 + Math.cos(angle) * 70;
        const y1 = 400 + Math.sin(angle) * 70;
        const x2 = 400 + Math.cos(angle) * 220;
        const y2 = 400 + Math.sin(angle) * 220;
        return (
          <line
            key={`m-${i}`}
            x1={x1}
            y1={y1}
            x2={x2}
            y2={y2}
            stroke="var(--yashoda-gold, #f4c430)"
            strokeWidth="1.2"
            strokeLinecap="round"
            opacity={0.4}
          />
        );
      })}
    </motion.svg>
  );
}
