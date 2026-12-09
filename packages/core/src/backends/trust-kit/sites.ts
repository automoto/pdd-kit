/**
 * The trust account of a TypeScript, C or C# source, as the LemmaScript, pulse-c and pulse-csharp gates check it: each
 * assumption the tool's own output shows (a site) carries its own `// TRUSTED: <why>` comment in the comments directly
 * above it (and, in C#, the attribute lines among them), and every TRUSTED comment sits on one. Where several sites
 * share one block of comments, as two attributes of one member do, the block holds one TRUSTED comment for each.
 * Nothing here parses a language: it reads which characters are comments, literals and code, enough to find comment
 * blocks and to keep a comment or a string from faking or hiding one. It imports only Node's own modules, since the
 * committed trust gate carries it.
 */
import { shownPath } from "../../workflows/lib/repository-paths.ts";

export type Language = "typescript" | "c" | "csharp";

/** One line comment: the line it is on (1-based) and its text, `//` included. */
export type LineComment = { line: number; text: string };

/**
 * A source file as the gates read it: its lines, the same lines with comments and the contents of string and character
 * literals blanked (C's preprocessor lines blanked too), with only the comments blanked, its line comments, and the
 * lines that hold only attributes.
 */
export type SourceText = { path: string; language: Language; lines: string[]; code: string[]; uncommented: string[]; comments: LineComment[]; attributeOnly: Set<number> };

/** Where a quoted literal that opens at `at` (on `quote`) ends, past its closing quote, a backslash escaping the next character. */
function quotedEnd(text: string, at: number, quote: string): number {
  let end = at + 1;
  while (end < text.length && text[end] !== quote && !(quote !== "`" && text[end] === "\n")) end += text[end] === "\\" ? 2 : 1;
  return Math.min(end + 1, text.length);
}

/** A C or C# character literal: one character or escape sequence between quotes. */
const charLiteral = /^'(?:\\(?:x[0-9A-Fa-f]{1,4}|u[0-9A-Fa-f]{4}|[0-7]{1,3}|[^\n])|[^\\'\n])'/;

/** `text` with comments and literal contents blanked to spaces (newlines kept), the same with only the comments blanked, and its line comments. */
export function maskSource(text: string, language: Language): { code: string; uncommented: string; comments: LineComment[] } {
  const out = text.split("");
  const plain = text.split("");
  const comments: LineComment[] = [];
  const blank = (from: number, to: number, comment = false) => {
    for (let index = from; index < to; index++) {
      if (out[index] !== "\n") out[index] = " ";
      if (comment && plain[index] !== "\n") plain[index] = " ";
    }
  };
  let line = 1;
  const count = (from: number, to: number) => {
    for (let index = from; index < to; index++) if (text[index] === "\n") line++;
  };
  let at = 0;
  let lineStart = true;
  while (at < text.length) {
    const char = text[at]!;
    const next = text[at + 1];
    if (char === "\n") {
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
      end = text.indexOf("\n", at);
      if (end < 0) end = text.length;
      comments.push({ line, text: text.slice(at, end) });
      blank(at, end, true);
    } else if (char === "/" && next === "*") {
      const close = text.indexOf("*/", at + 2);
      end = close < 0 ? text.length : close + 2;
      blank(at, end, true);
    } else if (language !== "typescript" && startOfLine && char === "#") {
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
      // In C and C#, a quote opens a literal only when one closes it a character or an escape later: in the Pulse text
      // of an annotation, `x'` and `'a` are names.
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
  return { code: out.join(""), uncommented: plain.join(""), comments };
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
  const normalized = text.replace(/\r\n/g, "\n");
  const { code, uncommented, comments } = maskSource(normalized, language);
  return { path, language, lines: normalized.split("\n"), code: code.split("\n"), uncommented: uncommented.split("\n"), comments, attributeOnly: language === "csharp" ? attributeOnlyLines(code) : new Set() };
}

const trustedComment = /^\/\/\s*TRUSTED:\s*\S/;
export const isTrusted = (comment: LineComment) => trustedComment.test(comment.text.trim());

/** Whether line `line` of `source` holds a comment and no code. */
const commentOnly = (source: SourceText, line: number) => (source.code[line - 1] ?? "").trim() === "" && (source.lines[line - 1] ?? "").trim() !== "";

/** The first line of the comments (and, in C#, attribute lines) directly above `line`; a blank line or code ends them. `line` itself when there are none. */
export function blockTop(source: SourceText, line: number): number {
  let top = line;
  for (let at = line - 1; at >= 1; at--) {
    if (!commentOnly(source, at) && !source.attributeOnly.has(at)) break;
    top = at;
  }
  return top;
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
    const line = site.anchors.find(anchor => trustedBetween(source, blockTop(source, anchor), anchor).length) ?? site.anchors[0]!;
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
    group.sites.sort((a, b) => Number(a.optional) - Number(b.optional) || a.line - b.line);
    const required = group.sites.filter(site => !site.optional).length;
    for (const comment of comments.slice(0, group.sites.length)) claimed.add(comment);
    for (const [index, site] of group.sites.entries()) {
      const comment = comments[index];
      if (comment !== undefined) lines.push(`justified  ${site.label}  ${where(group.source, site.line, root)}  ${comment.text.trim()}`);
      else if (!site.optional) {
        problems++;
        lines.push(`MISSING    ${site.label}  ${where(group.source, site.line, root)}  (${comments.length ? `${required} assumptions share the comments above it and only ${comments.length} TRUSTED comment(s) sit there: each needs its own` : "no \"// TRUSTED: <why>\" in the comments directly above it"})`);
      }
    }
    for (const extra of comments.slice(group.sites.length)) {
      problems++;
      claimed.add(extra);
      lines.push(`STRAY      ${where(group.source, extra.line, root)}  "${extra.text.trim()}" is one TRUSTED comment more than the ${group.sites.length} assumption(s) it sits above`);
    }
  }
  for (const source of sources) {
    if (!owned(source.path)) continue;
    for (const comment of source.comments) {
      if (!isTrusted(comment) || claimed.has(comment)) continue;
      problems++;
      lines.push(`STRAY      ${where(source, comment.line, root)}  "${comment.text.trim()}" sits on nothing the tool takes on trust`);
    }
  }
  return { lines, problems };
}

/** The gate's last line, which the prove command and CI read: `trust account: justified` only when nothing failed. */
export const verdict = (problems: number) => problems ? `trust account: ${problems} problem(s): read the lines above` : "trust account: justified";
