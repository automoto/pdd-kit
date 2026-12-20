import type { SourceMarker } from "../types.ts";

/** One Go comment or Gobra annotation comment, with its 1-based start line and text. */
export interface GoComment {
  line: number;
  kind: "line" | "block";
  annotation: boolean;
  /** The full comment text as written (including delimiters). */
  raw: string;
  /** For Gobra annotations (`//@ ...` or `/*@ ... @*\/`), the inner annotation body; otherwise `""`. */
  body: string;
}

/** Result of lexing a Go source into code (comments and string/rune literals blanked) and comments. */
export interface ScannedGo {
  /** Go code with comments and string/rune literal contents blanked to spaces, preserving line numbers. */
  code: string;
  /** Go code with comments blanked to spaces, keeping string/rune literals intact (e.g. for import paths). */
  uncommented: string;
  comments: GoComment[];
}

/**
 * Lexes a Go source according to the Go lexical spec: `//` line comments, non-nested `/* ... *\/` block comments,
 * `"..."` interpreted strings, `` `...` `` multi-line raw strings (no escapes), and `'...'` rune literals.
 */
export function scanGoSource(rawText: string): ScannedGo {
  const text = rawText.replace(/\r\n?/g, "\n");
  const codeChars: string[] = [];
  const uncommentedChars: string[] = [];
  const comments: GoComment[] = [];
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
      pushBlank(raw, uncommentedChars);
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
      pushBlank(raw, uncommentedChars);
      const annotation = raw.startsWith("/*@") && raw.endsWith("@*/") && raw.length >= 6;
      comments.push({ line: startLine, kind: "block", annotation, raw, body: annotation ? raw.slice(3, -3) : "" });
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
      pushBlank(lit.slice(1, lit.endsWith("`") ? -1 : undefined), codeChars);
      if (lit.length > 1 && lit.endsWith("`")) codeChars.push("`");
      uncommentedChars.push(lit);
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
      pushBlank(lit.slice(1, lit.endsWith(quote) ? -1 : undefined), codeChars);
      if (lit.length > 1 && lit.endsWith(quote)) codeChars.push(quote);
      uncommentedChars.push(lit);
      continue;
    }

    if (ch === "\n") line++;
    codeChars.push(ch);
    uncommentedChars.push(ch);
    i++;
  }

  return { code: codeChars.join(""), uncommented: uncommentedChars.join(""), comments };
}

/** Contract clause keywords whose expressions state a function or method's contract. */
const contractClausePattern = /^\s*(?:requires|ensures|preserves)\b(.*)$/;

/** Extracts Gobra contract clause expressions (`requires`, `ensures`, `preserves`) from `text`. */
export function gobraContractClauses(text: string): string[] {
  const { comments } = scanGoSource(text);
  const clauses: string[] = [];
  for (const comment of comments) {
    if (!comment.annotation) continue;
    for (const part of comment.body.split("\n")) {
      const match = contractClausePattern.exec(part);
      if (match?.[1]?.trim()) clauses.push(match[1].trim());
    }
  }
  return clauses;
}

/**
 * Finds lines in a Go or Gobra source that carry assumption, escape, or cheat-catalogue markers for `report` to show
 * an agent. Never a verdict on its own.
 */
export function gobraMarkers(text: string): SourceMarker[] {
  const normalized = text.replace(/\r\n?/g, "\n");
  const rawLines = normalized.split("\n");
  const markers: SourceMarker[] = [];

  for (let index = 0; index < rawLines.length; index++) {
    const lineText = rawLines[index]!;
    if (lineText.includes("##(")) {
      markers.push({ line: index + 1, marker: "in-file Gobra CLI directive ##(...)", text: lineText.trim() });
    }
  }

  const { code, uncommented, comments } = scanGoSource(normalized);
  for (const comment of comments) {
    if (!comment.annotation) continue;
    const bodyLines = comment.body.split("\n");
    for (let offset = 0; offset < bodyLines.length; offset++) {
      const part = bodyLines[offset]!;
      const lineNo = comment.line + offset;
      const trimmed = (rawLines[lineNo - 1] ?? part).trim();
      if (/\bassume\b/.test(part)) markers.push({ line: lineNo, marker: "assume", text: trimmed });
      if (/\binhale\b/.test(part)) markers.push({ line: lineNo, marker: "inhale", text: trimmed });
      if (/\btrusted\b/.test(part)) markers.push({ line: lineNo, marker: "trusted", text: trimmed });
      if (/\baxiom\b/.test(part)) markers.push({ line: lineNo, marker: "axiom", text: trimmed });
      if (/\boutline\b/.test(part)) markers.push({ line: lineNo, marker: "outline", text: trimmed });
      if (/\bbackend\s*\[/.test(part)) markers.push({ line: lineNo, marker: "backend[...]", text: trimmed });
    }
  }

  const codeLines = code.split("\n");
  const uncommentedLines = uncommented.split("\n");
  for (let index = 0; index < codeLines.length; index++) {
    const lineNo = index + 1;
    const trimmed = (rawLines[index] ?? "").trim();
    if (/\bfloat(?:32|64)\b/.test(codeLines[index]!)) {
      markers.push({ line: lineNo, marker: "float32/float64", text: trimmed });
    }
    const un = uncommentedLines[index] ?? "";
    if (/(?:^|\s)import\s+"C"|^\s*"C"\s*$/.test(un)) {
      markers.push({ line: lineNo, marker: 'import "C" (cgo)', text: trimmed });
    }
    if (/(?:^|\s)import\s+(?:[A-Za-z_.]\w*\s+)?"unsafe"|^\s*(?:[A-Za-z_.]\w*\s+)?"unsafe"\s*$/.test(un)) {
      markers.push({ line: lineNo, marker: 'import "unsafe"', text: trimmed });
    }
  }

  return markers;
}
