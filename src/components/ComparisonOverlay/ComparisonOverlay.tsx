import { useEffect, useMemo, useRef, useState } from "react";
import { motion } from "framer-motion";
import { type Pane } from "@/lib/panes";
import { getAgent } from "@/lib/agents";
import { type Block } from "@/lib/blockParser";
import styles from "./styles.module.css";

interface Props {
  panes: Pane[];
  /** Initial selection — typically broadcastIds + active, or all agents. */
  initialSelection: string[];
  onClose: () => void;
}

const MAX_BLOCKS_PER_COL = 80; // recent tail; older blocks are out of frame anyway

export default function ComparisonOverlay({
  panes,
  initialSelection,
  onClose,
}: Props) {
  // Only agent panes can participate; non-agent shells have no structured
  // blocks to compare against.
  const eligible = useMemo(
    () => panes.filter((p) => p.agent && p.kind === "terminal"),
    [panes]
  );

  const [selectedIds, setSelectedIds] = useState<Set<string>>(() => {
    const s = new Set<string>();
    for (const id of initialSelection) {
      if (eligible.some((p) => p.id === id)) s.add(id);
    }
    if (s.size === 0) {
      // Fallback: all eligible agent panes
      for (const p of eligible) s.add(p.id);
    }
    return s;
  });

  // Map paneId → latest block tail. We mirror each parser's getBlocks()
  // into this map so renders are decoupled from the parser's internal
  // mutation semantics (parser sometimes mutates last block in place).
  const [blocksByPane, setBlocksByPane] = useState<Map<string, Block[]>>(
    () => new Map()
  );

  // Subscribe to each selected pane's parser. Resubscribes when the
  // selection set changes.
  useEffect(() => {
    const unsubs: Array<() => void> = [];
    const seed = new Map<string, Block[]>();
    for (const id of selectedIds) {
      const pane = eligible.find((p) => p.id === id);
      if (!pane) continue;
      seed.set(id, [...pane.parser.getBlocks().slice(-MAX_BLOCKS_PER_COL)]);
      const unsub = pane.parser.subscribe((blocks) => {
        setBlocksByPane((prev) => {
          const next = new Map(prev);
          next.set(id, [...blocks.slice(-MAX_BLOCKS_PER_COL)]);
          return next;
        });
      });
      unsubs.push(unsub);
    }
    setBlocksByPane(seed);
    return () => unsubs.forEach((u) => u());
  }, [selectedIds, eligible]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        onClose();
        return;
      }
      if (
        (e.ctrlKey || e.metaKey) &&
        e.shiftKey &&
        (e.key === "c" || e.key === "C")
      ) {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [onClose]);

  const toggle = (id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) {
        if (next.size > 1) next.delete(id);
      } else {
        next.add(id);
      }
      return next;
    });
  };

  const selectedPanes = useMemo(
    () => eligible.filter((p) => selectedIds.has(p.id)),
    [eligible, selectedIds]
  );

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
            <div className={styles.title}>Comparison</div>
            <div className={styles.subtitle}>
              {selectedPanes.length} pane{selectedPanes.length === 1 ? "" : "s"}{" "}
              · live structured output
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

        <div className={styles.toggleRow}>
          {eligible.length === 0 ? (
            <span className={styles.empty}>
              no agent panes to compare — spawn at least one Claude/Codex pane
            </span>
          ) : (
            eligible.map((p) => {
              const agent = p.agent ? getAgent(p.agent) : null;
              const isSel = selectedIds.has(p.id);
              return (
                <button
                  key={p.id}
                  className={`${styles.toggleBtn} ${
                    isSel ? styles.toggleBtnActive : ""
                  }`}
                  style={{
                    ["--toggle-accent" as string]:
                      agent?.color ?? "var(--saffron)",
                  }}
                  onClick={() => toggle(p.id)}
                  type="button"
                >
                  <span className={styles.toggleGlyph}>
                    {agent?.iconGlyph ?? "▤"}
                  </span>
                  <span>{p.customTitle ?? p.title}</span>
                </button>
              );
            })
          )}
        </div>

        <div className={styles.columns}>
          {selectedPanes.length === 0 ? (
            <div className={styles.placeholder}>
              pick at least one pane above to start comparing
            </div>
          ) : (
            selectedPanes.map((p) => {
              const blocks = blocksByPane.get(p.id) ?? [];
              const agent = p.agent ? getAgent(p.agent) : null;
              return (
                <Column
                  key={p.id}
                  pane={p}
                  agent={agent}
                  blocks={blocks}
                  width={`${100 / selectedPanes.length}%`}
                />
              );
            })
          )}
        </div>

        <footer className={styles.foot}>
          <kbd>Esc</kbd>
          <span>close</span>
          <span className={styles.sep}>·</span>
          <span>click a pane chip to include / exclude</span>
          <span className={styles.flex} />
          <span className={styles.muted}>
            live · auto-updates as agents respond
          </span>
        </footer>
      </motion.div>
    </motion.div>
  );
}

