import { useEffect, useState } from "react";
import { fileDiff, parseUnifiedDiff, type ParsedDiff } from "@/lib/diff";
import styles from "./styles.module.css";

interface Props {
  filePath: string;
  /** When set, fetches diff against this base; otherwise HEAD. */
  base?: string;
}

type State =
  | { kind: "loading" }
  | { kind: "ready"; diff: ParsedDiff }
  | { kind: "error"; message: string };

export default function DiffViewer({ filePath, base }: Props) {
  const [state, setState] = useState<State>({ kind: "loading" });

  useEffect(() => {
    let cancelled = false;
    setState({ kind: "loading" });

    (async () => {
      try {
        const raw = await fileDiff(filePath, base);
        if (cancelled) return;
        const parsed = parseUnifiedDiff(raw);
        setState({ kind: "ready", diff: parsed });
      } catch (e) {
        if (cancelled) return;
        setState({ kind: "error", message: String(e) });
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [filePath, base]);

  if (state.kind === "loading") {
    return (
      <div className={styles.container}>
        <div className={styles.placeholder}>loading diff…</div>
      </div>
    );
  }

  if (state.kind === "error") {
    return (
      <div className={styles.container}>
        <div className={styles.errorBox}>
          <div className={styles.errorTitle}>can't load diff</div>
          <div className={styles.errorBody}>{state.message}</div>
        </div>
      </div>
    );
  }

  const { diff } = state;

  if (diff.isBinary) {
    return (
      <div className={styles.container}>
        <div className={styles.placeholder}>binary file — no diff</div>
      </div>
    );
  }

  if (diff.hunks.length === 0) {
    return (
      <div className={styles.container}>
        <div className={styles.placeholder}>
          no diff vs {base ?? "HEAD"} · file may be unchanged or untracked
        </div>
      </div>
    );
  }

  return (
    <div className={styles.container}>
      <div className={styles.summary}>
        <span className={styles.added}>+{diff.added}</span>
        <span className={styles.removed}>−{diff.removed}</span>
        {diff.isNewFile && <span className={styles.badge}>new file</span>}
        {diff.isDeletedFile && (
          <span className={styles.badgeDanger}>deleted</span>
        )}
        <span className={styles.flex} />
        <span className={styles.baseRef}>vs {base ?? "HEAD"}</span>
      </div>

      <div className={styles.hunks}>
        {diff.hunks.map((h, hi) => (
          <div key={hi} className={styles.hunk}>
            <div className={styles.hunkHeader}>{h.header}</div>
            <table className={styles.table}>
              <tbody>
                {h.lines.map((line, li) => (
                  <tr
                    key={li}
                    className={`${styles.line} ${lineClass(line.kind)}`}
                  >
                    <td className={styles.gutter}>
                      {line.oldNo ?? ""}
                    </td>
                    <td className={styles.gutter}>
                      {line.newNo ?? ""}
                    </td>
                    <td className={styles.marker}>
                      {markerFor(line.kind)}
                    </td>
                    <td className={styles.code}>{line.text}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ))}
      </div>
    </div>
  );
}

function lineClass(kind: string): string {
  if (kind === "added") return styles.lineAdded;
  if (kind === "removed") return styles.lineRemoved;
  if (kind === "meta") return styles.lineMeta;
  return styles.lineContext;
}

function markerFor(kind: string): string {
  if (kind === "added") return "+";
  if (kind === "removed") return "−";
  return " ";
}
