/**
 * Command palette registry.
 * Commands are created per-render so they can capture current state.
 */

export interface Command {
  id: string;
  label: string;
  hint?: string;          // muted secondary text
  shortcut?: string;      // e.g., "Ctrl+T"
  glyph?: string;
  accent?: string;
  keywords?: string[];
  group?: string;
  run: () => void;
}

// ── Fuzzy filter ─────────────────────────────────────────────────

export function fuzzyFilter(cmds: Command[], q: string): Command[] {
  if (!q.trim()) return cmds;
  const lower = q.toLowerCase();
  return cmds
    .map((c) => ({ cmd: c, score: scoreOne(c, lower) }))
    .filter((s) => s.score > 0)
    .sort((a, b) => b.score - a.score)
    .map((s) => s.cmd);
}

function scoreOne(cmd: Command, q: string): number {
  const label = cmd.label.toLowerCase();
  const keywords = (cmd.keywords ?? []).map((k) => k.toLowerCase());
  const haystacks = [label, ...keywords];

  let best = 0;
  for (const h of haystacks) {
    // Exact contiguous match → very high score
    const idx = h.indexOf(q);
    if (idx === 0) {
      best = Math.max(best, 1000);
      continue;
    }
    if (idx > 0) {
      best = Math.max(best, 800 - idx * 4);
      continue;
    }
    // Subsequence match (every char of q appears in order in h)
    let qi = 0;
    let sub = 0;
    let lastMatch = -1;
    for (let hi = 0; hi < h.length && qi < q.length; hi++) {
      if (h[hi] === q[qi]) {
        sub += 10 - Math.min(hi, 9);
        if (lastMatch >= 0 && hi - lastMatch === 1) sub += 5; // consecutive bonus
        lastMatch = hi;
        qi += 1;
      }
    }
    if (qi === q.length) best = Math.max(best, sub);
  }
  return best;
}
