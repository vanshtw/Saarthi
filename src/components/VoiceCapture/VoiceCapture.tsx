import { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { toast } from "@/lib/toast";
import styles from "./styles.module.css";

interface Props {
  /** Called with the final transcript once the user releases the key. */
  onTranscript: (text: string) => void;
}

/**
 * Push-to-talk voice dictation via the Web Speech API.
 *
 * Hold **Alt+M** to record. Release to send. The transcript is routed
 * through whatever `onTranscript` does with it (Saarthi routes it like
 * a Ctrl+L share — into the active or most-recent agent pane).
 *
 * Alt+Space was the original design but conflicts with Windows' window
 * menu shortcut, so Alt+M ("microphone") wins. The shortcut is also
 * advertised to the user via toast on first hint of failure.
 */
export default function VoiceCapture({ onTranscript }: Props) {
  const [listening, setListening] = useState(false);
  const [interim, setInterim] = useState("");
  const listeningRef = useRef(false);
  const interimRef = useRef("");
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const recogRef = useRef<any>(null);
  const supportRef = useRef<boolean | null>(null);

  useEffect(() => {
    const w = window as unknown as {
      SpeechRecognition?: unknown;
      webkitSpeechRecognition?: unknown;
    };
    supportRef.current = !!(w.SpeechRecognition || w.webkitSpeechRecognition);
  }, []);

  const stop = () => {
    if (recogRef.current) {
      try {
        recogRef.current.stop();
      } catch {
        // already stopping
      }
    }
  };

  const start = () => {
    const w = window as unknown as {
      SpeechRecognition?: new () => unknown;
      webkitSpeechRecognition?: new () => unknown;
    };
    const SR = w.SpeechRecognition || w.webkitSpeechRecognition;
    if (!SR) {
      toast.warn(
        "voice not supported",
        "Web Speech API unavailable in this WebView"
      );
      return;
    }
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const recog: any = new (SR as new () => unknown)();
    recog.continuous = false;
    recog.interimResults = true;
    recog.lang = "en-US";

    recog.onstart = () => {
      listeningRef.current = true;
      setListening(true);
      interimRef.current = "";
      setInterim("");
    };
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    recog.onresult = (e: any) => {
      let t = "";
      for (let i = 0; i < e.results.length; i++) {
        t += e.results[i][0].transcript;
      }
      interimRef.current = t;
      setInterim(t);
    };
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    recog.onerror = (e: any) => {
      listeningRef.current = false;
      setListening(false);
      if (e.error === "not-allowed") {
        toast.error(
          "microphone blocked",
          "grant permission in Windows settings"
        );
      } else if (e.error !== "no-speech" && e.error !== "aborted") {
        toast.error("voice error", String(e.error));
      }
    };
    recog.onend = () => {
      listeningRef.current = false;
      setListening(false);
      const t = interimRef.current.trim();
      interimRef.current = "";
      setInterim("");
      if (t) onTranscript(t);
    };

    try {
      recog.start();
      recogRef.current = recog;
    } catch (e) {
      toast.error("voice start failed", String(e));
    }
  };

  useEffect(() => {
    const onDown = (e: KeyboardEvent) => {
      if (
        e.altKey &&
        (e.key === "m" || e.key === "M") &&
        !listeningRef.current
      ) {
        e.preventDefault();
        start();
      }
    };
    const onUp = (e: KeyboardEvent) => {
      if (
        listeningRef.current &&
        (e.key === "m" || e.key === "M" || e.key === "Alt")
      ) {
        e.preventDefault();
        stop();
      }
    };

    window.addEventListener("keydown", onDown);
    window.addEventListener("keyup", onUp);
    return () => {
      window.removeEventListener("keydown", onDown);
      window.removeEventListener("keyup", onUp);
    };
  }, []);

  return (
    <AnimatePresence>
      {listening && (
        <motion.div
          className={styles.overlay}
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.18 }}
        >
          <motion.div
            className={styles.panel}
            initial={{ y: 10, scale: 0.96 }}
            animate={{ y: 0, scale: 1 }}
            exit={{ y: 10, scale: 0.96 }}
            transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
          >
            <div className={styles.ringWrap}>
              <span className={styles.ring} />
              <span className={styles.ringInner} />
              <span className={styles.mic}>🎙</span>
            </div>
            <div className={styles.title}>listening…</div>
            <div className={styles.hint}>release Alt+M to send</div>
            {interim && <div className={styles.transcript}>{interim}</div>}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
