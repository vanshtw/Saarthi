import { useCallback, useEffect, useMemo, useState } from "react";
import { motion } from "framer-motion";
import * as pipelines from "@/lib/pipelines";
import { AGENTS, type AgentId } from "@/lib/agents";
import { BLOCK_KINDS } from "@/lib/pipelineRunner";
import { type BlockKind } from "@/lib/blockParser";
import styles from "./styles.module.css";

interface Props {
  onClose: () => void;
}

type Draft = {
  id?: string;
  name: string;
  description: string;
  source: pipelines.SourceFilter;
  blockKind: BlockKind;
  pattern: string;
  targetMode: "all-agents" | "all-others" | "agent";
  targetAgent: AgentId;
  body: string;
  autoSubmit: boolean;
  cooldownMs: number;
  enabled: boolean;
};

const EMPTY_DRAFT: Draft = {
  name: "",
  description: "",
  source: "any",
  blockKind: "plan",
  pattern: "",
  targetMode: "all-others",
  targetAgent: "claude-code",
  body: "",
  autoSubmit: false,
  cooldownMs: 30_000,
  enabled: true,
};

export default function PipelinesOverlay({ onClose }: Props) {
  const [tick, setTick] = useState(0);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [editing, setEditing] = useState<Draft | null>(null);

  const all = useMemo(() => pipelines.list(), [tick]);

  useEffect(() => {
    return pipelines.subscribe(() => setTick((t) => t + 1));
  }, []);

  useEffect(() => {
    if (selectedId && all.some((r) => r.id === selectedId)) return;
    setSelectedId(all[0]?.id ?? null);
  }, [all, selectedId]);

  const selected = useMemo(
    () => all.find((r) => r.id === selectedId) ?? null,
    [all, selectedId]
  );

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        if (editing) setEditing(null);
        else onClose();
      }
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [editing, onClose]);

  const startNew = useCallback(() => {
    setEditing({ ...EMPTY_DRAFT });
  }, []);

  const startEdit = useCallback((r: pipelines.PipelineRule) => {
    const targetMode: Draft["targetMode"] =
      typeof r.target === "string"
        ? r.target
        : "agent";
    const targetAgent: AgentId =
      typeof r.target === "object" ? r.target.agent : "claude-code";
    setEditing({
      id: r.id,
      name: r.name,
      description: r.description ?? "",
      source: r.source,
      blockKind: r.blockKind,
      pattern: r.pattern ?? "",
      targetMode,
      targetAgent,
      body: r.body,
      autoSubmit: r.autoSubmit,
      cooldownMs: r.cooldownMs,
      enabled: r.enabled,
    });
  }, []);

  const startClone = useCallback((r: pipelines.PipelineRule) => {
    const cloned = pipelines.clone(r.id);
    if (cloned) {
      setSelectedId(cloned.id);
      startEdit(cloned);
    }
  }, [startEdit]);

  const saveDraft = useCallback(() => {
    if (!editing) return;
    const target: pipelines.TargetSelector =
      editing.targetMode === "agent"
        ? { agent: editing.targetAgent }
        : editing.targetMode;
    if (editing.id) {
      pipelines.update(editing.id, {
        name: editing.name,
        description: editing.description,
        source: editing.source,
        blockKind: editing.blockKind,
        pattern: editing.pattern || undefined,
        target,
        body: editing.body,
        autoSubmit: editing.autoSubmit,
        cooldownMs: editing.cooldownMs,
        enabled: editing.enabled,
      });
      setSelectedId(editing.id);
    } else {
      const r = pipelines.create({
        name: editing.name,
        description: editing.description,
        source: editing.source,
        blockKind: editing.blockKind,
        pattern: editing.pattern || undefined,
        target,
        body: editing.body,
        autoSubmit: editing.autoSubmit,
        cooldownMs: editing.cooldownMs,
        enabled: editing.enabled,
      });
      setSelectedId(r.id);
    }
    setEditing(null);
  }, [editing]);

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
            <div className={styles.title}>Pipelines</div>
            <div className={styles.subtitle}>
              rules that make panes react to each other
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

        {editing ? (
          <PipelineEditor
            draft={editing}
            setDraft={setEditing}
            onSave={saveDraft}
            onCancel={() => setEditing(null)}
          />
        ) : (
          <div className={styles.bodyRow}>
            <aside className={styles.sidebar}>
              <div className={styles.sidebarHead}>
                <button
                  className={styles.newBtn}
                  onClick={startNew}
                  type="button"
                >
                  + new rule
                </button>
              </div>
              <div className={styles.list}>
                {all.length === 0 ? (
                  <div className={styles.empty}>no rules yet</div>
                ) : (
                  all.map((r) => {
                    const isSel = r.id === selectedId;
                    return (
                      <button
                        key={r.id}
                        className={`${styles.item} ${
                          isSel ? styles.itemSelected : ""
                        } ${!r.enabled ? styles.itemDisabled : ""}`}
                        onClick={() => setSelectedId(r.id)}
                        type="button"
                      >
                        <div className={styles.itemTitle}>
                          <span
                            className={`${styles.itemDot} ${
                              r.enabled ? styles.itemDotOn : ""
                            }`}
                          />
                          {r.name}
                          {r.builtin && (
                            <span className={styles.itemBadge}>built-in</span>
                          )}
                        </div>
                        <div className={styles.itemMeta}>
                          {pipelines.describeSource(r.source)}
                          {" · "}
                          {r.blockKind}
                          {" → "}
                          {pipelines.describeTarget(r.target)}
                        </div>
                        {r.fires > 0 && (
                          <div className={styles.itemStats}>
                            {r.fires} fire{r.fires === 1 ? "" : "s"}
                          </div>
                        )}
                      </button>
                    );
                  })
                )}
              </div>
            </aside>

            <main className={styles.preview}>
              {!selected ? (
                <div className={styles.previewEmpty}>
                  pick a rule, or click "+ new rule"
                </div>
              ) : (
                <PipelinePreview
                  rule={selected}
                  onEdit={() => startEdit(selected)}
                  onClone={() => startClone(selected)}
                  onToggle={() =>
                    pipelines.setEnabled(selected.id, !selected.enabled)
                  }
                  onDelete={() => {
                    if (pipelines.remove(selected.id)) {
                      setSelectedId(null);
                    }
                  }}
                />
              )}
            </main>
          </div>
        )}

        <footer className={styles.foot}>
          {editing ? (
            <>
              <kbd>Esc</kbd>
              <span>cancel</span>
              <span className={styles.flex} />
              <span className={styles.muted}>
                supports {`{{source_pane}}`}, {`{{block_summary}}`},{" "}
                {`{{block_text}}`}
              </span>
            </>
          ) : (
            <>
              <kbd>Esc</kbd>
              <span>close</span>
              <span className={styles.flex} />
              <span className={styles.muted}>
                {pipelines.countEnabled()} of {all.length} enabled
              </span>
            </>
          )}
        </footer>
      </motion.div>
    </motion.div>
  );
}

