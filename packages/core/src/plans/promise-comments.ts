/**
 * The comments a shown formal spec or model carries, read as the plan's words. A plan quotes its formal source exactly,
 * so a comment that says what a clause promises is the plan's invariant itself, word for word: the sentence its fold is
 * titled with. A comment the build needs that is no promise, such as a fact about the checker, opens with `Note:`.
 *
 * A comment is a run of whole comment lines, its markers taken off and its lines joined, so a sentence wrapped over two
 * lines reads as one, and two sentences stacked above one clause read as two:
 * - `//` and `/* … *\/` (Rust, TypeScript, C, C#), never a `//@` LemmaScript annotation, whose `//@ contract` lines are
 *   the function's intent and read as a comment of their own;
 * - `\*` and `(* … *)` (TLA+).
 * A doc comment (`///`, `/** … *\/`) describes a function and is never a clause's promise.
 *
 * A promise comment is one above a clause that promises: in Verus, a clause under `ensures` or `returns`; in
 * LemmaScript, an `//@ ensures` line, and every `//@ contract` line; in PAL, an `_ensures`; in pal-csharp, an
 * `[Ensures(…)]`. A comment above a `requires` states what callers must make true, and a definition's comments state
 * what it means, so neither is read as a promise. A model names its own definitions, so a model's comments are read
 * only for the invariant's sentence.
 *
 * Known limits: a comment at the end of a line of code is never read; nor is a promise a model states in a comment
 * it doesn't put above a definition.
 */

/**
 * A comment of a code block: its lines, each without its markers, the block's line each comes from, every block line
 * the comment takes (its markers' own lines included), and whether it sits above a promising clause.
 */
export interface Comment {
  lines: string[];
  at: number[];
  span: number[];
  promise: boolean;
}

/** The prefix of a comment the build needs that promises nothing, such as a fact about the checker. */
export const notePrefix = "Note:";

/** The languages whose comments read `//` and `/* … *\/`. */
const slashed = new Set(["rust", "rs", "verus", "typescript", "ts", "c", "csharp", "cs", "c#"]);

/**
 * A sentence as the plan compares it: its spaces as one, without a closing period, and its first letter in either
 * case, since a title opens with a capital that a comment may not.
 */
export const sentence = (text: string) => {
  const flat = text.replace(/\s+/g, " ").trim().replace(/\.$/, "").trim();
  return flat.charAt(0).toLowerCase() + flat.slice(1);
};

/** Whether a line opens a doc comment, which describes a function rather than a clause. */
const docComment = (line: string) => /^(?:\/\/\/(?!\/)|\/\*\*(?!\/))/.test(line);

