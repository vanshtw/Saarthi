import { useEffect, useMemo, useRef, useState } from "react";
import { motion } from "framer-motion";
import * as quota from "@/lib/quota";
import styles from "./styles.module.css";

interface Props {
  onClose: () => void;
}

export default function QuotaOverlay({ onClose }: Props) {
  const [tick, setTick] = useState(0);

  // Refresh subscriptions + relative-time tick every 30s.
  useEffect(() => {
    const unsub = quota.subscribe(() => setTick((t) => t + 1));
    const t = setInterval(() => setTick((v) => v + 1), 30_000);
    return () => {
      unsub();
      clearInterval(t);
    };
  }, []);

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

  const rows = useMemo(() => {
    return quota.TRACKED_AGENTS.map((spec) => ({
      spec,
      usage: quota.getUsage(spec.agent),
    }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tick]);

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
        transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
      >
        <header className={styles.head}>
          <div>
            <div className={styles.title}>Quota</div>
            <div className={styles.subtitle}>
              per-agent spend vs. limit · resets automatically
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

        <div className={styles.body}>
          {rows.map(({ spec, usage }) => (
            <QuotaCard key={spec.agent} spec={spec} usage={usage} />
          ))}
        </div>

        <footer className={styles.foot}>
          <kbd>Esc</kbd>
          <span>close</span>
          <span className={styles.flex} />
          <span className={styles.muted}>
            costs recorded from agents' own usage blocks · click a
            limit to edit
          </span>
        </footer>
      </motion.div>
    </motion.div>
  );
}

function QuotaCard({
  spec,
  usage,
}: {
  spec: quota.AgentQuotaSpec;
  usage: quota.AgentUsage | null;
}) {
  const limit = usage?.limit ?? spec.defaultLimit;
  const used = usage?.cost ?? 0;
  const remaining = Math.max(0, limit - used);
  const pct = limit > 0 ? Math.min(100, (used / limit) * 100) : 0;
  const periodLabel = spec.period === "weekly" ? "Weekly limit" : "Monthly limit";
  const resetInfo = usage
    ? quota.formatResetDate(usage.resetsAt, usage.period)
    : "";
  const sync = quota.formatRelative(usage?.lastSyncedAt ?? null);

  return (
    <section
      className={styles.card}
      style={{ ["--card-accent" as string]: spec.accent }}
    >
      <header className={styles.cardHead}>
        <div className={styles.identity}>
          <span className={styles.icon}>{spec.iconGlyph}</span>
          <div className={styles.identityText}>
            <div className={styles.name}>{spec.displayName}</div>
            <div className={styles.sync}>
              {usage?.lastSyncedAt ? `Synced ${sync}` : "No data yet"}
            </div>
          </div>
        </div>
      </header>

      <div className={styles.numbers}>
        <Stat label="used" value={`$${used.toFixed(2)}`} accent />
        <Stat
          label={periodLabel.toLowerCase()}
          value={
            <EditableLimit
              agent={spec.agent}
              value={limit}
            />
          }
        />
        <Stat
          label="remaining"
          value={`$${remaining.toFixed(2)}`}
        />
      </div>

      <div className={styles.barRow}>
        <span className={styles.barLabel}>utilization</span>
        <span className={styles.barPct}>{pct.toFixed(1)}%</span>
      </div>
      <div className={styles.barTrack}>
        <div
          className={styles.barFill}
          style={{ width: `${pct}%` }}
        />
      </div>

      <footer className={styles.cardFoot}>
        <span className={styles.badge}>USD</span>
        <span className={styles.resetInfo}>{resetInfo}</span>
        {usage && usage.tokens > 0 && (
          <>
            <span className={styles.sep}>·</span>
            <span className={styles.tokens}>
              {formatTokens(usage.tokens)} tokens
            </span>
          </>
        )}
      </footer>
    </section>
  );
}

function Stat({
  label,
  value,
  accent,
}: {
  label: string;
  value: React.ReactNode;
  accent?: boolean;
}) {
  return (
    <div className={styles.stat}>
      <div className={styles.statLabel}>{label}</div>
      <div
        className={`${styles.statValue} ${
          accent ? styles.statValueAccent : ""
        }`}
      >
        {value}
      </div>
    </div>
  );
}

function EditableLimit({
  agent,
  value,
}: {
  agent: import("@/lib/agents").AgentId;
  value: number;
}) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(value.toFixed(2));
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    setDraft(value.toFixed(2));
  }, [value]);

  useEffect(() => {
    if (editing) {
      inputRef.current?.focus();
      inputRef.current?.select();
    }
  }, [editing]);

  const commit = () => {
    const parsed = parseFloat(draft);
    if (Number.isFinite(parsed) && parsed > 0) {
      quota.setLimit(agent, parsed);
    } else {
      setDraft(value.toFixed(2));
    }
    setEditing(false);
  };

  if (editing) {
    return (
      <span className={styles.editWrap}>
        <span className={styles.editDollar}>$</span>
        <input
          ref={inputRef}
          className={styles.editInput}
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onBlur={commit}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              commit();
            } else if (e.key === "Escape") {
              setDraft(value.toFixed(2));
              setEditing(false);
            }
          }}
        />
      </span>
    );
  }

  return (
    <button
      className={styles.limitBtn}
      onClick={() => setEditing(true)}
      type="button"
      title="Click to edit limit"
    >
      ${value.toFixed(2)}
    </button>
  );
}

function formatTokens(n: number): string {
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(2)}M`;
  if (n >= 1000) return `${(n / 1000).toFixed(1)}k`;
  return String(n);
}
