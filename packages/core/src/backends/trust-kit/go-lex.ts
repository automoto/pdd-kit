/**
 * Single Go lexical scanner shared by `trust-kit/sites.ts`, `gobra/soundness.ts`, `gobra/annotations.ts`,
 * `gobra/trust.ts`, and `workflows/lib/mutants.ts`. Imports nothing, so the committed `trust-gate.mjs` bundles it cleanly.
 *
 * Follows the Go Language Specification:
 * - `//` line comments end at LF (`\n`), never U+2028/U+2029.
 * - `/* ... *\/` block comments do not nest.
 * - `` `...` `` raw string literals span multiple lines with NO backslash escapes (`` `\` `` closes at the second backtick).
 * - `"..."` interpreted strings and `'...'` rune literals support `\` escapes (never skipping `\n`) and end at quote or LF.
 * - `import` declarations are parsed from Go tokens (single or grouped `import ( ... )`, `"..."` or `` `...` `` paths).
 */

export interface GoComment {
  line: number;
  kind: "line" | "block";
  annotation: boolean;
  /** Full comment text as written (including delimiters). */
  raw: string;
  /** Inner annotation body for `//@` or `/*@ ... @*\/`; otherwise `""`. */
  body: string;
}

export interface GoImport {
  path: string;
  line: number;
}

export interface ScannedGo {
  /** Go code with comments and string/rune literal contents blanked to spaces, preserving line numbers. */
  code: string;
  /** Go code with comments blanked to spaces, keeping string/rune literals intact. */
  uncommented: string;
  comments: GoComment[];
  /** Import paths parsed from actual Go `import` declarations (never raw strings or comments). */
  imports: GoImport[];
}

export interface GoMasked {
  code: string;
  uncommented: string;
  comments: { line: number; text: string }[];
}

interface RawToken {
  kind: "ident" | "string" | "punct";
  text: string;
  line: number;
}

/** Unquotes a Go `"..."` or `` `...` `` import path string literal. */
function unquoteGoString(lit: string): string {
  if (lit.length < 2) return "";
  if (lit.startsWith("`") && lit.endsWith("`")) return lit.slice(1, -1);
  if (lit.startsWith('"') && lit.endsWith('"')) {
    try {
      return JSON.parse(lit) as string;
    } catch {
      return lit.slice(1, -1);
    }
  }
  return "";
}

/** Extracts `import` paths from top-level Go tokens (handles `import "x"`, `` import `x` ``, `import."x"`, `import ( ... )`). */
function parseGoImports(tokens: readonly RawToken[]): GoImport[] {
  const imports: GoImport[] = [];
  let i = 0;
  const readImportSpec = (): boolean => {
    if (i >= tokens.length) return false;
    const tok = tokens[i]!;
    if (tok.kind === "string") {
      imports.push({ path: unquoteGoString(tok.text), line: tok.line });
      i++;
      return true;
    }
    if ((tok.kind === "ident" || (tok.kind === "punct" && tok.text === ".")) && tokens[i + 1]?.kind === "string") {
      const str = tokens[i + 1]!;
      imports.push({ path: unquoteGoString(str.text), line: str.line });
      i += 2;
      return true;
    }
    return false;
  };

  while (i < tokens.length) {
    const tok = tokens[i]!;
    if (tok.kind === "ident" && tok.text === "import") {
      i++;
      if (tokens[i]?.kind === "punct" && tokens[i]!.text === "(") {
        i++;
        while (i < tokens.length && !(tokens[i]!.kind === "punct" && tokens[i]!.text === ")")) {
          if (tokens[i]!.kind === "punct" && tokens[i]!.text === ";") {
            i++;
            continue;
          }
          if (!readImportSpec()) i++;
        }
        if (tokens[i]?.kind === "punct" && tokens[i]!.text === ")") i++;
      } else {
        readImportSpec();
      }
      continue;
    }
    i++;
  }
  return imports;
}

