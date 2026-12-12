import { randomBytes } from "node:crypto";
import { closeSync, constants, fchmodSync, mkdirSync, openSync, renameSync, statSync, unlinkSync, writeSync } from "node:fs";
import { dirname } from "node:path";

/** A JSON file's text with its own indentation, line endings and final newline, so an edit changes only what it must. */
export function jsonLike(original: string, value: unknown): string {
  const indent = /^[ \t]+(?=")/m.exec(original)?.[0] ?? "  ";
  const newline = original.includes("\r\n") ? "\r\n" : "\n";
  const text = JSON.stringify(value, null, indent).replace(/\n/g, newline);
  return original === "" || /\r?\n$/.test(original) ? `${text}${newline}` : text;
}

/** Only its owner reads or writes the file. */
export const ownerOnly = 0o600;

/**
 * Replaces `path` with `text` in one step, so a crash never leaves half of it. The text goes first to a new file of an
 * unguessable name beside `path`, made by this call alone (never an existing file or a link someone put there) and
 * readable only by its owner from its first byte; that file then takes `mode`, else the mode the file at `path` had
 * (else owner-only), and replaces it. A private file's folder is made private too, when this makes it.
 */
export function writeAtomically(path: string, text: string, mode?: number): void {
  mkdirSync(dirname(path), { recursive: true, ...(mode === ownerOnly ? { mode: 0o700 } : {}) });
  const final = mode ?? (statSync(path, { throwIfNoEntry: false })?.mode ?? ownerOnly) & 0o7777;
  const staged = `${path}.${randomBytes(8).toString("hex")}.tmp`;
  const fd = openSync(staged, constants.O_WRONLY | constants.O_CREAT | constants.O_EXCL | (constants.O_NOFOLLOW ?? 0), ownerOnly);
  try {
    writeSync(fd, text);
    fchmodSync(fd, final);
  } catch (error) {
    closeSync(fd);
    unlinkSync(staged);
    throw error;
  }
  closeSync(fd);
  try {
    renameSync(staged, path);
  } catch (error) {
    unlinkSync(staged);
    throw error;
  }
}