// ──────────────────────────────────────────────────────────────────
// Preview
// ──────────────────────────────────────────────────────────────────

function PipelinePreview({
  rule,
  onEdit,
  onClone,
  onToggle,
  onDelete,
}: {
  rule: pipelines.PipelineRule;
  onEdit: () => void;
  onClone: () => void;
  onToggle: () => void;
  onDelete: () => void;
}) {
  return (
    <>
      <div className={styles.previewHead}>
        <div>
          <div className={styles.previewName}>{rule.name}</div>
          {rule.description && (
            <div className={styles.previewDesc}>{rule.description}</div>
          )}
        </div>
        <div className={styles.previewActions}>
          <button
            className={`${styles.toggleBtn} ${
              rule.enabled ? styles.toggleBtnOn : ""
            }`}
            onClick={onToggle}
            type="button"
            title={rule.enabled ? "Disable" : "Enable"}
          >
            <span className={styles.toggleKnob} />
          </button>
          <button
            className={styles.actionBtn}
            onClick={onEdit}
            type="button"
          >
            edit
          </button>
          <button
            className={styles.actionBtn}
            onClick={onClone}
            type="button"
          >
            clone
          </button>
          {!rule.builtin && (
            <button
              className={`${styles.actionBtn} ${styles.actionBtnDanger}`}
              onClick={onDelete}
              type="button"
            >
              delete
            </button>
          )}
        </div>
      </div>

      <div className={styles.previewBody}>
        <section className={styles.section}>
          <div className={styles.sectionLabel}>trigger</div>
          <div className={styles.triggerLine}>
            <span className={styles.chip}>
              source: {pipelines.describeSource(rule.source)}
            </span>
            <span className={styles.chip}>block: {rule.blockKind}</span>
            {rule.pattern && (
              <span className={styles.chip}>
                pattern: <code>{rule.pattern}</code>
              </span>
            )}
            <span className={styles.chipMuted}>
              cooldown: {Math.round(rule.cooldownMs / 1000)}s
            </span>
          </div>
        </section>

        <section className={styles.section}>
          <div className={styles.sectionLabel}>action</div>
          <div className={styles.triggerLine}>
            <span className={styles.chip}>
              target: {pipelines.describeTarget(rule.target)}
            </span>
            {rule.autoSubmit && (
              <span className={styles.chip}>auto-submit</span>
            )}
          </div>
          <pre className={styles.bodyPre}>{rule.body}</pre>
        </section>

        <section className={styles.section}>
          <div className={styles.sectionLabel}>stats</div>
          <div className={styles.statsLine}>
            <span>
              <strong>{rule.fires}</strong> fire
              {rule.fires === 1 ? "" : "s"}
            </span>
            <span className={styles.sep}>·</span>
            <span>
              last:{" "}
              {rule.lastFiredAt
                ? formatRelative(rule.lastFiredAt)
                : "never"}
            </span>
          </div>
        </section>
      </div>
    </>
  );
}

