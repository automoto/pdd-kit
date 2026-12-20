import { printedPath } from "../../workflows/lib/printed-path.ts";
import { scanGoSource, type ScannedGo } from "../trust-kit/go-lex.ts";

export type GobraSoundnessKind =
  | "directive"
  | "outline"
  | "float"
  | "backend-annotation"
  | "cgo"
  | "unsafe"
  | "assume"
  | "inhale";

export interface GobraSoundnessProblem {
  file: string;
  line: number;
  kind: GobraSoundnessKind;
  message: string;
}

/**
 * Checks a Go or `.gobra` file for constructs that the pinned Gobra accepts unsoundly or can use to bypass verification:
 * - Raw `##(...)` in-file CLI directives (`Gobra.scala:266`), which can pass `--noVerify` and exit 0.
 * - `outline(...)` blocks (`OverflowChecksTransform.scala:142`), whose bodies skip `--overflow`.
 * - `float32` / `float64` (`FloatEncoding.scala:32-40`), encoded as uninterpreted Viper ints where `NaN == NaN`.
 * - `backend[...]` Viper backend annotations (`GobraParser.g4:198`).
 * - `import "C"` (`cgo`) and `import "unsafe"` (parsed from real Go `import` declarations).
 * - `assume` and `inhale` statements in Gobra annotations (and in top-level `.gobra` code).
 */
export function gobraSoundnessProblems(file: string, rawText: string, scanned?: ScannedGo): GobraSoundnessProblem[] {
  const shown = printedPath(file);
  const normalized = rawText.replace(/\r\n?/g, "\n");
  const rawLines = normalized.split("\n");
  const problems: GobraSoundnessProblem[] = [];

  for (let index = 0; index < rawLines.length; index++) {
    if (rawLines[index]!.includes("##(")) {
      problems.push({
        file,
        line: index + 1,
        kind: "directive",
        message: `${shown}:${index + 1}: contains raw Gobra in-file CLI directive ##(...), which can inject flags such as --noVerify and skip verification`,
      });
    }
  }

  const lexed = scanned ?? scanGoSource(normalized);
  const checkGobraLine = (lineText: string, line: number) => {
    if (/\boutline\b/.test(lineText)) {
      problems.push({
        file,
        line,
        kind: "outline",
        message: `${shown}:${line}: uses Gobra outline(...), whose body bypasses --overflow checking in the pinned Gobra`,
      });
    }
    if (/\bbackend\s*\[/.test(lineText)) {
      problems.push({
        file,
        line,
        kind: "backend-annotation",
        message: `${shown}:${line}: uses Gobra backend[...] annotation, which passes unchecked pragmas to Viper`,
      });
    }
    if (/\bassume\b/.test(lineText)) {
      problems.push({
        file,
        line,
        kind: "assume",
        message: `${shown}:${line}: uses Gobra assume, which introduces an unproven assumption`,
      });
    }
    if (/\binhale\b/.test(lineText)) {
      problems.push({
        file,
        line,
        kind: "inhale",
        message: `${shown}:${line}: uses Gobra inhale, which introduces unproven permissions or facts`,
      });
    }
    if (/\bfloat(?:32|64)\b/.test(lineText)) {
      problems.push({
        file,
        line,
        kind: "float",
        message: `${shown}:${line}: uses float32/float64, which the pinned Gobra encodes as uninterpreted Int (so NaN == NaN proves true)`,
      });
    }
  };

  for (const comment of lexed.comments) {
    if (!comment.annotation) continue;
    const bodyLines = comment.body.split("\n");
    for (let offset = 0; offset < bodyLines.length; offset++) {
      checkGobraLine(bodyLines[offset]!, comment.line + offset);
    }
  }

  const isGobraSpecFile = /\.gobra$/i.test(file);
  const codeLines = lexed.code.split("\n");
  for (let index = 0; index < codeLines.length; index++) {
    const lineNo = index + 1;
    const codeLine = codeLines[index]!;
    if (isGobraSpecFile) {
      checkGobraLine(codeLine, lineNo);
    } else if (/\bfloat(?:32|64)\b/.test(codeLine)) {
      problems.push({
        file,
        line: lineNo,
        kind: "float",
        message: `${shown}:${lineNo}: uses float32/float64, which the pinned Gobra encodes as uninterpreted Int (so NaN == NaN proves true)`,
      });
    }
  }

  for (const imp of lexed.imports) {
    if (imp.path === "C") {
      problems.push({
        file,
        line: imp.line,
        kind: "cgo",
        message: `${shown}:${imp.line}: imports "C" (cgo), which Gobra does not verify`,
      });
    } else if (imp.path === "unsafe") {
      problems.push({
        file,
        line: imp.line,
        kind: "unsafe",
        message: `${shown}:${imp.line}: imports "unsafe", which breaks Gobra's memory model`,
      });
    }
  }

  return problems;
}
