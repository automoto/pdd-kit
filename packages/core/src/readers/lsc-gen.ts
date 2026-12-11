/**
 * The reader of what `lsc gen` printed while pdd-kit captured it (lemmascript/lsc.ts, generateLean): on standard output,
 * lsc's own `Generated: <path>` lines, and the capture's lines, each starting with the run's nonce, then JSON, either
 * `{ "path", "bytes" }`, a file lsc wrote, its bytes in base64, or `{ "denied" }`, a change the capture refused, by the
 * way's name; on standard error, Node.js's permission model's refusal, `ERR_ACCESS_DENIED` with the permission it names.
 * Every other line is lsc's own message, for lsc's own readers. A nonce line that isn't one of those is unread, its text
 * written through printedText.
 */
import { printedText } from "../workflows/lib/printed-path.ts";

/** One thing the run said: a file lsc wrote and the capture took, a file lsc said it generated, or a refused change. */
export type LscGenRecord =
  | { kind: "wrote"; path: string; bytes: Buffer }
  | { kind: "said"; path: string }
  | { kind: "denied"; way: string };

/** What a captured `lsc gen` printed, read whole: each record in the order printed, and each capture line not read. */
export function readLscGen(stdout: string, stderr: string, nonce: string): { records: LscGenRecord[]; unread: string[] } {
  const records: LscGenRecord[] = [];
  const unread: string[] = [];
  for (const line of stdout.split(/\r?\n/)) {
    const said = /^Generated: (.+)$/.exec(line.trim())?.[1];
    if (said !== undefined) records.push({ kind: "said", path: said });
    if (!line.startsWith(`${nonce} `)) continue;
    const text = line.slice(nonce.length + 1);
    let told: { path?: unknown; bytes?: unknown; denied?: unknown } | undefined;
    try {
      told = JSON.parse(text) as typeof told;
    } catch {
      told = undefined;
    }
    if (typeof told?.denied === "string") records.push({ kind: "denied", way: told.denied });
    else if (typeof told?.path === "string" && typeof told.bytes === "string" && /^[A-Za-z0-9+/]*={0,2}$/.test(told.bytes)) {
      records.push({ kind: "wrote", path: told.path, bytes: Buffer.from(told.bytes, "base64") });
    } else unread.push(`"${printedText(text.slice(0, 80))}" isn't a file lsc wrote or a change the capture refused`);
  }
  // Node.js prints an uncaught error's code and properties; its permission model names what it refused.
  if (/\bERR_ACCESS_DENIED\b/.test(stderr)) {
    records.push({ kind: "denied", way: `a call Node.js's permission model refused (${/permission: '(\w+)'/.exec(stderr)?.[1] ?? "unnamed"})` });
  }
  return { records, unread };
}
