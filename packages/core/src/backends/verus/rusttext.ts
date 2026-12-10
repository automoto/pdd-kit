/**
 * Reading Rust source as rustc lexes it, enough for the checks that need to know where code, comments and strings are:
 * line and block comments (block comments nest), string, byte-string, C-string and raw-string literals (`r`, `br` and
 * `cr`) with any number of `#`s, and char literals as against lifetimes. Nothing here parses Rust; it only says which characters are code.
 */
import { attributeRanges, rustSpans, wordBefore } from "./rust-text-rules.ts";

/** One comment: where it starts and ends, the line it starts on, whether it is a line comment, and its text. */
export type RustComment = { start: number; end: number; line: number; lineComment: boolean; text: string };

/** `text` with every comment and literal blanked to spaces (newlines kept, so offsets and lines stay), the comments, and where each literal is. */
export function maskRust(text: string): { code: string; comments: RustComment[]; literals: { start: number; end: number }[] } {
  const chars = Array.from(text);
  const offsets: number[] = [0];
  for (const char of chars) offsets.push(offsets[offsets.length - 1]! + char.length);
  const out = text.split("");
  const comments: RustComment[] = [];
  const literals: { start: number; end: number }[] = [];
  for (const span of rustSpans(chars)) {
    const start = offsets[span.start]!;
    const end = offsets[span.end]!;
    for (let at = start; at < end; at++) if (out[at] !== "\n") out[at] = " ";
    if (span.comment) comments.push({ start, end, line: span.line, lineComment: span.lineComment, text: text.slice(start, end) });
    else literals.push({ start, end });
  }
  return { code: out.join(""), comments, literals };
}

/** Each outer attribute in masked code (`#[…]`, spaces allowed after `#`), with its offsets and its text. */
export function attributes(code: string): { start: number; end: number; inner: string }[] {
  return attributeRanges(code).map(attribute => ({ start: attribute.start, end: attribute.end, inner: code.slice(attribute.open + 1, attribute.end - 1) }));
}

/** The identifier of masked Rust `code` that ends at offset `end`, read backwards, or "" when none does. */
export function wordEndingAt(code: string, end: number): string {
  return end < 0 ? "" : wordBefore(code, Math.min(end + 1, code.length));
}