/** Lexes a Go or Gobra source into masked `code`, `uncommented`, `comments`, and parsed `imports`. */
export function scanGoSource(rawText: string): ScannedGo {
  const text = rawText.replace(/\r\n?/g, "\n");
  const codeChars: string[] = [];
  const plainChars: string[] = [];
  const comments: GoComment[] = [];
  const tokens: RawToken[] = [];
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
      const annotation = raw.startsWith("//@");
      comments.push({ line: startLine, kind: "line", annotation, raw, body: annotation ? raw.slice(3) : "" });
      continue;
    }

    if (ch === "/" && next === "*") {
      const start = i;
      const startLine = line;
      i += 2;
      while (i < text.length && !(text[i] === "*" && text[i + 1] === "/")) {
        if (text[i] === "\n") line++;
        i++;
      }
      if (i < text.length) i += 2;
      const raw = text.slice(start, i);
      pushBlank(raw, codeChars);
      pushBlank(raw, plainChars);
      const annotation = raw.startsWith("/*@") && raw.endsWith("@*/") && raw.length >= 6;
      comments.push({ line: startLine, kind: "block", annotation, raw, body: annotation ? raw.slice(3, -3) : "" });
      continue;
    }

    if (ch === "`") {
      const start = i;
      const startLine = line;
      i++;
      while (i < text.length && text[i] !== "`") {
        if (text[i] === "\n") line++;
        i++;
      }
      if (i < text.length) i++;
      const lit = text.slice(start, i);
      const closed = lit.length > 1 && lit.endsWith("`");
      codeChars.push("`");
      pushBlank(lit.slice(1, closed ? -1 : undefined), codeChars);
      if (closed) codeChars.push("`");
      plainChars.push(lit);
      tokens.push({ kind: "string", text: lit, line: startLine });
      continue;
    }

    if (ch === '"' || ch === "'") {
      const quote = ch;
      const start = i;
      const startLine = line;
      i++;
      while (i < text.length && text[i] !== quote && text[i] !== "\n") {
        if (text[i] === "\\" && i + 1 < text.length && text[i + 1] !== "\n") i += 2;
        else i++;
      }
      if (i < text.length && text[i] === quote) i++;
      const lit = text.slice(start, i);
      const closed = lit.length > 1 && lit.endsWith(quote);
      codeChars.push(quote);
      pushBlank(lit.slice(1, closed ? -1 : undefined), codeChars);
      if (closed) codeChars.push(quote);
      plainChars.push(lit);
      if (quote === '"') tokens.push({ kind: "string", text: lit, line: startLine });
      continue;
    }

    if (ch === "\n") {
      line++;
      codeChars.push(ch);
      plainChars.push(ch);
      i++;
      continue;
    }

    if (ch === " " || ch === "\t" || ch === "\r") {
      codeChars.push(ch);
      plainChars.push(ch);
      i++;
      continue;
    }

    if (/[A-Za-z_]/.test(ch)) {
      const start = i;
      while (i < text.length && /[A-Za-z0-9_]/.test(text[i]!)) i++;
      const word = text.slice(start, i);
      codeChars.push(word);
      plainChars.push(word);
      tokens.push({ kind: "ident", text: word, line });
      continue;
    }

    codeChars.push(ch);
    plainChars.push(ch);
    tokens.push({ kind: "punct", text: ch, line });
    i++;
  }

  return {
    code: codeChars.join(""),
    uncommented: plainChars.join(""),
    comments,
    imports: parseGoImports(tokens),
  };
}

/** Thin wrapper used by `trust-kit/sites.ts` (`readSourceText(..., "go")`). */
export function maskGoSource(text: string): GoMasked {
  const scanned = scanGoSource(text);
  return {
    code: scanned.code,
    uncommented: scanned.uncommented,
    comments: scanned.comments
      .filter(comment => comment.kind === "line")
      .map(comment => ({ line: comment.line, text: comment.raw })),
  };
}
