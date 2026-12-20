/**
 * Lexical masking for Go sources according to the Go Language Specification:
 * - `//` line comments end at LF (`\n`), never U+2028/U+2029.
 * - `/* ... *\/` block comments do not nest.
 * - `` `...` `` raw string literals span multiple lines and have NO backslash escapes (so `` `\` `` closes at the second backtick).
 * - `"..."` interpreted strings and `'...'` rune literals support `\` escapes and end at their closing quote or LF.
 * - `#` does not open a preprocessor directive.
 *
 * Imports nothing, so the committed trust gate can bundle it cleanly.
 */

export interface GoMasked {
  code: string;
  uncommented: string;
  comments: { line: number; text: string }[];
}

/**
 * Masks `text` (assumed LF-normalized) into `code` (comments and literal contents blanked to spaces, newlines kept),
 * `uncommented` (only comments blanked to spaces, newlines kept), and every `//` line comment with its 1-based line.
 */
export function maskGoSource(text: string): GoMasked {
  const codeChars: string[] = [];
  const plainChars: string[] = [];
  const comments: { line: number; text: string }[] = [];
  let line = 1;
  let i = 0;

  const pushBlank = (slice: string, target: string[]) => {
    for (let k = 0; k < slice.length; k++) target.push(slice[k] === "\n" ? "\n" : " ");
  };

  while (i < text.length) {
    const ch = text[i]!;
    const next = text[i + 1];

    if (ch === "/" && next === "/") {
      const start = i;
      const startLine = line;
      while (i < text.length && text[i] !== "\n") i++;
      const raw = text.slice(start, i);
      pushBlank(raw, codeChars);
      pushBlank(raw, plainChars);
      comments.push({ line: startLine, text: raw });
      continue;
    }

    if (ch === "/" && next === "*") {
      const start = i;
      i += 2;
      while (i < text.length && !(text[i] === "*" && text[i + 1] === "/")) {
        if (text[i] === "\n") line++;
        i++;
      }
      if (i < text.length) i += 2;
      const raw = text.slice(start, i);
      pushBlank(raw, codeChars);
      pushBlank(raw, plainChars);
      continue;
    }

    if (ch === "`") {
      const start = i;
      i++;
      while (i < text.length && text[i] !== "`") {
        if (text[i] === "\n") line++;
        i++;
      }
      if (i < text.length) i++;
      const lit = text.slice(start, i);
      codeChars.push("`");
      const closed = lit.length > 1 && lit.endsWith("`");
      pushBlank(lit.slice(1, closed ? -1 : undefined), codeChars);
      if (closed) codeChars.push("`");
      plainChars.push(lit);
      continue;
    }

    if (ch === '"' || ch === "'") {
      const quote = ch;
      const start = i;
      i++;
      while (i < text.length && text[i] !== quote && text[i] !== "\n") {
        if (text[i] === "\\" && i + 1 < text.length) i += 2;
        else i++;
      }
      if (i < text.length && text[i] === quote) i++;
      const lit = text.slice(start, i);
      codeChars.push(quote);
      const closed = lit.length > 1 && lit.endsWith(quote);
      pushBlank(lit.slice(1, closed ? -1 : undefined), codeChars);
      if (closed) codeChars.push(quote);
      plainChars.push(lit);
      continue;
    }

    if (ch === "\n") line++;
    codeChars.push(ch);
    plainChars.push(ch);
    i++;
  }

  return { code: codeChars.join(""), uncommented: plainChars.join(""), comments };
}
