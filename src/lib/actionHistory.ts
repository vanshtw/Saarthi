/**
 * Action history — records every user-initiated inject so it can be
 * replayed with one keystroke (Ctrl+Y for "last", Ctrl+H to browse).
 *
 * Distinct from the activity log: that's an audit trail of EVERY
 * event (agent tool calls, plans, etc). This is specifically the
 * "things you can re-fire" subset — shares, broadcasts, prompt
 * injects, quick-command runs, repo-context drops, CLAUDE.md sends.
 *
 * Persistence: in-memory only. Replay closures capture live App
 * references that wouldn't survive serialization anyway. Surviving
 * an app restart isn't important — re-running yesterday's broadcast
 * is rare; re-running the one from 3 minutes ago is the win.
 */

export type ActionKind =
  | "share"
  | "broadcast"
  | "prompt"
  | "quick"
  | "context"
  | "file";

export interface Action {
  id: number;
  kind: ActionKind;
  /** Short human label — what shows in the palette / overlay. */
  label: string;
  /** Preview of the injected text (first ~120 chars). */
  preview: string;
  /** ID(s) of the target pane(s) this fired into. */
  targetPaneIds: string[];
  /** Friendly pane names for display. */
  targetLabels: string[];
  ts: number;
  /** Fires the action again. */
  replay: () => Promise<void>;
}

const MAX_HISTORY = 200;

let seq = 1;
const newId = () => seq++;
const history: Action[] = [];
const listeners = new Set<(actions: Action[]) => void>();

function emit() {
  for (const fn of listeners) fn(history.slice());
}

export function subscribe(fn: (actions: Action[]) => void): () => void {
  listeners.add(fn);
  fn(history.slice());
  return () => {
    listeners.delete(fn);
  };
}

export interface RecordInput {
  kind: ActionKind;
  label: string;
  preview: string;
  targetPaneIds: string[];
  targetLabels: string[];
  replay: () => Promise<void>;
}

export function record(input: RecordInput): Action {
  const action: Action = {
    id: newId(),
    kind: input.kind,
    label: input.label,
    preview: input.preview.slice(0, 120),
    targetPaneIds: input.targetPaneIds,
    targetLabels: input.targetLabels,
    ts: Date.now(),
    replay: input.replay,
  };
  history.unshift(action);
  if (history.length > MAX_HISTORY) {
    history.length = MAX_HISTORY;
  }
  emit();
  return action;
}

export function list(): Action[] {
  return history.slice();
}

export function latest(): Action | null {
  return history[0] ?? null;
}

export function clear(): void {
  history.length = 0;
  emit();
}

export function remove(id: number): void {
  const idx = history.findIndex((a) => a.id === id);
  if (idx < 0) return;
  history.splice(idx, 1);
  emit();
}

export const ACTION_GLYPH: Record<ActionKind, string> = {
  share: "→",
  broadcast: "⇶",
  prompt: "✎",
  quick: "$",
  context: "❮",
  file: "❒",
};

export const ACTION_ACCENT: Record<ActionKind, string> = {
  share: "var(--saffron)",
  broadcast: "var(--yamuna-teal)",
  prompt: "var(--saffron)",
  quick: "var(--peacock-emerald)",
  context: "var(--peacock-emerald)",
  file: "var(--yashoda-gold)",
};

export function actionKindLabel(kind: ActionKind): string {
  switch (kind) {
    case "share":
      return "share";
    case "broadcast":
      return "broadcast";
    case "prompt":
      return "prompt";
    case "quick":
      return "quick command";
    case "context":
      return "repo context";
    case "file":
      return "context file";
  }
}
