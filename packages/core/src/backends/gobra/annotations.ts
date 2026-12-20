import { scanGoSource, type GoComment, type ScannedGo } from "../trust-kit/go-lex.ts";
import type { SourceMarker } from "../types.ts";
import { gobraSoundnessProblems } from "./soundness.ts";

export { scanGoSource, type GoComment, type ScannedGo };

/** Contract clause keywords whose expressions state a function or method's contract. */
const contractClausePattern = /^\s*(?:requires|ensures|preserves)\b(.*)$/;

/** Gobra `trusted` modifier at statement/declaration modifier position (not a variable name in an expression). */
export const gobraTrustedModifier = /^\s*(?:(?:ghost|pure|opaque)\s+)*trusted\b/;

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

const soundnessMarkerNames: Record<string, string> = {
  directive: "in-file Gobra CLI directive ##(...)",
  outline: "outline",
  float: "float32/float64",
  "backend-annotation": "backend[...]",
  cgo: 'import "C" (cgo)',
  unsafe: 'import "unsafe"',
  assume: "assume",
  inhale: "inhale",
};

/**
 * Finds lines in a Go or `.gobra` source that carry assumption, escape, or soundness markers for `report` to show an
 * agent. Never a verdict on its own.
 */
export function gobraMarkers(text: string, file = "source.go"): SourceMarker[] {
  const normalized = text.replace(/\r\n?/g, "\n");
  const rawLines = normalized.split("\n");
  const scanned = scanGoSource(normalized);
  const markers: SourceMarker[] = [];

  for (const problem of gobraSoundnessProblems(file, normalized, scanned)) {
    markers.push({
      line: problem.line,
      marker: soundnessMarkerNames[problem.kind] ?? problem.kind,
      text: (rawLines[problem.line - 1] ?? "").trim(),
    });
  }

  const addTrustMarkers = (lineText: string, lineNo: number) => {
    const trimmed = (rawLines[lineNo - 1] ?? lineText).trim();
    if (gobraTrustedModifier.test(lineText)) markers.push({ line: lineNo, marker: "trusted", text: trimmed });
    if (/\baxiom\b/.test(lineText)) markers.push({ line: lineNo, marker: "axiom", text: trimmed });
  };

  for (const comment of scanned.comments) {
    if (!comment.annotation) continue;
    const bodyLines = comment.body.split("\n");
    for (let offset = 0; offset < bodyLines.length; offset++) {
      addTrustMarkers(bodyLines[offset]!, comment.line + offset);
    }
  }

  if (/\.gobra$/i.test(file)) {
    const codeLines = scanned.code.split("\n");
    for (let index = 0; index < codeLines.length; index++) {
      addTrustMarkers(codeLines[index]!, index + 1);
    }
  }

  return markers;
}
