import { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { getAgent, type AgentId } from "@/lib/agents";
import {
  type Block,
  type BlockParser,
  type FileEditBlock,
  type PlanBlock,
} from "@/lib/blockParser";
import { altPath } from "@/lib/paths";
import { blocksToMarkdown, copyToClipboard } from "@/lib/exporter";
import { extractPath } from "@/lib/files";
import { toast } from "@/lib/toast";
import DiffViewer from "@/components/DiffViewer/DiffViewer";
import styles from "./styles.module.css";

interface Props {
  parser: BlockParser;
  agentId: AgentId;
  paneTitle?: string;
  onClose: () => void;
  onPreviewFile?: (path: string) => void;
}

export default function AgentPanel({
  parser,
  agentId,
  paneTitle,
  onClose,
  onPreviewFile,
}: Props) {
  const agent = getAgent(agentId);
  const [blocks, setBlocks] = useState<Block[]>(() => parser.getBlocks());
  const [totalTokens, setTotalTokens] = useState(0);
  const [totalCost, setTotalCost] = useState(0);
  const [status, setStatus] = useState<"active" | "thinking" | "awaiting">(
    "active"
  );
  const scrollRef = useRef<HTMLDivElement>(null);
  const autoStickRef = useRef(true);
  const lastBlockCountRef = useRef(blocks.length);

  // Subscribe to parser events
  useEffect(() => {
    const unsub = parser.subscribe((next) => {
      setBlocks([...next]);

      // Aggregate usage
      let t = 0;
      let c = 0;
      let sawStatus = false;
      const tail = next.slice(-12);
      for (const b of next) {
        if (b.kind === "usage") {
          if (b.tokens) t += b.tokens;
          if (b.costUsd) c += b.costUsd;
        }
      }
      for (const b of tail) {
        if (b.kind === "status") sawStatus = true;
      }
      setTotalTokens(t);
      setTotalCost(c);
      setStatus(sawStatus ? "thinking" : "active");
    });
    return unsub;
  }, [parser]);

  // Auto-scroll to bottom on new blocks (if user hasn't scrolled up)
  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    if (blocks.length > lastBlockCountRef.current && autoStickRef.current) {
      el.scrollTop = el.scrollHeight;
    }
    lastBlockCountRef.current = blocks.length;
  }, [blocks]);

  const onScroll = () => {
    const el = scrollRef.current;
    if (!el) return;
    const atBottom = el.scrollHeight - el.scrollTop - el.clientHeight < 24;
    autoStickRef.current = atBottom;
  };

  const accent = agent?.color ?? "var(--saffron)";

  return (
    <motion.aside
      className={styles.panel}
      initial={{ x: 40, opacity: 0 }}
      animate={{ x: 0, opacity: 1 }}
      exit={{ x: 40, opacity: 0 }}
      transition={{ duration: 0.35, ease: [0.16, 1, 0.3, 1] }}
      style={{ ["--agent-accent" as string]: accent }}
    >
      {/* Header */}
      <header className={styles.header}>
        <div className={styles.identity}>
          <span className={styles.icon}>{agent?.iconGlyph ?? "•"}</span>
          <div className={styles.identityText}>
            <div className={styles.name}>{agent?.displayName ?? agentId}</div>
            <div className={styles.statusRow}>
              <StatusDot status={status} />
              <span className={styles.statusText}>
                {status === "thinking"
                  ? "thinking…"
                  : status === "awaiting"
                  ? "awaiting input"
                  : "session active"}
              </span>
            </div>
          </div>
        </div>
        <div className={styles.headerActions}>
          <button
            className={styles.headerBtn}
            onClick={async () => {
              const md = blocksToMarkdown(blocks, {
                agent,
                paneTitle,
              });
              const ok = await copyToClipboard(md);
              if (ok) {
                toast.success(
                  "transcript copied",
                  `${blocks.length} block${blocks.length === 1 ? "" : "s"} as markdown`
                );
              } else {
                toast.error("copy failed", "clipboard API blocked");
              }
            }}
            title="Copy transcript as markdown"
            type="button"
            disabled={blocks.length === 0}
          >
            ⎘
          </button>
          <button
            className={styles.closeBtn}
            onClick={onClose}
            title="Close panel"
            type="button"
          >
            ✕
          </button>
        </div>
      </header>

      {/* Cost / token strip */}
      <div className={styles.meter}>
        <div className={styles.meterCell}>
          <div className={styles.meterLabel}>tokens</div>
          <div className={styles.meterValue}>{formatTokens(totalTokens)}</div>
        </div>
        <div className={styles.meterCell}>
          <div className={styles.meterLabel}>cost</div>
          <div className={styles.meterValue}>${totalCost.toFixed(3)}</div>
        </div>
        <div className={styles.meterCell}>
          <div className={styles.meterLabel}>blocks</div>
          <div className={styles.meterValue}>{blocks.length}</div>
        </div>
      </div>

      {/* Block stream */}
      <div
        className={styles.stream}
        ref={scrollRef}
        onScroll={onScroll}
      >
        {blocks.length === 0 && (
          <div className={styles.empty}>
            <div className={styles.emptyGlyph}>{agent?.iconGlyph}</div>
            <div className={styles.emptyTitle}>session starting…</div>
            <div className={styles.emptyHint}>
              Ask the agent something. Tool calls, plans, and edits will
              appear here as structured blocks.
            </div>
          </div>
        )}

        <AnimatePresence initial={false}>
          {blocks.map((b) => (
            <motion.div
              key={b.id}
              initial={{ opacity: 0, y: 6, scale: 0.98 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
            >
              <BlockView
                block={b}
                parser={parser}
                onPreviewFile={onPreviewFile}
              />
            </motion.div>
          ))}
        </AnimatePresence>
      </div>
    </motion.aside>
  );
}

// ──────────────────────────────────────────────────────────────────
// Block renderer
// ──────────────────────────────────────────────────────────────────

function BlockView({
  block,
  parser,
  onPreviewFile,
}: {
  block: Block;
  parser: BlockParser;
  onPreviewFile?: (path: string) => void;
}) {
  switch (block.kind) {
    case "tool-call": {
      const alt = block.args ? altPath(block.args.trim()) : null;
      const detected = block.args ? extractPath(block.args) : null;
      return (
        <div className={`${styles.block} ${styles.blockTool}`}>
          <span className={styles.blockGlyph}>{toolGlyph(block.tool)}</span>
          <div className={styles.blockBody}>
            <div className={styles.blockTitle}>{block.tool}</div>
            {block.args && (
              <div className={styles.blockArgs}>
                {detected && onPreviewFile ? (
                  <ClickablePath
                    fullText={block.args}
                    path={detected}
                    onClick={() => onPreviewFile(detected)}
                  />
                ) : (
                  block.args
                )}
              </div>
            )}
            {alt && (
              <div className={styles.altPath} title={`${alt.kind} form`}>
                <span className={styles.altPathTag}>
                  {alt.kind === "win" ? "win" : "wsl"}
                </span>
                <span>{alt.path}</span>
              </div>
            )}
          </div>
        </div>
      );
    }

    case "plan":
      return <PlanCard block={block} parser={parser} />;

    case "file-edit":
      return <FileEditCard block={block} onPreviewFile={onPreviewFile} />;

    case "user-input":
      return (
        <div className={`${styles.block} ${styles.blockUser}`}>
          <span className={styles.blockGlyph}>›</span>
          <div className={styles.blockBody}>
            <div className={styles.blockUserText}>{block.text}</div>
          </div>
        </div>
      );

    case "status":
      return (
        <div className={`${styles.block} ${styles.blockStatus}`}>
          <span className={styles.blockGlyph}>⠋</span>
          <div className={styles.blockBody}>
            <div className={styles.blockStatusText}>{block.text}</div>
          </div>
        </div>
      );

    case "prompt":
      return (
        <div className={`${styles.block} ${styles.blockPrompt}`}>
          <span className={styles.blockGlyph}>?</span>
          <div className={styles.blockBody}>
            <div className={styles.blockTitle}>{block.text}</div>
          </div>
        </div>
      );

    case "usage":
      // Already aggregated in the header; render compactly.
      return (
        <div className={`${styles.block} ${styles.blockUsage}`}>
          <span className={styles.blockGlyph}>∑</span>
          <div className={styles.blockBody}>
            <div className={styles.blockTitle}>usage</div>
            <div className={styles.blockArgs}>
              {block.tokens ? `${formatTokens(block.tokens)} tokens` : ""}
              {block.tokens && block.costUsd ? "  ·  " : ""}
              {block.costUsd ? `$${block.costUsd.toFixed(3)}` : ""}
            </div>
          </div>
        </div>
      );

    case "message":
    default: {
      const lines = (block as { lines?: string[] }).lines ?? [];
      if (lines.length === 0) return null;
      return (
        <div className={`${styles.block} ${styles.blockMessage}`}>
          <div className={styles.blockBody}>
            <pre className={styles.blockMessageText}>
              {lines.join("\n")}
            </pre>
          </div>
        </div>
      );
    }
  }
}

function FileEditCard({
  block,
  onPreviewFile,
}: {
  block: FileEditBlock;
  onPreviewFile?: (path: string) => void;
}) {
  const [expanded, setExpanded] = useState(false);
  const alt = altPath(block.path);
  const diffPath = alt?.kind === "win" ? alt.path : block.path;

  return (
    <div
      className={`${styles.block} ${styles.blockEdit} ${
        expanded ? styles.blockEditExpanded : ""
      }`}
    >
      <button
        className={styles.editHeader}
        onClick={() => setExpanded((v) => !v)}
        type="button"
        aria-expanded={expanded}
      >
        <span className={styles.blockGlyph}>✏️</span>
        <div className={styles.blockBody}>
          <div className={styles.blockTitle}>{block.path}</div>
          {alt && (
            <div className={styles.altPath} title={`${alt.kind} form`}>
              <span className={styles.altPathTag}>
                {alt.kind === "win" ? "win" : "wsl"}
              </span>
              <span>{alt.path}</span>
            </div>
          )}
          <div className={styles.editStats}>
            <span className={styles.added}>+{block.added}</span>
            <span className={styles.removed}>−{block.removed}</span>
            {onPreviewFile && (
              <span
                className={styles.editAction}
                onClick={(e) => {
                  e.stopPropagation();
                  onPreviewFile(diffPath);
                }}
                role="button"
                title="Preview file content"
              >
                preview ↗
              </span>
            )}
            <span className={styles.editExpandHint}>
              {expanded ? "hide diff ▴" : "view diff ▾"}
            </span>
          </div>
        </div>
      </button>
      {expanded && <DiffViewer filePath={diffPath} />}
    </div>
  );
}

function ClickablePath({
  fullText,
  path,
  onClick,
}: {
  fullText: string;
  path: string;
  onClick: () => void;
}) {
  const idx = fullText.indexOf(path);
  if (idx < 0) {
    return (
      <span className={styles.argsClickable} onClick={onClick} role="button">
        {fullText}
      </span>
    );
  }
  const before = fullText.slice(0, idx);
  const after = fullText.slice(idx + path.length);
  return (
    <span>
      {before}
      <span
        className={styles.argsClickable}
        onClick={(e) => {
          e.stopPropagation();
          onClick();
        }}
        role="button"
        title="Preview file"
      >
        {path}
      </span>
      {after}
    </span>
  );
}

function PlanCard({
  block,
  parser,
}: {
  block: PlanBlock;
  parser: BlockParser;
}) {
  const decided = block.approved || block.rejected;
  return (
    <div className={`${styles.block} ${styles.blockPlan}`}>
      <div className={styles.planHeader}>
        <span className={styles.blockGlyph}>📋</span>
        <span className={styles.blockTitle}>plan</span>
        {decided && (
          <span
            className={`${styles.planBadge} ${
              block.approved ? styles.planBadgeOk : styles.planBadgeNo
            }`}
          >
            {block.approved ? "approved" : "rejected"}
          </span>
        )}
      </div>
      <ol className={styles.planList}>
        {block.items.map((item, i) => (
          <li key={i}>{item}</li>
        ))}
      </ol>
      {!decided && (
        <div className={styles.planActions}>
          <button
            className={`${styles.planBtn} ${styles.planBtnApprove}`}
            onClick={() => parser.setPlanApproval(block.id, true)}
            type="button"
          >
            Approve
          </button>
          <button
            className={`${styles.planBtn} ${styles.planBtnReject}`}
            onClick={() => parser.setPlanApproval(block.id, false)}
            type="button"
          >
            Reject
          </button>
        </div>
      )}
    </div>
  );
}

function StatusDot({
  status,
}: {
  status: "active" | "thinking" | "awaiting";
}) {
  const cls =
    status === "thinking"
      ? styles.dotThinking
      : status === "awaiting"
      ? styles.dotAwaiting
      : styles.dotActive;
  return <span className={`${styles.dot} ${cls}`} />;
}

// ──────────────────────────────────────────────────────────────────
// Helpers
// ──────────────────────────────────────────────────────────────────

function toolGlyph(tool: string): string {
  const t = tool.toLowerCase();
  if (t.startsWith("read")) return "📖";
  if (t.startsWith("edit") || t.startsWith("write")) return "✏️";
  if (t.startsWith("bash") || t.startsWith("shell")) return "🐚";
  if (t.startsWith("grep") || t.startsWith("search")) return "🔍";
  if (t.startsWith("glob") || t.startsWith("find")) return "📁";
  if (t.startsWith("webfetch") || t.startsWith("fetch")) return "🌐";
  if (t.startsWith("websearch")) return "🔭";
  if (t.startsWith("task")) return "📋";
  return "◇";
}

function formatTokens(n: number): string {
  if (!n) return "0";
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(2)}M`;
  if (n >= 1000) return `${(n / 1000).toFixed(1)}k`;
  return String(n);
}
