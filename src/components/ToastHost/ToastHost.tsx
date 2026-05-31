import { useEffect, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { type Toast, subscribe, dismiss } from "@/lib/toast";
import styles from "./styles.module.css";

export default function ToastHost() {
  const [toasts, setToasts] = useState<Toast[]>([]);

  useEffect(() => {
    return subscribe(setToasts);
  }, []);

  return (
    <div className={styles.host}>
      <AnimatePresence>
        {toasts.map((t) => (
          <motion.div
            key={t.id}
            className={`${styles.toast} ${styles[t.kind]}`}
            style={
              t.accent
                ? ({ ["--toast-accent" as string]: t.accent } as React.CSSProperties)
                : undefined
            }
            initial={{ opacity: 0, x: 16, scale: 0.96 }}
            animate={{ opacity: 1, x: 0, scale: 1 }}
            exit={{ opacity: 0, x: 16, scale: 0.96 }}
            transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
            onClick={() => dismiss(t.id)}
          >
            <span className={styles.glyph}>{t.glyph ?? "·"}</span>
            <div className={styles.body}>
              <div className={styles.title}>{t.title}</div>
              {t.body && <div className={styles.bodyText}>{t.body}</div>}
            </div>
            {t.actions && t.actions.length > 0 ? (
              <div className={styles.actions}>
                {t.actions.map((a, i) => (
                  <button
                    key={i}
                    className={`${styles.action} ${
                      a.variant === "primary" ? styles.actionPrimary : ""
                    }`}
                    onClick={(e) => {
                      e.stopPropagation();
                      a.run();
                      dismiss(t.id);
                    }}
                    type="button"
                  >
                    {a.label}
                  </button>
                ))}
              </div>
            ) : t.action ? (
              <button
                className={styles.action}
                onClick={(e) => {
                  e.stopPropagation();
                  t.action?.run();
                  dismiss(t.id);
                }}
                type="button"
              >
                {t.action.label}
              </button>
            ) : null}
          </motion.div>
        ))}
      </AnimatePresence>
    </div>
  );
}
