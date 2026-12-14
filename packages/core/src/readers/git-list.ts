import { printedText } from "../workflows/lib/printed-path.ts";
import { readEntries } from "./git-list-entries.ts";

/**
 * The reader of a NUL-separated listing git prints with `-z` (`git ls-files -z`, `git diff --name-only -z`): each entry
 * ends with a NUL, so a path is read exactly as git names it, whatever characters it holds. A listing that doesn't end
 * with a NUL was cut short, and an empty entry is none git prints, so each is unread rather than read as a path or as
 * nothing. Given the bytes git printed, a listing that isn't UTF-8 is unread too, never read with a name changed. The
 * listing is read by git-list-entries.ts's proved reader; the decoding and the words of each unread part are this file's.
 */

/** A setup step needs every path, never just the readable part of a listing. */
export function completeGitList(output: string): string[] {
  const list = readNulList(output);
  if (list.unread.length) throw new Error(["git ls-files -z gave an incomplete list:", ...list.unread].join("\n"));
  return list.records;
}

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
  const read = readEntries(text, "\0");
  const unread: string[] = [];
  if (read.rest !== "") unread.push(`"${printedText(read.rest)}" ends the listing without a NUL, so it may be cut short`);
  for (const at of read.empties) unread.push(`entry ${at} is empty, which git never lists`);
  return { records: read.records, unread };
}
