import { useEffect, useRef, useState } from "react";
import styles from "./styles.module.css";

interface Props {
  initialUrl?: string;
  onTitleChange?: (title: string) => void;
}

const QUICK_PICKS = [
  "http://localhost:3000",
  "http://localhost:5173",
  "http://localhost:8080",
  "http://localhost:1420",
  "about:blank",
];

function normalizeUrl(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return "about:blank";
  if (/^(https?|file|about):/i.test(trimmed)) return trimmed;
  if (/^localhost(:|$)/i.test(trimmed)) return `http://${trimmed}`;
  if (/^\d+\.\d+\.\d+\.\d+/.test(trimmed)) return `http://${trimmed}`;
  return `https://${trimmed}`;
}

export default function BrowserPane({
  initialUrl = "http://localhost:3000",
  onTitleChange,
}: Props) {
  const [url, setUrl] = useState(initialUrl);
  const [draftUrl, setDraftUrl] = useState(initialUrl);
  const [reloadKey, setReloadKey] = useState(0);
  const [loading, setLoading] = useState(true);
  const iframeRef = useRef<HTMLIFrameElement>(null);

  useEffect(() => {
    setDraftUrl(url);
    setLoading(true);
    try {
      const u = new URL(url);
      onTitleChange?.(u.host || u.protocol);
    } catch {
      onTitleChange?.("browser");
    }
  }, [url, onTitleChange]);

  const go = () => {
    setUrl(normalizeUrl(draftUrl));
    setReloadKey((k) => k + 1);
  };

  const reload = () => {
    setReloadKey((k) => k + 1);
    setLoading(true);
  };

  return (
    <div className={styles.root}>
      <div className={styles.chrome}>
        <button
          className={styles.chromeBtn}
          onClick={reload}
          title="Reload"
          type="button"
        >
          ↻
        </button>
        <input
          className={styles.urlBar}
          value={draftUrl}
          onChange={(e) => setDraftUrl(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              go();
            }
          }}
          spellCheck={false}
          placeholder="enter URL (defaults to https://) — Enter to go"
        />
        <button
          className={styles.chromeBtnPrimary}
          onClick={go}
          title="Go"
          type="button"
        >
          go
        </button>
      </div>

      <div className={styles.picks}>
        <span className={styles.picksLabel}>quick:</span>
        {QUICK_PICKS.map((u) => (
          <button
            key={u}
            className={`${styles.pickBtn} ${url === u ? styles.pickBtnActive : ""}`}
            onClick={() => {
              setUrl(u);
              setReloadKey((k) => k + 1);
            }}
            type="button"
          >
            {u.replace(/^https?:\/\//, "")}
          </button>
        ))}
      </div>

      <div className={styles.frameWrap}>
        {loading && (
          <div className={styles.loadingBar}>
            <div className={styles.loadingFill} />
          </div>
        )}
        <iframe
          key={`${url}-${reloadKey}`}
          ref={iframeRef}
          className={styles.frame}
          src={url}
          title="Saarthi embedded browser"
          onLoad={() => setLoading(false)}
          sandbox="allow-same-origin allow-scripts allow-forms allow-popups allow-modals allow-downloads allow-pointer-lock"
        />
      </div>

      <div className={styles.statusBar}>
        <span className={loading ? styles.dotLoading : styles.dotReady} />
        <span className={styles.statusUrl}>{url}</span>
        <span className={styles.statusHint}>
          frame may refuse to load if the site sets X-Frame-Options
        </span>
      </div>
    </div>
  );
}
