/**
 * Skill discovery — scans the Claude / Cursor / Codex skills folders
 * and returns one normalized list. Each agent stores skills as a
 * folder per skill with a `SKILL.md` containing YAML-ish frontmatter
 * (name / description / version).
 *
 * Saarthi doesn't *load* skills — agents do that. We just surface
 * what's installed so the user can see what each agent has available
 * without typing `/skills`.
 */

import { invoke } from "@tauri-apps/api/core";

const isTauri =
  typeof window !== "undefined" && "__TAURI_INTERNALS__" in window;

export interface SkillEntry {
  source: string; // "Claude" | "Cursor" | "Codex"
  name: string;
  description: string;
  version?: string;
  path: string;
}

/** Cached home-dir lookup so we don't round-trip to Rust each call. */
let homeCache: string | null = null;
async function homeDir(): Promise<string | null> {
  if (homeCache) return homeCache;
  if (!isTauri) return null;
  try {
    homeCache = await invoke<string>("home_dir");
    return homeCache;
  } catch {
    return null;
  }
}

function homeJoin(home: string, ...parts: string[]): string {
  const sep = home.includes("\\") ? "\\" : "/";
  return [home, ...parts].join(sep);
}

async function skillRoots(): Promise<Array<[string, string]>> {
  const home = await homeDir();
  if (!home) return [];
  return [
    ["Claude", homeJoin(home, ".claude", "skills")],
    ["Cursor", homeJoin(home, ".cursor", "skills")],
    ["Cursor", homeJoin(home, ".cursor", "skills-cursor")],
    ["Codex", homeJoin(home, ".codex", "skills")],
  ];
}

export async function listAll(): Promise<SkillEntry[]> {
  if (!isTauri) return [];
  try {
    const roots = await skillRoots();
    if (roots.length === 0) return [];
    const raw = await invoke<
      Array<{
        source: string;
        name: string;
        description: string;
        version: string | null;
        path: string;
      }>
    >("list_skills", { roots });
    return raw.map((r) => ({
      source: r.source,
      name: r.name,
      description: r.description,
      version: r.version ?? undefined,
      path: r.path,
    }));
  } catch (e) {
    console.warn("[skills] list failed:", e);
    return [];
  }
}

export function groupBySource(skills: SkillEntry[]): Map<string, SkillEntry[]> {
  const m = new Map<string, SkillEntry[]>();
  for (const s of skills) {
    const arr = m.get(s.source) ?? [];
    arr.push(s);
    m.set(s.source, arr);
  }
  return m;
}