/** A whole comment line's text without its markers, or nothing when the line is code. */
function commentText(line: string, language: string, open: { block?: string }): string | undefined {
  const trimmed = line.trim();
  if (open.block) {
    const close = trimmed.indexOf(open.block);
    if (close >= 0) {
      open.block = undefined;
      return trimmed.slice(0, close).replace(/^\*\s?/, "").trim();
    }
    return trimmed.replace(/^\*\s?/, "").trim();
  }
  if (slashed.has(language)) {
    if (/^\/\/@\s*contract\b/.test(trimmed)) return trimmed.replace(/^\/\/@\s*contract\b/, "").trim();
    if (trimmed.startsWith("//@")) return undefined;
    if (trimmed.startsWith("//")) return trimmed.replace(/^\/\/+!?/, "").trim();
    if (trimmed.startsWith("/*")) {
      const rest = trimmed.replace(/^\/\*+/, "");
      if (rest.includes("*/")) return rest.slice(0, rest.indexOf("*/")).trim();
      open.block = "*/";
      return rest.trim();
    }
    return undefined;
  }
  if (language === "tla" || language === "tlaplus") {
    if (trimmed.startsWith("\\*")) return trimmed.replace(/^\\\*+/, "").trim();
    if (trimmed.startsWith("(*")) {
      const rest = trimmed.replace(/^\(\*+/, "");
      if (rest.includes("*)")) return rest.slice(0, rest.indexOf("*)")).trim();
      open.block = "*)";
      return rest.trim();
    }
  }
  return undefined;
}

/** A line that opens a new item, its signature or an attribute above it, which leaves the clauses of the item before. */
const itemStart = /^\s*(?:pub\b|fn\b|proof\b|spec\b|open\b|closed\b|#\[|export\b|function\b|static\b|public\b|private\b)/;

/** Whether a line of code opens or continues a clause that promises, given the clause keyword it falls under in Verus. */
function promising(line: string, language: string, region: string | undefined): boolean {
  const trimmed = line.trim();
  if (itemStart.test(line) && !/^\s*(?:requires|ensures)/.test(line)) return false;
  if (language === "typescript" || language === "ts") return /^\/\/@\s*ensures\b/.test(trimmed);
  if (language === "c") return /\b_?ensures\s*\(/.test(trimmed);
  if (language === "csharp" || language === "cs" || language === "c#") return /\bEnsures\s*\(/.test(trimmed);
  const keyword = /^(requires|ensures|returns|recommends|decreases|invariant|opens_invariants|no_unwind)\b/.exec(trimmed)?.[1];
  return (keyword ?? region) === "ensures" || (keyword ?? region) === "returns";
}

/**
 * Whether a line of code opens a function's body, given the clause it falls under. Inside a clause, only a `{` that
 * starts the line or follows the clause's closing `,` does, since a `match` or an `if` in the clause ends its line
 * with `{` too; in the signature, a `{` after its `)` does as well. A body's comments say what the code does, never
 * what a clause promises.
 */
const opensBody = (line: string, region: string | undefined) => {
  const trimmed = line.trim();
  if (trimmed.startsWith("{") || /,\s*\{\s*$/.test(trimmed)) return true;
  return region === undefined && (/\)\s*\{\s*$/.test(trimmed) || (itemStart.test(line) && /\{\s*$/.test(trimmed)));
};

/**
 * Whether a comment's line goes on with the note above it: the note's sentence hasn't ended, and the line opens in
 * lower case, as the rest of a wrapped sentence does. Any other line after a note starts a comment of its own.
 */
const continuesNote = (note: string, line: string) => !/[.!?]$/.test(note.trim()) && /^\p{Ll}/u.test(line);

/**
 * The comments of a code block, each with whether it sits above a clause that promises. A `Note:` line starts a comment
 * of its own, which runs on over a wrapped line until its sentence ends, so a note and a promise stacked above one
 * clause are two comments.
 */
export function commentsOf(text: string, language: string): Comment[] {
  const comments: Comment[] = [];
  let pending: { runs: { lines: string[]; at: number[]; span: number[] }[]; doc: boolean } | undefined;
  let region: string | undefined;
  const open: { block?: string } = {};
  const close = (promise: boolean) => {
    for (const run of pending?.runs ?? []) comments.push({ lines: run.lines, at: run.at, span: run.span, promise });
    pending = undefined;
  };
  for (const [index, line] of text.split("\n").entries()) {
    const wasOpen = open.block !== undefined;
    const comment = commentText(line, language, open);
    if (comment !== undefined) {
      const doc = !wasOpen && docComment(line.trim());
      // A `//@ contract` line is the function's intent: a promise of its own, whatever follows it.
      if (/^\s*\/\/@\s*contract\b/.test(line)) {
        close(false);
        comments.push({ lines: [comment], at: [index], span: [index], promise: true });
        continue;
      }
      if (pending && pending.doc !== doc) close(false);
      pending ??= { runs: [{ lines: [], at: [], span: [] }], doc };
      let run = pending.runs.at(-1)!;
      if (comment && run.lines.length) {
        const note = run.lines[0]!.startsWith(notePrefix);
        if (comment.startsWith(notePrefix) || (note && !continuesNote(run.lines.at(-1)!, comment))) {
          run = { lines: [], at: [], span: [] };
          pending.runs.push(run);
        }
      }
      run.span.push(index);
      if (comment) {
        run.lines.push(comment);
        run.at.push(index);
      }
      continue;
    }
    if (!line.trim()) {
      close(false);
      continue;
    }
    const keyword = /^\s*(requires|ensures|returns|recommends|decreases|invariant|opens_invariants|no_unwind)\b/.exec(line)?.[1];
    if (pending) close(!pending.doc && pending.runs.some(run => run.lines.length > 0) && slashed.has(language) && promising(line, language, region));
    if (keyword) region = keyword;
    // A new item's signature leaves the clauses of the one before.
    else if (itemStart.test(line) && !/^\s*(?:requires|ensures)/.test(line)) {
      region = undefined;
    }
    // A body's comments are the code's own, until the next item's signature.
    if (opensBody(line, region)) region = "body";
  }
  close(false);
  return comments.filter(comment => comment.lines.length);
}

/** The runs a comment's lines split into, each reading as one of `allowed`, or nothing when they don't. */
export function sentencesOf(lines: readonly string[], allowed: ReadonlySet<string>): { start: number; end: number; text: string }[] | undefined {
  const from = new Array<number | undefined>(lines.length + 1).fill(undefined);
  from[0] = 0;
  for (let start = 0; start < lines.length; start++) {
    if (from[start] === undefined) continue;
    for (let end = start + 1; end <= lines.length; end++) {
      if (from[end] === undefined && allowed.has(sentence(lines.slice(start, end).join(" ")))) from[end] = start;
    }
  }
  if (from[lines.length] === undefined) return undefined;
  const runs: { start: number; end: number; text: string }[] = [];
  for (let end = lines.length; end > 0; end = from[end]!) {
    const start = from[end]!;
    runs.unshift({ start, end, text: sentence(lines.slice(start, end).join(" ")) });
  }
  return runs;
}

/**
 * A code block as an invariant's fold shows it: the promise comments that read as `kept` stay, and every other promise
 * comment, of another invariant in `titles` or of none, goes, its lines with it. A note stays, as does a comment above
 * a clause that promises nothing.
 */
export function keepingOnly(text: string, language: string, kept: string, titles: ReadonlySet<string>): string {
  const keep = sentence(kept);
  const lines = text.split("\n");
  const dropped = new Set<number>();
  /** A block comment written anew from the lines it keeps, in place of its whole span. */
  const rewritten = new Map<number, string[]>();
  const all = new Set([...titles, keep]);
  for (const comment of commentsOf(text, language)) {
    // A model marks no promise of its own: a comment there reads as one when it is invariants' sentences.
    const promise = slashed.has(language) ? comment.promise : sentencesOf(comment.lines, all) !== undefined;
    if (!promise || isNote(comment)) continue;
    const runs = sentencesOf(comment.lines, all);
    if (!runs || !runs.some(run => run.text === keep)) {
      for (const line of comment.span) dropped.add(line);
      continue;
    }
    const gone = new Set(runs.filter(run => run.text !== keep).flatMap(run => comment.at.slice(run.start, run.end)));
    if (!gone.size) continue;
    // A block comment whose opening or closing mark sits on a line that goes is written anew around what stays.
    const first = comment.span[0]!;
    const last = comment.span.at(-1)!;
    const marks = /^(\s*)(\/\*+|\(\*+)/.exec(lines[first]!);
    if (marks && (gone.has(first) || gone.has(last))) {
      const [, indent, opener] = marks as unknown as [string, string, string];
      const closer = opener.startsWith("/*") ? "*/" : "*)";
      const stays = comment.at.flatMap((line, index) => gone.has(line) ? [] : [comment.lines[index]!]);
      rewritten.set(first, stays.map((line, index) =>
        `${indent}${index === 0 ? opener : " ".repeat(opener.length)} ${line}${index === stays.length - 1 ? ` ${closer}` : ""}`));
      for (const line of comment.span) dropped.add(line);
      continue;
    }
    for (const line of gone) dropped.add(line);
  }
  return lines.flatMap((line, index) => rewritten.get(index) ?? (dropped.has(index) ? [] : [line])).join("\n");
}

/** Whether a comment's lines read, run by run, as sentences each of which is one of `allowed`. */
export function readsAs(lines: readonly string[], allowed: ReadonlySet<string>): boolean {
  const reach = new Array<boolean>(lines.length + 1).fill(false);
  reach[0] = true;
  for (let start = 0; start < lines.length; start++) {
    if (!reach[start]) continue;
    for (let end = start + 1; end <= lines.length; end++) {
      if (allowed.has(sentence(lines.slice(start, end).join(" ")))) reach[end] = true;
    }
  }
  return reach[lines.length]!;
}

/** Whether some run of a comment's lines reads as `wanted`. */
export function holds(lines: readonly string[], wanted: string): boolean {
  const target = sentence(wanted);
  for (let start = 0; start < lines.length; start++) {
    for (let end = start + 1; end <= lines.length; end++) {
      if (sentence(lines.slice(start, end).join(" ")) === target) return true;
    }
  }
  return false;
}

/** Whether a comment is a note the build needs, which promises nothing. */
export const isNote = (comment: Comment) => comment.lines[0]!.startsWith(notePrefix);

/** The text of `candidates` closest to `text`, by the words they share, to name beside a mismatch. */
export function closest(text: string, candidates: readonly string[]): string | undefined {
  const words = (value: string) => new Set(value.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? []);
  const mine = words(text);
  let best: { candidate: string; score: number } | undefined;
  for (const candidate of candidates) {
    const theirs = words(candidate);
    const shared = [...mine].filter(word => theirs.has(word)).length;
    const score = shared / Math.max(1, new Set([...mine, ...theirs]).size);
    if (!best || score > best.score) best = { candidate, score };
  }
  return best?.candidate;
}