function Column({
  pane,
  agent,
  blocks,
  width,
}: {
  pane: Pane;
  agent: ReturnType<typeof getAgent> | null;
  blocks: Block[];
  width: string;
}) {
  const scrollRef = useRef<HTMLDivElement>(null);
  const stickyRef = useRef(true);
  const lastCountRef = useRef(blocks.length);

  // Auto-scroll to bottom on new blocks unless user scrolled up.
  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    if (blocks.length > lastCountRef.current && stickyRef.current) {
      el.scrollTop = el.scrollHeight;
    }
    lastCountRef.current = blocks.length;
  }, [blocks]);

  const onScroll = () => {
    const el = scrollRef.current;
    if (!el) return;
    const atBottom = el.scrollHeight - el.scrollTop - el.clientHeight < 32;
    stickyRef.current = atBottom;
  };

  const accent = agent?.color ?? "var(--saffron)";

  return (
    <div
      className={styles.col}
      style={{
        width,
        ["--col-accent" as string]: accent,
      }}
    >
      <div className={styles.colHead}>
        <span className={styles.colGlyph}>{agent?.iconGlyph ?? "▤"}</span>
        <div className={styles.colHeadText}>
          <div className={styles.colName}>
            {agent?.displayName ?? pane.title}
          </div>
          <div className={styles.colMeta}>
            {pane.customTitle ?? pane.title} · {blocks.length} block
            {blocks.length === 1 ? "" : "s"}
          </div>
        </div>
      </div>
      <div className={styles.colStream} ref={scrollRef} onScroll={onScroll}>
        {blocks.length === 0 ? (
          <div className={styles.colEmpty}>no output yet</div>
        ) : (
          blocks.map((b) => <ColBlock key={b.id} block={b} />)
        )}
      </div>
    </div>
  );
}

function ColBlock({ block }: { block: Block }) {
  switch (block.kind) {
    case "tool-call":
      return (
        <div className={`${styles.block} ${styles.blockTool}`}>
          <span className={styles.blockGlyph}>◇</span>
          <div className={styles.blockBody}>
            <div className={styles.blockTitle}>{block.tool}</div>
            {block.args && (
              <div className={styles.blockArgs}>{block.args}</div>
            )}
          </div>
        </div>
      );
    case "plan":
      return (
        <div className={`${styles.block} ${styles.blockPlan}`}>
          <div className={styles.blockTitle}>
            📋 plan · {block.items.length} step
            {block.items.length === 1 ? "" : "s"}
            {block.approved && (
              <span className={styles.blockBadge}>approved</span>
            )}
            {block.rejected && (
              <span
                className={`${styles.blockBadge} ${styles.blockBadgeRed}`}
              >
                rejected
              </span>
            )}
          </div>
          <ol className={styles.planList}>
            {block.items.slice(0, 6).map((item, i) => (
              <li key={i}>{item}</li>
            ))}
            {block.items.length > 6 && (
              <li className={styles.planMore}>
                +{block.items.length - 6} more…
              </li>
            )}
          </ol>
        </div>
      );
    case "file-edit":
      return (
        <div className={`${styles.block} ${styles.blockEdit}`}>
          <span className={styles.blockGlyph}>✏️</span>
          <div className={styles.blockBody}>
            <div className={styles.blockTitle}>{block.path}</div>
            <div className={styles.editStats}>
              <span className={styles.added}>+{block.added}</span>
              <span className={styles.removed}>−{block.removed}</span>
            </div>
          </div>
        </div>
      );
    case "user-input":
      return (
        <div className={`${styles.block} ${styles.blockUser}`}>
          <span className={styles.blockGlyph}>›</span>
          <div className={styles.blockUserText}>{block.text}</div>
        </div>
      );
    case "status":
      return (
        <div className={`${styles.block} ${styles.blockStatus}`}>
          <span className={styles.blockGlyph}>⠋</span>
          <span className={styles.blockStatusText}>{block.text}</span>
        </div>
      );
    case "usage":
      return (
        <div className={`${styles.block} ${styles.blockUsage}`}>
          <span className={styles.blockGlyph}>∑</span>
          <span>
            {block.tokens ? formatTokens(block.tokens) : ""}
            {block.tokens && block.costUsd != null ? " · " : ""}
            {block.costUsd != null ? `$${block.costUsd.toFixed(3)}` : ""}
          </span>
        </div>
      );
    case "prompt":
      return (
        <div className={`${styles.block} ${styles.blockPrompt}`}>
          <span className={styles.blockGlyph}>?</span>
          <span>{block.text}</span>
        </div>
      );
    case "message":
    default: {
      const lines = (block as { lines?: string[] }).lines ?? [];
      if (lines.length === 0) return null;
      return (
        <div className={`${styles.block} ${styles.blockMessage}`}>
          <pre className={styles.blockMessageText}>{lines.join("\n")}</pre>
        </div>
      );
    }
  }
}

function formatTokens(n: number): string {
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(2)}M`;
  if (n >= 1000) return `${(n / 1000).toFixed(1)}k`;
  return String(n);
}
