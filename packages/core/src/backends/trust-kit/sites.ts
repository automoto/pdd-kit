/**
 * The trust account of a TypeScript, C or C# source, as the LemmaScript, pulse-c and pulse-csharp gates check it: each
 * assumption the tool's own output shows (a site) carries its own `// TRUSTED: <why>` comment in the comments directly
 * above it (and, in C#, the attribute lines among them), and every TRUSTED comment sits on one. Where several sites
 * share one block of comments, as two attributes of one member do, the block holds one TRUSTED comment for each.
 * Nothing here parses a language: it reads which characters are comments, literals and code, enough to find comment
 * blocks and to keep a comment or a string from faking or hiding one. A C source is read as every C dialect gcc and
 * clang lex alike (c-comments.ts). It imports only Node's own modules and pdd-kit modules that do, since the committed
 * trust gate carries it.
 */
import { shownPath } from "../../workflows/lib/repository-paths.ts";
import { blankedText, maskC } from "./c-comments.ts";
import { anchorIndex, blockStart, commentOnlyLine, isTrustedText, quotedEnd, siteOrder, siteStanding, strayComments, strayInSource } from "./site-rules.ts";

export type Language = "typescript" | "c" | "csharp";

/** One line comment: the line it is on (1-based) and its text, `//` included. */
export type LineComment = { line: number; text: string };

/**
 * A source file as the gates read it: its lines, the line end each is written with (`ends[k]` after line k + 1, the
 * last line's empty), the same lines with comments and the contents of string and character literals blanked (C's
 * preprocessor lines blanked too), with only the comments blanked, its line comments, the lines that hold only
 * attributes, and whether each line (`inBlock[k]` for line k + 1) is one a block of comments holds: a comment-only line
 * or an attribute line.
 */
export type SourceText = { path: string; language: Language; lines: string[]; ends: string[]; code: string[]; uncommented: string[]; comments: LineComment[]; attributeOnly: Set<number>; inBlock: boolean[] };

/** The text of `source` as it is written: each line with the line end it is written with, byte for byte. */
export const writtenText = (source: SourceText) => source.lines.map((line, index) => line + source.ends[index]!).join("");

/** Whether `char` ends a line in `language` once the text is read with \r\n and \r as \n: TypeScript ends one at U+2028 and U+2029 too. */
const isLineBreak = (char: string | undefined, language: Language) => char === "\n" || (language === "typescript" && (char === "\u2028" || char === "\u2029"));

/** A C# character literal: one character or escape sequence between quotes. */
const charLiteral = /^'(?:\\(?:x[0-9A-Fa-f]{1,4}|u[0-9A-Fa-f]{4}|[0-7]{1,3}|[^\n])|[^\\'\n])'/;

/** `text` with comments and literal contents blanked to spaces (newlines kept), the same with only the comments blanked, and its line comments. */
export function maskSource(text: string, language: Language): { code: string; uncommented: string; comments: LineComment[] } {
  if (language === "c") return maskC(text);
  // A byte a character marks what each masked text blanks, 1 the code and 2 the uncommented text, and the texts are
  // built from runs of it at the end, as the C reading builds them: no array element or string is held a character.
  const blanks = new Uint8Array(text.length);
  const comments: LineComment[] = [];
  const blank = (from: number, to: number, comment = false) => {
    for (let index = from; index < to; index++) if (!isLineBreak(text[index], language)) blanks[index]! |= comment ? 3 : 1;
  };
  let line = 1;
  const count = (from: number, to: number) => {
    for (let index = from; index < to; index++) if (isLineBreak(text[index], language)) line++;
  };
  let at = 0;
  let lineStart = true;
  while (at < text.length) {
    const char = text[at]!;
    const next = text[at + 1];
    if (isLineBreak(char, language)) {
      line++;
      at++;
      lineStart = true;
      continue;
    }
    if (lineStart && /[ \t]/.test(char)) { at++; continue; }
    const startOfLine = lineStart;
    lineStart = false;
    let end: number;
    if (char === "/" && next === "/") {
      end = at;
      while (end < text.length && !isLineBreak(text[end], language)) end++;
      comments.push({ line, text: text.slice(at, end) });
      blank(at, end, true);
    } else if (char === "/" && next === "*") {
      const close = text.indexOf("*/", at + 2);
      end = close < 0 ? text.length : close + 2;
      blank(at, end, true);
    } else if (language === "csharp" && startOfLine && char === "#") {
      // A preprocessor line, with its backslash continuations: none of it is code the gates read.
      end = at;
      while (end < text.length && !(text[end] === "\n" && text[end - 1] !== "\\" && !(text[end - 1] === "\r" && text[end - 2] === "\\"))) end++;
      blank(at, end);
    } else if (language === "csharp" && text.startsWith("\"\"\"", at)) {
      let quotes = 0;
      while (text[at + quotes] === "\"") quotes++;
      const close = text.indexOf("\"".repeat(quotes), at + quotes);
      end = close < 0 ? text.length : close + quotes;
      blank(at + 1, end - 1);
    } else if (language === "csharp" && (char === "@" || char === "$") && /^[@$]{1,2}"/.test(text.slice(at, at + 3)) && text.slice(at, at + 3).includes("@")) {
      const open = text.indexOf("\"", at);
      end = open + 1;
      while (end < text.length && !(text[end] === "\"" && text[end + 1] !== "\"")) end += text[end] === "\"" ? 2 : 1;
      end = Math.min(end + 1, text.length);
      blank(open + 1, end - 1);
    } else if (char === "\"" || (language === "typescript" && (char === "'" || char === "`"))) {
      end = quotedEnd(text, at, char);
      blank(at + 1, end - 1);
    } else if (char === "'" && charLiteral.test(text.slice(at, at + 16))) {
      // In C#, a quote opens a literal only when one closes it a character or an escape later.
      end = at + charLiteral.exec(text.slice(at, at + 16))![0].length;
      blank(at + 1, end - 1);
    } else {
      at++;
      continue;
    }
    count(at, end);
    if (text[end - 1] === "\n") lineStart = true;
    at = end;
  }
  return { code: blankedText(text, blanks, 1), uncommented: blankedText(text, blanks, 2), comments };
}

