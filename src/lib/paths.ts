/**
 * Cross-environment path helpers.
 *
 * Many AI CLIs running under WSL emit paths like `/mnt/c/Users/foo`,
 * while the human reader on Windows thinks in `C:\Users\foo`.
 * Saarthi shows both forms — the agent's original (so commands you
 * copy still work in the same env) and the translated form
 * underneath as a visual aid.
 */

/** /mnt/c/Users/foo → C:\Users\foo (returns null if not a WSL path). */
export function wslToWin(p: string): string | null {
  const m = p.match(/^\/mnt\/([a-zA-Z])\/(.+)$/);
  if (!m) return null;
  const drive = m[1].toUpperCase();
  const rest = m[2].replace(/\//g, "\\");
  return `${drive}:\\${rest}`;
}

/** C:\Users\foo → /mnt/c/Users/foo. */
export function winToWsl(p: string): string | null {
  const m = p.match(/^([a-zA-Z]):[\\/](.+)$/);
  if (!m) return null;
  const drive = m[1].toLowerCase();
  const rest = m[2].replace(/\\/g, "/");
  return `/mnt/${drive}/${rest}`;
}

/**
 * If `p` is a translatable path (WSL or Win), return its alternate
 * form. Used to show "[Win: …]" / "[WSL: …]" hints in the AgentPanel.
 */
export function altPath(p: string): { kind: "win" | "wsl"; path: string } | null {
  const win = wslToWin(p);
  if (win) return { kind: "win", path: win };
  const wsl = winToWsl(p);
  if (wsl) return { kind: "wsl", path: wsl };
  return null;
}
