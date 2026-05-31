/**
 * MCP server discovery — reads each agent's local MCP config file
 * and returns a normalized list. Sensitive values (Authorization
 * tokens, apiKey headers) are masked to "•••" before display.
 *
 * Known config locations (resolved against the user's home dir):
 *   - Cursor:  ~/.cursor/mcp.json
 *   - Claude:  ~/.claude.json (project-wide) and ~/.claude/settings.json
 *
 * Each file may use slightly different shapes — we normalize to a
 * single McpServer record.
 */

import { invoke } from "@tauri-apps/api/core";
import { readFileText } from "./files";

const isTauri =
  typeof window !== "undefined" && "__TAURI_INTERNALS__" in window;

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

/** Join `home` with a relative-style path. Uses `\` on Windows-shaped
 *  homes and `/` elsewhere — picks based on whether the home contains a
 *  backslash. Good enough for the platforms Saarthi runs on. */
function homeJoin(home: string, ...parts: string[]): string {
  const sep = home.includes("\\") ? "\\" : "/";
  return [home, ...parts].join(sep);
}

async function configPaths(): Promise<Array<[string, string]>> {
  const home = await homeDir();
  if (!home) return [];
  return [
    ["Cursor", homeJoin(home, ".cursor", "mcp.json")],
    ["Claude", homeJoin(home, ".claude.json")],
    ["Claude", homeJoin(home, ".claude", "settings.json")],
  ];
}

export interface McpServer {
  source: string;
  name: string;
  transport: "http" | "sse" | "stdio" | "unknown";
  url?: string;
  command?: string;
  args?: string[];
  /** Header keys present, with values masked. */
  headers?: Record<string, string>;
  /** Raw env vars (values masked). */
  env?: Record<string, string>;
}

interface RawServer {
  type?: string;
  transport?: string;
  url?: string;
  command?: string;
  args?: string[];
  headers?: Record<string, unknown>;
  env?: Record<string, unknown>;
}

export async function listAll(): Promise<McpServer[]> {
  const out: McpServer[] = [];
  const paths = await configPaths();
  for (const [source, path] of paths) {
    try {
      const file = await readFileText(path, 1024 * 1024);
      if (!file.text.trim()) continue;
      const parsed = JSON.parse(file.text) as unknown;
      const servers = extractServers(parsed);
      for (const [name, raw] of Object.entries(servers)) {
        out.push(normalize(source, name, raw));
      }
    } catch {
      // file missing / unreadable / not valid JSON — skip silently
    }
  }
  return out;
}

/** Find an `mcpServers` (or `mcp.servers`) object anywhere reasonable. */
function extractServers(parsed: unknown): Record<string, RawServer> {
  if (!parsed || typeof parsed !== "object") return {};
  const obj = parsed as Record<string, unknown>;
  // Top-level "mcpServers"
  if (obj.mcpServers && typeof obj.mcpServers === "object") {
    return obj.mcpServers as Record<string, RawServer>;
  }
  // Nested "mcp.servers" (Claude settings.json sometimes uses this)
  if (
    obj.mcp &&
    typeof obj.mcp === "object" &&
    (obj.mcp as Record<string, unknown>).servers
  ) {
    return (obj.mcp as { servers: Record<string, RawServer> }).servers;
  }
  return {};
}

function normalize(source: string, name: string, raw: RawServer): McpServer {
  // Detect transport
  let transport: McpServer["transport"] = "unknown";
  const t = (raw.type ?? raw.transport ?? "").toLowerCase();
  if (t === "http" || t === "https") transport = "http";
  else if (t === "sse") transport = "sse";
  else if (t === "stdio") transport = "stdio";
  else if (raw.command) transport = "stdio";
  else if (raw.url?.includes("/sse")) transport = "sse";
  else if (raw.url) transport = "http";

  return {
    source,
    name,
    transport,
    url: raw.url,
    command: raw.command,
    args: raw.args,
    headers: maskRecord(raw.headers),
    env: maskRecord(raw.env),
  };
}

function maskRecord(
  record: Record<string, unknown> | undefined
): Record<string, string> | undefined {
  if (!record) return undefined;
  const out: Record<string, string> = {};
  for (const [k, v] of Object.entries(record)) {
    const str = typeof v === "string" ? v : JSON.stringify(v);
    if (isSecretKey(k)) {
      out[k] = maskValue(str);
    } else {
      out[k] = str;
    }
  }
  return out;
}

function isSecretKey(k: string): boolean {
  const lower = k.toLowerCase();
  return (
    lower.includes("authorization") ||
    lower.includes("apikey") ||
    lower.includes("api_key") ||
    lower.includes("token") ||
    lower.includes("secret") ||
    lower.includes("password")
  );
}

function maskValue(v: string): string {
  if (v.length <= 8) return "•••";
  return `${v.slice(0, 4)}••••${v.slice(-4)}`;
}

export function groupBySource(
  servers: McpServer[]
): Map<string, McpServer[]> {
  const m = new Map<string, McpServer[]>();
  for (const s of servers) {
    const arr = m.get(s.source) ?? [];
    arr.push(s);
    m.set(s.source, arr);
  }
  return m;
}