/** The 1-based lines of C# `code` on which every character of code belongs to an attribute list, `[...]` opening a line. */
function attributeOnlyLines(code: string): Set<number> {
  const inside = new Uint8Array(code.length);
  let index = 0;
  while (index < code.length) {
    const lineStart = index;
    while (index < code.length && (code[index] === " " || code[index] === "\t")) index++;
    if (code[index] === "[") {
      let depth = 0;
      let end = index;
      for (; end < code.length; end++) {
        if (code[end] === "[") depth++;
        else if (code[end] === "]" && --depth === 0) break;
      }
      inside.fill(1, index, end + 1);
      // Further lists on the same line, `[A] [B]`, are attributes too.
      index = end + 1;
      while (index < code.length && code[index] !== "\n") {
        if (code[index] === "[") {
          let nested = 0;
          let close = index;
          for (; close < code.length; close++) {
            if (code[close] === "[") nested++;
            else if (code[close] === "]" && --nested === 0) break;
          }
          inside.fill(1, index, close + 1);
          index = close + 1;
        } else if (/\s/.test(code[index]!)) index++;
        else break;
      }
    }
    const newline = code.indexOf("\n", index);
    index = newline < 0 ? code.length : newline + 1;
    if (index <= lineStart) index = lineStart + 1;
  }
  const only = new Set<number>();
  let line = 1;
  let sawCode = false;
  let allInside = true;
  for (let at = 0; at <= code.length; at++) {
    if (at === code.length || code[at] === "\n") {
      if (sawCode && allInside) only.add(line);
      line++;
      sawCode = false;
      allInside = true;
    } else if (!/\s/.test(code[at]!)) {
      sawCode = true;
      if (!inside[at]) allInside = false;
    }
  }
  return only;
}

export function readSourceText(path: string, text: string, language: Language): SourceText {
  // C, C# and TypeScript all end a line at \r\n and at a lone \r, as at \n, so the lines are the ones the tools count.
  // C# also ends one at U+0085, U+2028 and U+2029, inside a string or a comment alike, so they become line feeds too.
  // TypeScript ends a line and a line comment at U+2028 and U+2029 but keeps them in a string, so the masking reads
  // them, keeps them in both masked texts, and the lines split at them.
  const normalize = (written: string) => written.replace(language === "csharp" ? /\r\n?|[\u0085\u2028\u2029]/g : /\r\n?/g, "\n");
  const normalized = normalize(text);
  const lineBreak = language === "typescript" ? /[\n\u2028\u2029]/ : "\n";
  // C is masked as written, since clang reads \n\r after a backslash as one newline; the masks keep every \r and \n
  // where the text has it, so they split into the same lines.
  const masked = language === "c" ? maskSource(text, language) : maskSource(normalized, language);
  const code = language === "c" ? normalize(masked.code) : masked.code;
  const uncommented = language === "c" ? normalize(masked.uncommented) : masked.uncommented;
  const comments = language === "c" ? masked.comments.map(comment => ({ line: comment.line, text: normalize(comment.text) })) : masked.comments;
  // The lines as written, each with its own line end kept beside it, so a copy of the file is the file byte for byte.
  const parts = text.split(language === "typescript" ? /(\r\n|\r|\n|\u2028|\u2029)/ : language === "csharp" ? /(\r\n|\r|\n|\u0085|\u2028|\u2029)/ : /(\r\n|\r|\n)/);
  const lines = parts.filter((_, index) => index % 2 === 0);
  const ends = [...parts.filter((_, index) => index % 2 === 1), ""];
  const codeLines = code.split(lineBreak);
  const attributeOnly = language === "csharp" ? attributeOnlyLines(code) : new Set<number>();
  const inBlock = lines.map((line, index) => commentOnlyLine(codeLines[index] ?? "", line) || attributeOnly.has(index + 1));
  return { path, language, lines, ends, code: codeLines, uncommented: uncommented.split(lineBreak), comments, attributeOnly, inBlock };
}

