import { scanGoSource } from "./annotations.ts";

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
 * Checks a Go or Gobra file for constructs that the pinned Gobra accepts unsoundly or can use to bypass verification:
 * - Raw `##(...)` in-file CLI directives (`Gobra.scala:266`), which can pass `--noVerify` and exit 0.
 * - `outline(...)` blocks (`OverflowChecksTransform.scala:142`), whose bodies skip `--overflow`.
 * - `float32` / `float64` (`FloatEncoding.scala:32-40`), encoded as uninterpreted Viper ints where `NaN == NaN`.
 * - `backend[...]` Viper backend annotations (`GobraParser.g4:198`).
 * - `import "C"` (`cgo`) and `import "unsafe"`.
 * - `assume` and `inhale` statements in Gobra annotations.
 */
export function gobraSoundnessProblems(file: string, rawText: string): GobraSoundnessProblem[] {
  const normalized = rawText.replace(/\r\n?/g, "\n");
  const rawLines = normalized.split("\n");
  const problems: GobraSoundnessProblem[] = [];

  for (let index = 0; index < rawLines.length; index++) {
    if (rawLines[index]!.includes("##(")) {
      problems.push({
        file,
        line: index + 1,
        kind: "directive",
        message: `${file}:${index + 1}: contains raw Gobra in-file CLI directive ##(...), which can inject flags such as --noVerify and skip verification`,
      });
    }
  }

  const { code, uncommented, comments } = scanGoSource(normalized);
  for (const comment of comments) {
    if (!comment.annotation) continue;
    const bodyLines = comment.body.split("\n");
    for (let offset = 0; offset < bodyLines.length; offset++) {
      const part = bodyLines[offset]!;
      const line = comment.line + offset;
      if (/\boutline\b/.test(part)) {
        problems.push({
          file,
          line,
          kind: "outline",
          message: `${file}:${line}: uses Gobra outline(...), whose body bypasses --overflow checking in the pinned Gobra`,
        });
      }
      if (/\bbackend\s*\[/.test(part)) {
        problems.push({
          file,
          line,
          kind: "backend-annotation",
          message: `${file}:${line}: uses Gobra backend[...] annotation, which passes unchecked pragmas to Viper`,
        });
      }
      if (/\bassume\b/.test(part)) {
        problems.push({
          file,
          line,
          kind: "assume",
          message: `${file}:${line}: uses Gobra assume, which introduces an unproven assumption`,
        });
      }
      if (/\binhale\b/.test(part)) {
        problems.push({
          file,
          line,
          kind: "inhale",
          message: `${file}:${line}: uses Gobra inhale, which introduces unproven permissions or facts`,
        });
      }
    }
  }

  const codeLines = code.split("\n");
  const uncommentedLines = uncommented.split("\n");
  for (let index = 0; index < codeLines.length; index++) {
    const line = index + 1;
    if (/\bfloat(?:32|64)\b/.test(codeLines[index]!)) {
      problems.push({
        file,
        line,
        kind: "float",
        message: `${file}:${line}: uses float32/float64, which the pinned Gobra encodes as uninterpreted Int (so NaN == NaN proves true)`,
      });
    }
    const un = uncommentedLines[index] ?? "";
    if (/(?:^|\s)import\s+"C"|^\s*"C"\s*$/.test(un)) {
      problems.push({
        file,
        line,
        kind: "cgo",
        message: `${file}:${line}: imports "C" (cgo), which Gobra does not verify`,
      });
    }
    if (/(?:^|\s)import\s+(?:[A-Za-z_.]\w*\s+)?"unsafe"|^\s*(?:[A-Za-z_.]\w*\s+)?"unsafe"\s*$/.test(un)) {
      problems.push({
        file,
        line,
        kind: "unsafe",
        message: `${file}:${line}: imports "unsafe", which breaks Gobra's memory model`,
      });
    }
  }

  return problems;
}
