import { useEffect, useMemo, useState } from "react";
import { motion } from "framer-motion";
import {
  createBackup,
  serializeBackup,
  parseBackup,
  applyBackup,
  summarizeBackup,
  type Backup,
} from "@/lib/backup";
import { copyToClipboard } from "@/lib/exporter";
import { toast } from "@/lib/toast";
import styles from "./styles.module.css";

interface Props {
  onClose: () => void;
}

type Mode = "export" | "import";

export default function BackupOverlay({ onClose }: Props) {
  const [mode, setMode] = useState<Mode>("export");
  const [importText, setImportText] = useState("");
  const [importError, setImportError] = useState<string | null>(null);
  const [merge, setMerge] = useState(false);

  // Build the export payload on mount (and refresh if mode flips back).
  const backupJson = useMemo(() => {
    if (mode !== "export") return "";
    return serializeBackup(createBackup());
  }, [mode]);

  const exportSummary = useMemo(() => {
    if (mode !== "export") return "";
    try {
      return summarizeBackup(JSON.parse(backupJson));
    } catch {
      return "";
    }
  }, [backupJson, mode]);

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
    const ok = await copyToClipboard(backupJson);
    if (ok) {
      toast.success(
        "backup copied",
        `${Math.round(backupJson.length / 1024)} KB of saarthi state`
      );
    } else {
      toast.error("copy failed");
    }
  };

  const handleApply = () => {
    let parsed: Backup;
    try {
      parsed = parseBackup(importText);
    } catch (e) {
      setImportError(String(e instanceof Error ? e.message : e));
      return;
    }
    setImportError(null);
    const result = applyBackup(parsed, { merge });
    if (result.errors.length > 0) {
      toast.warn(
        `restored with ${result.errors.length} error${result.errors.length === 1 ? "" : "s"}`,
        result.errors[0]
      );
    } else {
      toast.success(
        merge ? "backup merged" : "backup restored",
        `${result.written} key${result.written === 1 ? "" : "s"} written`
      );
    }
    setTimeout(() => location.reload(), 800);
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
          <div>
            <div className={styles.title}>Backup &amp; restore</div>
            <div className={styles.subtitle}>
              one JSON of every saarthi.* localStorage key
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

        <div className={styles.modeRow}>
          <button
            className={`${styles.modeBtn} ${
              mode === "export" ? styles.modeBtnActive : ""
            }`}
            onClick={() => setMode("export")}
            type="button"
          >
            Export
          </button>
          <button
            className={`${styles.modeBtn} ${
              mode === "import" ? styles.modeBtnActive : ""
            }`}
            onClick={() => setMode("import")}
            type="button"
          >
            Import
          </button>
        </div>

        {mode === "export" ? (
          <div className={styles.body}>
            <div className={styles.meta}>
              <span className={styles.metaLabel}>contains</span>
              <span className={styles.metaValue}>{exportSummary || "—"}</span>
            </div>
            <textarea
              className={styles.textarea}
              value={backupJson}
              readOnly
              rows={16}
            />
            <div className={styles.actions}>
              <button
                className={styles.primaryBtn}
                onClick={handleCopy}
                type="button"
              >
                Copy to clipboard
              </button>
              <button
                className={styles.secondaryBtn}
                onClick={() => {
                  // Quick "save as" using a data: URL — opens a download
                  // dialog without needing a Tauri file dialog plugin.
                  const blob = new Blob([backupJson], {
                    type: "application/json",
                  });
                  const url = URL.createObjectURL(blob);
                  const a = document.createElement("a");
                  a.href = url;
                  a.download = `saarthi-backup-${new Date()
                    .toISOString()
                    .slice(0, 10)}.json`;
                  document.body.appendChild(a);
                  a.click();
                  document.body.removeChild(a);
                  URL.revokeObjectURL(url);
                }}
                type="button"
              >
                Save as file…
              </button>
            </div>
          </div>
        ) : (
          <div className={styles.body}>
            <textarea
              className={styles.textarea}
              placeholder="paste backup JSON here…"
              value={importText}
              onChange={(e) => {
                setImportText(e.target.value);
                setImportError(null);
              }}
              rows={16}
              autoFocus
            />
            {importError && (
              <div className={styles.errorBox}>
                <strong>can't restore:</strong> {importError}
              </div>
            )}
            <label className={styles.mergeRow}>
              <input
                type="checkbox"
                checked={merge}
                onChange={(e) => setMerge(e.target.checked)}
              />
              <span>
                Merge instead of replace
                <span className={styles.mergeHint}>
                  {" "}
                  · keeps existing keys not in the backup
                </span>
              </span>
            </label>
            <div className={styles.actions}>
              <button
                className={styles.primaryBtn}
                onClick={handleApply}
                disabled={!importText.trim()}
                type="button"
              >
                {merge ? "Merge" : "Restore"} & reload
              </button>
              <button
                className={styles.secondaryBtn}
                onClick={async () => {
                  try {
                    const text = await navigator.clipboard.readText();
                    setImportText(text);
                  } catch (e) {
                    toast.warn(
                      "couldn't read clipboard",
                      "paste manually instead"
                    );
                  }
                }}
                type="button"
              >
                Paste from clipboard
              </button>
            </div>
          </div>
        )}

        <footer className={styles.foot}>
          <kbd>Esc</kbd>
          <span>close</span>
          <span className={styles.flex} />
          <span className={styles.muted}>
            replace will clear all current saarthi state before restoring
          </span>
        </footer>
      </motion.div>
    </motion.div>
  );
}