export const isTrusted = (comment: LineComment) => isTrustedText(comment.text);

/** The first line of the comments (and, in C#, attribute lines) directly above `line`; a blank line or code ends them. `line` itself when there are none. */
export function blockTop(source: SourceText, line: number): number {
  if (line <= 1 || line > source.inBlock.length + 1) return line;
  return blockStart(source.inBlock, line);
}

/** The TRUSTED comments of `source` from line `top` to line `line`, inclusive. */
export const trustedBetween = (source: SourceText, top: number, line: number) => source.comments.filter(comment => comment.line >= top && comment.line <= line && isTrusted(comment));

/**
 * An assumption the tool's output shows and the place the output points to. `anchors` are the lines it may be written
 * on, in order of preference; the first whose comments hold a TRUSTED comment is its place, else the first. A site with
 * no anchor couldn't be placed in any source read, and fails. `through` widens the place to the lines from the anchor
 * down to it, as a C declaration whose `_inline_pulse` sits in its body is one place. An `optional` site may take a
 * TRUSTED comment and needs none: what the tool shows proved elsewhere.
 */
export type Site = { label: string; source?: SourceText; anchors: number[]; through?: number; optional?: boolean };

/** What a gate found: the lines to print and how many of them fail the gate. */
export type Account = { lines: string[]; problems: number };

const where = (source: SourceText, line: number, root: string) => `${shownPath(root, source.path)}:${line}`;

/**
 * Each site with its TRUSTED comment or MISSING, then each TRUSTED comment in an `owned` source that sits on no site as
 * STRAY. Sites whose comment blocks start on the same line are one group, and the group needs exactly one TRUSTED
 * comment per site that isn't optional (and takes at most one more per optional site), so one comment never covers
 * two assumptions.
 */
export function matchTrusted(sites: readonly Site[], sources: readonly SourceText[], owned: (path: string) => boolean, root: string): Account {
  const lines: string[] = [];
  let problems = 0;
  const groups = new Map<string, { source: SourceText; top: number; bottom: number; sites: { label: string; line: number; optional: boolean }[] }>();
  for (const site of sites) {
    if (site.source === undefined || !site.anchors.length) {
      if (site.optional) continue;
      problems++;
      lines.push(`MISSING    ${site.label}  (no source this gate read holds it, so its TRUSTED comment can't be checked)`);
      continue;
    }
    const source = site.source;
    const line = site.anchors[anchorIndex(site.anchors.map(anchor => trustedBetween(source, blockTop(source, anchor), anchor).length))]!;
    const top = blockTop(source, line);
    const key = `${source.path}\0${top}`;
    const group = groups.get(key) ?? { source, top, bottom: line, sites: [] };
    group.bottom = Math.max(group.bottom, line, site.through ?? line);
    group.sites.push({ label: site.label, line, optional: site.optional === true });
    groups.set(key, group);
  }
  const claimed = new Set<LineComment>();
  for (const group of [...groups.values()].sort((a, b) => a.source.path.localeCompare(b.source.path) || a.top - b.top)) {
    const comments = trustedBetween(group.source, group.top, group.bottom);
    group.sites.sort((a, b) => siteOrder(a.optional, a.line, b.optional, b.line));
    const required = group.sites.filter(site => !site.optional).length;
    for (const comment of comments.slice(0, group.sites.length)) claimed.add(comment);
    for (const [index, site] of group.sites.entries()) {
      const standing = siteStanding(index, site.optional, comments.length);
      if (standing === "justified") lines.push(`justified  ${site.label}  ${where(group.source, site.line, root)}  ${comments[index]!.text.trim()}`);
      else if (standing === "MISSING") {
        problems++;
        lines.push(`MISSING    ${site.label}  ${where(group.source, site.line, root)}  (${comments.length ? `${required} assumptions share the comments above it and only ${comments.length} TRUSTED comment(s) sit there: each needs its own` : "no \"// TRUSTED: <why>\" in the comments directly above it"})`);
      }
    }
    for (const extra of comments.slice(comments.length - strayComments(group.sites.length, comments.length))) {
      problems++;
      claimed.add(extra);
      lines.push(`STRAY      ${where(group.source, extra.line, root)}  "${extra.text.trim()}" is one TRUSTED comment more than the ${group.sites.length} assumption(s) it sits above`);
    }
  }
  for (const source of sources) {
    const mine = owned(source.path);
    if (!mine) continue;
    for (const comment of source.comments) {
      if (!strayInSource(mine, isTrusted(comment), claimed.has(comment))) continue;
      problems++;
      lines.push(`STRAY      ${where(source, comment.line, root)}  "${comment.text.trim()}" sits on nothing the tool takes on trust`);
    }
  }
  return { lines, problems };
}

/** The gate's last line, which the prove command and CI read: `trust account: justified` only when nothing failed. */
export const verdict = (problems: number) => problems ? `trust account: ${problems} problem(s): read the lines above` : "trust account: justified";
