/**
 * File-read bridge to the Rust backend.
 *
 * Never reads disk in JS-land directly — the backend enforces a byte
 * cap and binary detection so we don't drop a 200MB file into a React
 * <pre>. Returns a `FileText` shape the FilePreview can render.
 */

import { invoke } from "@tauri-apps/api/core";

const isTauri =
  typeof window !== "undefined" && "__TAURI_INTERNALS__" in window;

export interface FileText {
  path: string;
  size: number;
  truncated: boolean;
  isBinary: boolean;
  text: string;
}

export async function readFileText(
  path: string,
  maxBytes?: number
): Promise<FileText> {
  if (!isTauri) {
    throw new Error("file reading not available in browser dev mode");
  }
  const result = await invoke<{
    path: string;
    size: number;
    truncated: boolean;
    is_binary: boolean;
    text: string;
  }>("read_file_text", {
    path,
    maxBytes: maxBytes ?? null,
  });
  return {
    path: result.path,
    size: result.size,
    truncated: result.truncated,
    isBinary: result.is_binary,
    text: result.text,
  };
}

export interface FileBase64 {
  path: string;
  size: number;
  mime: string;
  dataUrl: string;
  truncated: boolean;
}

export async function readFileBase64(path: string): Promise<FileBase64> {
  if (!isTauri) {
    throw new Error("file reading not available in browser dev mode");
  }
  const result = await invoke<{
    path: string;
    size: number;
    mime: string;
    data_url: string;
    truncated: boolean;
  }>("read_file_base64", { path });
  return {
    path: result.path,
    size: result.size,
    mime: result.mime,
    dataUrl: result.data_url,
    truncated: result.truncated,
  };
}

const IMAGE_EXTS = new Set([
  "png",
  "jpg",
  "jpeg",
  "gif",
  "webp",
  "bmp",
  "ico",
  "svg",
  "avif",
  "tif",
  "tiff",
]);

export function isImagePath(path: string): boolean {
  const ext = path.toLowerCase().split(".").pop();
  return ext ? IMAGE_EXTS.has(ext) : false;
}

/**
 * Heuristically pulls the first file-like token out of a string. Used
 * to make tool-call args (which often contain a path among other
 * stuff) clickable when we recognize a path inside.
 *
 * Matches: Windows absolute (C:\foo\bar.ts), POSIX absolute (/mnt/...),
 * or relative path containing a slash with a .ext suffix.
 */
const PATH_RE = new RegExp(
  [
    String.raw`[a-zA-Z]:[\\/][^\s"'<>|?*]+?\.[a-zA-Z0-9]{1,12}`, // Windows abs
    String.raw`\/[^\s"'<>|?*]+?\.[a-zA-Z0-9]{1,12}`, // POSIX abs
    String.raw`[^\s"'<>|?*]+?\/[^\s"'<>|?*]+?\.[a-zA-Z0-9]{1,12}`, // relative with sep
  ].join("|"),
  "i"
);

export function extractPath(text: string): string | null {
  if (!text) return null;
  const m = text.match(PATH_RE);
  if (!m) return null;
  return m[0];
}
