import { printedText } from "../workflows/lib/printed-path.ts";

/**
 * The reader of a NUL-separated listing git prints with `-z` (`git ls-files -z`, `git diff --name-only -z`): each entry
 * ends with a NUL, so a path is read exactly as git names it, whatever characters it holds. A listing that doesn't end
 * with a NUL was cut short, and an empty entry is none git prints, so each is unread rather than read as a path or as
 * nothing. Given the bytes git printed, a listing that isn't UTF-8 is unread too, never read with a name changed.
 */

/** The entries of a `-z` listing, in git's order, and each part of it that isn't one. */
export function readNulList(output: string | Uint8Array): { records: string[]; unread: string[] } {
  let text: string;
  if (typeof output === "string") text = output;
  else {
    try {
      text = new TextDecoder("utf-8", { fatal: true, ignoreBOM: true }).decode(output);
    } catch {
      return { records: [], unread: ["the listing isn't UTF-8, so a name in it can't be read as git wrote it"] };
    }
  }
  if (text === "") return { records: [], unread: [] };
  const parts = text.split("\0");
  const last = parts.pop()!;
  const unread: string[] = [];
  if (last !== "") unread.push(`"${printedText(last)}" ends the listing without a NUL, so it may be cut short`);
  const records: string[] = [];
  for (const [at, part] of parts.entries()) {
    if (part === "") unread.push(`entry ${at + 1} is empty, which git never lists`);
    else records.push(part);
  }
  return { records, unread };
}
