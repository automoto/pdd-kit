/**
 * Reading Rust source as rustc lexes it, enough for the checks that need to know where code, comments and strings are:
 * line and block comments (block comments nest), string, byte-string, C-string and raw-string literals (`r`, `br` and
 * `cr`) with any number of `#`s, and char literals as against lifetimes. Nothing here parses Rust; it only says which characters are code.
 */

/** One comment: where it starts and ends, the line it starts on, whether it is a line comment, and its text. */
export type RustComment = { start: number; end: number; line: number; lineComment: boolean; text: string };

/** `text` with every comment and literal blanked to spaces (newlines kept, so offsets and lines stay), the comments, and where each literal is. */
export function maskRust(text: string): { code: string; comments: RustComment[]; literals: { start: number; end: number }[] } {
  const out = text.split("");
  const comments: RustComment[] = [];
  const literals: { start: number; end: number }[] = [];
  const blank = (from: number, to: number) => {
    for (let at = from; at < to; at++) if (out[at] !== "\n") out[at] = " ";
  };
  let line = 1;
  const lineAt = (from: number, to: number) => {
    for (let at = from; at < to; at++) if (text[at] === "\n") line++;
  };
  let at = 0;
  while (at < text.length) {
    const char = text[at]!;
    const next = text[at + 1];
    if (char === "/" && next === "/") {
      let end = at;
      while (end < text.length && text[end] !== "\n") end++;
      comments.push({ start: at, end, line, lineComment: true, text: text.slice(at, end) });
      blank(at, end);
      at = end;
    } else if (char === "/" && next === "*") {
      let depth = 0;
      let end = at;
      while (end < text.length) {
        if (text[end] === "/" && text[end + 1] === "*") { depth++; end += 2; }
        else if (text[end] === "*" && text[end + 1] === "/") { depth--; end += 2; if (depth === 0) break; }
        else end++;
      }
      comments.push({ start: at, end, line, lineComment: false, text: text.slice(at, end) });
      blank(at, end);
      lineAt(at, end);
      at = end;
    } else if (/[rbc]/.test(char) && !/[A-Za-z0-9_]/.test(text[at - 1] ?? "")) {
      // A raw string (`r"…"`, `br#"…"#`, a C string's `cr#"…"#`), a byte string or C string (`b"…"`, `c"…"`), or a byte.
      const raw = /^(?:br|cr|r)(#*)"/.exec(text.slice(at, at + 260));
      const byte = /^[bc]"/.exec(text.slice(at, at + 2)) ?? /^b'/.exec(text.slice(at, at + 2));
      if (raw) {
        const close = `"${raw[1]}`;
        const from = at + raw[0].length;
        const end = text.indexOf(close, from);
        const stop = end < 0 ? text.length : end + close.length;
        literals.push({ start: at, end: stop });
        blank(at, stop);
        lineAt(at, stop);
        at = stop;
      } else if (byte) {
        const stop = quoted(text, at + 1, text[at + 1]!);
        literals.push({ start: at, end: stop });
        blank(at, stop);
        lineAt(at, stop);
        at = stop;
      } else {
        if (char === "\n") line++;
        at++;
      }
    } else if (char === "\"") {
      const stop = quoted(text, at, "\"");
      literals.push({ start: at, end: stop });
      blank(at, stop);
      lineAt(at, stop);
      at = stop;
    } else if (char === "'") {
      // A char literal is one character or one escape between quotes; anything else is a lifetime or a label.
      const literal = /^'(?:\\(?:u\{[0-9a-fA-F_]*\}|x[0-9a-fA-F]{2}|.)|[^\\'\n])'/u.exec(text.slice(at, at + 16));
      if (literal) {
        literals.push({ start: at, end: at + literal[0].length });
        blank(at, at + literal[0].length);
        at += literal[0].length;
      } else at++;
    } else {
      if (char === "\n") line++;
      at++;
    }
  }
  return { code: out.join(""), comments, literals };
}

/** Just past the quote that closes the literal opening at `at` with `quote`, honouring backslash escapes. */
function quoted(text: string, at: number, quote: string): number {
  let end = at + 1;
  while (end < text.length && text[end] !== quote) end += text[end] === "\\" ? 2 : 1;
  return Math.min(end + 1, text.length);
}

/** The offset just past the bracket that closes the one at `open` in masked code, or the text's end. */
export function closingBracket(code: string, open: number): number {
  let depth = 0;
  for (let at = open; at < code.length; at++) {
    const char = code[at];
    if (char === "(" || char === "[" || char === "{") depth++;
    else if ((char === ")" || char === "]" || char === "}") && --depth === 0) return at + 1;
  }
  return code.length;
}

/** The line (1-based) of offset `at`. */
export const lineOf = (text: string, at: number) => {
  let line = 1;
  for (let index = 0; index < at && index < text.length; index++) if (text[index] === "\n") line++;
  return line;
};

/** Every `verus! { … }` body in masked code, as offsets, the braces included. */
export function verusBlocks(code: string): { start: number; end: number }[] {
  const blocks: { start: number; end: number }[] = [];
  for (const match of code.matchAll(/\bverus\s*!\s*\{/g)) {
    const open = match.index! + match[0].length - 1;
    if (blocks.some(block => block.start <= open && open < block.end)) continue;
    blocks.push({ start: open, end: closingBracket(code, open) });
  }
  return blocks;
}

/** Each outer attribute in masked code (`#[…]`, spaces allowed after `#`), with its offsets and its text. */
export function attributes(code: string): { start: number; end: number; inner: string }[] {
  const found: { start: number; end: number; inner: string }[] = [];
  for (const match of code.matchAll(/#\s*!?\s*\[/g)) {
    const open = match.index! + match[0].length - 1;
    const end = closingBracket(code, open);
    found.push({ start: match.index!, end, inner: code.slice(open + 1, end - 1) });
  }
  return found;
}

/** The identifier of masked Rust `code` that ends at offset `end`, read backwards, or "" when none does. */
export function wordEndingAt(code: string, end: number): string {
  let start = end;
  while (start >= 0 && /[A-Za-z0-9_]/.test(code[start]!)) start--;
  return code.slice(start + 1, end + 1);
}
