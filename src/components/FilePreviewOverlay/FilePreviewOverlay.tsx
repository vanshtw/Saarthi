import { useEffect, useState } from "react";
import { motion } from "framer-motion";
import {
  readFileText,
  readFileBase64,
  isImagePath,
  type FileText,
  type FileBase64,
} from "@/lib/files";
import { altPath } from "@/lib/paths";
import { copyToClipboard } from "@/lib/exporter";
import { toast } from "@/lib/toast";
import styles from "./styles.module.css";

interface Props {
  path: string;
  onClose: () => void;
}

type State =
  | { kind: "loading" }
  | { kind: "text"; file: FileText }
  | { kind: "image"; file: FileBase64 }
  | { kind: "error"; message: string };

export default function FilePreviewOverlay({ path, onClose }: Props) {
  const [state, setState] = useState<State>({ kind: "loading" });

  useEffect(() => {
    let cancelled = false;
    setState({ kind: "loading" });
    (async () => {
      try {
        // Translate WSL paths to Windows since the Rust process is on Win
        const alt = altPath(path);
        const readPath = alt?.kind === "win" ? alt.path : path;
        if (isImagePath(readPath)) {
          const file = await readFileBase64(readPath);
          if (cancelled) return;
          setState({ kind: "image", file });
        } else {
          const file = await readFileText(readPath);
          if (cancelled) return;
          setState({ kind: "text", file });
        }
      } catch (e) {
        if (cancelled) return;
        setState({ kind: "error", message: String(e) });
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [path]);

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

  const handleCopy = async () => {
    if (state.kind !== "text") return;
    const ok = await copyToClipboard(state.file.text);
    if (ok) {
      toast.success("file copied", `${state.file.path}`);
    } else {
      toast.error("copy failed");
    }
  };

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
          <div className={styles.headText}>
            <div className={styles.title}>{filename(path)}</div>
            <div className={styles.subtitle}>{path}</div>
          </div>
          <div className={styles.headActions}>
            {state.kind === "text" && !state.file.isBinary && (
              <button
                className={styles.iconBtn}
                onClick={handleCopy}
                title="Copy file contents"
                type="button"
              >
                ⎘
              </button>
            )}
            <button
              className={styles.closeBtn}
              onClick={onClose}
              type="button"
            >
              ✕
            </button>
          </div>
        </header>

        <div className={styles.body}>
          {state.kind === "loading" && (
            <div className={styles.placeholder}>loading…</div>
          )}
          {state.kind === "error" && (
            <div className={styles.errorBox}>
              <div className={styles.errorTitle}>couldn't read file</div>
              <div className={styles.errorBody}>{state.message}</div>
            </div>
          )}
          {state.kind === "text" && state.file.isBinary && (
            <div className={styles.placeholder}>
              binary file ({formatBytes(state.file.size)}) — no preview
            </div>
          )}
          {state.kind === "text" && !state.file.isBinary && (
            <FileBody file={state.file} />
          )}
          {state.kind === "image" && (
            <div className={styles.imageWrap}>
              <img
                src={state.file.dataUrl}
                alt={path}
                className={styles.image}
              />
            </div>
          )}
        </div>

        {state.kind === "text" && (
          <footer className={styles.foot}>
            <span>{formatBytes(state.file.size)}</span>
            <span className={styles.sep}>·</span>
            <span>
              {state.file.text.split("\n").length} line
              {state.file.text.split("\n").length === 1 ? "" : "s"}
            </span>
            {state.file.truncated && (
              <>
                <span className={styles.sep}>·</span>
                <span className={styles.truncated}>truncated to 256 KB</span>
              </>
            )}
            <span className={styles.flex} />
            <kbd>Esc</kbd>
            <span>close</span>
          </footer>
        )}
        {state.kind === "image" && (
          <footer className={styles.foot}>
            <span>{formatBytes(state.file.size)}</span>
            <span className={styles.sep}>·</span>
            <span>{state.file.mime}</span>
            <span className={styles.flex} />
            <kbd>Esc</kbd>
            <span>close</span>
          </footer>
        )}
      </motion.div>
    </motion.div>
  );
}

function FileBody({ file }: { file: FileText }) {
  const lines = file.text.split("\n");
  return (
    <div className={styles.fileBody}>
      <table className={styles.table}>
        <tbody>
          {lines.map((line, i) => (
            <tr key={i} className={styles.line}>
              <td className={styles.gutter}>{i + 1}</td>
              <td className={styles.code}>{line || " "}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function filename(path: string): string {
  const norm = path.replace(/\\/g, "/");
  const i = norm.lastIndexOf("/");
  return i >= 0 ? norm.slice(i + 1) : norm;
}

function formatBytes(n: number): string {
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
  return `${(n / 1024 / 1024).toFixed(2)} MB`;
}
