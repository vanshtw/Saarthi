/**
 * TypeScript bridge to the Rust PTY backend.
 * Falls back to a no-op when running outside Tauri (Vite dev in browser).
 */
import { invoke } from "@tauri-apps/api/core";
import { listen, type UnlistenFn } from "@tauri-apps/api/event";

export type PtyId = string;

export interface PtySpawnOptions {
  shell?: "pwsh" | "powershell" | "cmd" | "wsl" | "auto";
  cwd?: string;
  cols?: number;
  rows?: number;
  env?: Record<string, string>;
}

export interface PtyDataEvent {
  id: PtyId;
  data: string;
}

export interface PtyExitEvent {
  id: PtyId;
  code: number | null;
}

const isTauri = "__TAURI_INTERNALS__" in window;

export async function spawn(opts: PtySpawnOptions = {}): Promise<PtyId> {
  if (!isTauri) {
    console.warn("[pty] spawn called in browser dev mode — no-op");
    return "browser-noop";
  }
  return await invoke<PtyId>("pty_spawn", { opts });
}

export async function write(id: PtyId, data: string): Promise<void> {
  if (!isTauri) return;
  await invoke("pty_write", { id, data });
}

export async function resize(
  id: PtyId,
  cols: number,
  rows: number
): Promise<void> {
  if (!isTauri) return;
  await invoke("pty_resize", { id, cols, rows });
}

export async function kill(id: PtyId): Promise<void> {
  if (!isTauri) return;
  await invoke("pty_kill", { id });
}

export async function onData(
  cb: (e: PtyDataEvent) => void
): Promise<UnlistenFn> {
  if (!isTauri) return () => {};
  return await listen<PtyDataEvent>("pty:data", (event) => cb(event.payload));
}

export async function onExit(
  cb: (e: PtyExitEvent) => void
): Promise<UnlistenFn> {
  if (!isTauri) return () => {};
  return await listen<PtyExitEvent>("pty:exit", (event) => cb(event.payload));
}
