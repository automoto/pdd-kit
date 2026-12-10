/** One place a diagnostic's span covers: its file as cargo names it, from its first to its last character, lines and columns counted from 1. */
export type DiagnosticSpan = { file: string; lineStart: number; columnStart: number; lineEnd: number; columnEnd: number; primary: boolean };

/**
 * A diagnostic cargo gave for one of the run's targets: the package (its id, as cargo metadata names it) and the target
 * it is of, its level (`error`, `warning`, …), its message and its spans.
 */
export type CargoDiagnostic = { packageId: string; target: { name: string; kind: string[] }; level: string; message: string; spans: DiagnosticSpan[] };

/** What Verus's `--output-json` says of one crate it verified: the functions it lists, by their full names, and its results. */
export type VerusDocument = { functions: string[]; verified: number; errors: number; virError: boolean };

/** A run read whole: its diagnostics, its Verus documents, and each line it holds that can't be read as either. */
export type VerusRun = { records: { diagnostics: CargoDiagnostic[]; documents: VerusDocument[] }; unread: string[] };

/** The records cargo's `--message-format=json` writes that say nothing a refutation reads. */
const quietReasons = new Set(["compiler-artifact", "build-script-executed", "build-finished"]);

const isObject = (value: unknown): value is Record<string, unknown> => typeof value === "object" && value !== null && !Array.isArray(value);
const isCount = (value: unknown): value is number => typeof value === "number" && Number.isInteger(value) && value >= 0;
const isPlace = (value: unknown): value is number => typeof value === "number" && Number.isInteger(value) && value >= 1;

/** A cargo compiler-message's diagnostic, or undefined when it doesn't hold what one holds. */
function diagnosticOf(record: Record<string, unknown>): CargoDiagnostic | undefined {
  const target = record.target;
  const message = record.message;
  if (typeof record.package_id !== "string") return undefined;
  if (!isObject(target) || typeof target.name !== "string" || !Array.isArray(target.kind) || !target.kind.every(kind => typeof kind === "string")) return undefined;
  if (!isObject(message) || typeof message.level !== "string" || typeof message.message !== "string" || !Array.isArray(message.spans)) return undefined;
  const spans: DiagnosticSpan[] = [];
  for (const span of message.spans) {
    if (!isObject(span) || typeof span.file_name !== "string" || typeof span.is_primary !== "boolean") return undefined;
    if (!isPlace(span.line_start) || !isPlace(span.column_start) || !isPlace(span.line_end) || !isPlace(span.column_end)) return undefined;
    spans.push({ file: span.file_name, lineStart: span.line_start, columnStart: span.column_start, lineEnd: span.line_end, columnEnd: span.column_end, primary: span.is_primary });
  }
  return { packageId: record.package_id, target: { name: target.name, kind: target.kind as string[] }, level: message.level, message: message.message, spans };
}

/** A Verus `--output-json` document, or undefined when it doesn't hold what one holds. */
function documentOf(value: unknown): VerusDocument | undefined {
  if (!isObject(value) || !isObject(value["func-details"]) || !isObject(value["verification-results"])) return undefined;
  const results = value["verification-results"];
  if (!isCount(results.verified) || !isCount(results.errors) || typeof results["encountered-vir-error"] !== "boolean") return undefined;
  return { functions: Object.keys(value["func-details"]), verified: results.verified, errors: results.errors, virError: results["encountered-vir-error"] };
}

/**
 * The standard output of `cargo verus verify --message-format=json -- --output-json`, read whole. It holds these lines,
 * as the pinned cargo and Verus write them:
 * - One JSON line per cargo record (`{"reason": …}`). A `compiler-message` gives a diagnostic with its package, target,
 *   level and spans. A compiler-artifact, build-script-executed or build-finished record says nothing a refutation reads.
 * - Verus's JSON document for each crate it was given `--output-json` for, over many lines from a line `{` to a line `}`.
 * - Verus's plain `verification results:: N verified, M errors` line for a crate it wasn't given that flag for, such as
 *   vstd, and blank lines.
 * Every other line, a record of another reason, and a record or document that doesn't hold what it must, is unread,
 * named in the words the caller prints.
 */
export function readVerusRun(stdout: string): VerusRun {
  const diagnostics: CargoDiagnostic[] = [];
  const documents: VerusDocument[] = [];
  const unread: string[] = [];
  const lines = stdout.split(/\r?\n/);
  for (let at = 0; at < lines.length; at++) {
    const line = lines[at]!;
    if (!line.trim() || /^verification results:: \d+ verified, \d+ errors?$/.test(line.trim())) continue;
    if (line === "{") {
      const end = lines.indexOf("}", at);
      if (end < 0) {
        unread.push("a Verus document that never ends");
        break;
      }
      let parsed: unknown;
      try {
        parsed = JSON.parse(lines.slice(at, end + 1).join("\n"));
      } catch {
        parsed = undefined;
      }
      const document = documentOf(parsed);
      if (document === undefined) unread.push(`a Verus document that isn't one, at line ${at + 1}`);
      else documents.push(document);
      at = end;
      continue;
    }
    let record: unknown;
    try {
      record = line.startsWith("{") ? JSON.parse(line) : undefined;
    } catch {
      record = undefined;
    }
    if (!isObject(record) || typeof record.reason !== "string") {
      unread.push(`"${line.length > 200 ? `${line.slice(0, 200)}…` : line}"`);
      continue;
    }
    if (quietReasons.has(record.reason)) continue;
    if (record.reason !== "compiler-message") {
      unread.push(`a cargo record of reason "${record.reason}"`);
      continue;
    }
    const diagnostic = diagnosticOf(record);
    if (diagnostic === undefined) unread.push(`a compiler-message that isn't one, at line ${at + 1}`);
    else diagnostics.push(diagnostic);
  }
  return { records: { diagnostics, documents }, unread };
}