// ──────────────────────────────────────────────────────────────────
// Editor
// ──────────────────────────────────────────────────────────────────

function PipelineEditor({
  draft,
  setDraft,
  onSave,
  onCancel,
}: {
  draft: Draft;
  setDraft: (d: Draft) => void;
  onSave: () => void;
  onCancel: () => void;
}) {
  const canSave = draft.name.trim().length > 0 && draft.body.length > 0;

  return (
    <div className={styles.editorBody}>
      <div className={styles.editorGrid}>
        <label className={styles.field}>
          <span className={styles.fieldLabel}>Name</span>
          <input
            className={styles.input}
            value={draft.name}
            onChange={(e) => setDraft({ ...draft, name: e.target.value })}
            placeholder="e.g. Plan → Review"
            autoFocus
          />
        </label>

        <label className={styles.field}>
          <span className={styles.fieldLabel}>Description (optional)</span>
          <input
            className={styles.input}
            value={draft.description}
            onChange={(e) =>
              setDraft({ ...draft, description: e.target.value })
            }
            placeholder="what this rule does"
          />
        </label>

        <label className={styles.field}>
          <span className={styles.fieldLabel}>Source pane</span>
          <select
            className={styles.select}
            value={draft.source}
            onChange={(e) =>
              setDraft({
                ...draft,
                source: e.target.value as pipelines.SourceFilter,
              })
            }
          >
            <option value="any">any agent</option>
            {AGENTS.map((a) => (
              <option key={a.id} value={a.id}>
                {a.displayName}
              </option>
            ))}
          </select>
        </label>

        <label className={styles.field}>
          <span className={styles.fieldLabel}>Block kind</span>
          <select
            className={styles.select}
            value={draft.blockKind}
            onChange={(e) =>
              setDraft({ ...draft, blockKind: e.target.value as BlockKind })
            }
          >
            {BLOCK_KINDS.map((k) => (
              <option key={k} value={k}>
                {k}
              </option>
            ))}
          </select>
        </label>

        <label className={styles.fieldFull}>
          <span className={styles.fieldLabel}>
            Pattern (optional regex against block text)
          </span>
          <input
            className={styles.input}
            value={draft.pattern}
            onChange={(e) => setDraft({ ...draft, pattern: e.target.value })}
            placeholder="leave blank to match any block of this kind"
          />
        </label>

        <label className={styles.field}>
          <span className={styles.fieldLabel}>Target</span>
          <select
            className={styles.select}
            value={draft.targetMode}
            onChange={(e) =>
              setDraft({
                ...draft,
                targetMode: e.target.value as Draft["targetMode"],
              })
            }
          >
            <option value="all-others">all other agents</option>
            <option value="all-agents">all agents (incl. source)</option>
            <option value="agent">specific agent…</option>
          </select>
        </label>

        {draft.targetMode === "agent" && (
          <label className={styles.field}>
            <span className={styles.fieldLabel}>Agent</span>
            <select
              className={styles.select}
              value={draft.targetAgent}
              onChange={(e) =>
                setDraft({
                  ...draft,
                  targetAgent: e.target.value as AgentId,
                })
              }
            >
              {AGENTS.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.displayName}
                </option>
              ))}
            </select>
          </label>
        )}

        <label className={styles.field}>
          <span className={styles.fieldLabel}>Cooldown</span>
          <select
            className={styles.select}
            value={String(draft.cooldownMs)}
            onChange={(e) =>
              setDraft({ ...draft, cooldownMs: parseInt(e.target.value, 10) })
            }
          >
            <option value="0">no cooldown</option>
            <option value="5000">5 seconds</option>
            <option value="30000">30 seconds</option>
            <option value="60000">1 minute</option>
            <option value="120000">2 minutes</option>
            <option value="300000">5 minutes</option>
          </select>
        </label>

        <label className={styles.fieldRow}>
          <input
            type="checkbox"
            checked={draft.enabled}
            onChange={(e) =>
              setDraft({ ...draft, enabled: e.target.checked })
            }
          />
          <span>Enabled</span>
        </label>

        <label className={styles.fieldRow}>
          <input
            type="checkbox"
            checked={draft.autoSubmit}
            onChange={(e) =>
              setDraft({ ...draft, autoSubmit: e.target.checked })
            }
          />
          <span>Auto-submit (append Enter)</span>
        </label>

        <label className={styles.fieldFull}>
          <span className={styles.fieldLabel}>
            Body — what gets sent on fire
          </span>
          <textarea
            className={styles.textarea}
            value={draft.body}
            onChange={(e) => setDraft({ ...draft, body: e.target.value })}
            rows={6}
            placeholder="e.g. {{source_pane}} just produced this plan. Please review."
          />
        </label>
      </div>

      <div className={styles.editorActions}>
        <button
          className={styles.cancelBtn}
          onClick={onCancel}
          type="button"
        >
          Cancel
        </button>
        <button
          className={styles.primaryBtn}
          onClick={onSave}
          disabled={!canSave}
          type="button"
        >
          {draft.id ? "Save" : "Create"}
        </button>
      </div>
    </div>
  );
}

function formatRelative(ts: number): string {
  const delta = Date.now() - ts;
  const sec = Math.round(delta / 1000);
  if (sec < 60) return `${sec}s ago`;
  const min = Math.round(sec / 60);
  if (min < 60) return `${min}m ago`;
  const hr = Math.round(min / 60);
  if (hr < 24) return `${hr}h ago`;
  const day = Math.round(hr / 24);
  return `${day}d ago`;
}
