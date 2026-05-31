import { useCallback, useEffect, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { TOUR, type TourStep } from "@/lib/tour";
import styles from "./styles.module.css";

interface Props {
  onClose: () => void;
  steps?: TourStep[];
}

export default function TourOverlay({ onClose, steps = TOUR }: Props) {
  const [i, setI] = useState(0);
  const step = steps[i];
  const last = i === steps.length - 1;
  const first = i === 0;

  const next = useCallback(() => {
    if (last) onClose();
    else setI((s) => s + 1);
  }, [last, onClose]);

  const back = useCallback(() => {
    if (first) return;
    setI((s) => Math.max(0, s - 1));
  }, [first]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        onClose();
      } else if (e.key === "ArrowRight" || e.key === "Enter") {
        e.preventDefault();
        next();
      } else if (e.key === "ArrowLeft") {
        e.preventDefault();
        back();
      }
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [next, back, onClose]);

  if (!step) return null;

  return (
    <motion.div
      className={styles.backdrop}
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.22 }}
    >
      <div className={styles.shimmer} />

      <AnimatePresence mode="wait">
        <motion.div
          key={step.id}
          className={styles.card}
          style={
            step.accent
              ? ({ ["--tour-accent" as string]: step.accent } as React.CSSProperties)
              : undefined
          }
          initial={{ opacity: 0, y: 12, scale: 0.98 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: -12, scale: 0.98 }}
          transition={{ duration: 0.28, ease: [0.16, 1, 0.3, 1] }}
        >
          <div className={styles.glyph}>{step.glyph ?? "✦"}</div>

          <h2 className={styles.title}>{step.title}</h2>

          <div className={styles.body}>
            {step.body.map((line, k) => (
              <p key={k} className={styles.bodyLine}>
                {line}
              </p>
            ))}
          </div>

          {step.shortcut && (
            <div className={styles.shortcut}>
              <span className={styles.shortcutLabel}>shortcut</span>
              <span className={styles.shortcutValue}>{step.shortcut}</span>
            </div>
          )}

          <div className={styles.progress}>
            {steps.map((s, k) => (
              <span
                key={s.id}
                className={`${styles.dot} ${k === i ? styles.dotActive : ""} ${
                  k < i ? styles.dotDone : ""
                }`}
                aria-label={`Step ${k + 1}`}
              />
            ))}
          </div>

          <div className={styles.actions}>
            <button
              className={styles.skipBtn}
              onClick={onClose}
              type="button"
            >
              Skip tour
            </button>
            <span className={styles.flex} />
            <button
              className={`${styles.navBtn} ${first ? styles.navBtnDisabled : ""}`}
              onClick={back}
              disabled={first}
              type="button"
            >
              ← Back
            </button>
            <button
              className={`${styles.navBtn} ${styles.navBtnPrimary}`}
              onClick={next}
              type="button"
            >
              {last ? "Done" : "Next →"}
            </button>
          </div>

          <div className={styles.stepCounter}>
            step {i + 1} of {steps.length}
          </div>
        </motion.div>
      </AnimatePresence>
    </motion.div>
  );
}
