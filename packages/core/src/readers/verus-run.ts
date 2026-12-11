import { printedText } from "../workflows/lib/printed-path.ts";

/** One place a diagnostic's span covers: its file as cargo names it, from its first to its last character, lines and columns counted from 1. */
export type DiagnosticSpan = { file: string; lineStart: number; columnStart: number; lineEnd: number; columnEnd: number; primary: boolean };

/**
 * A diagnostic cargo gave for one of the run's targets: the package (its id, as cargo metadata names it) and the target
 * it is of, its level (`error`, `warning`, …), its message and its spans.
 */
export type CargoDiagnostic = { packageId: string; target: { name: string; kind: string[] }; level: string; message: string; spans: DiagnosticSpan[] };

/**
 * What Verus's `--output-json` says of one crate it verified: the functions it lists, by their full names, and its
 * results, with whether it verified the entire crate (`is-verifying-entire-crate`, false under a `--verify-*` flag) and
 * whether it succeeded (`success`, which Verus writes only for an entire crate).
 */
export type VerusDocument = { functions: string[]; verified: number; errors: number; virError: boolean; entire: boolean; success: boolean };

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
  if (typeof results["is-verifying-entire-crate"] !== "boolean" || (results.success !== undefined && typeof results.success !== "boolean")) return undefined;
  return { functions: Object.keys(value["func-details"]), verified: results.verified, errors: results.errors, virError: results["encountered-vir-error"], entire: results["is-verifying-entire-crate"], success: results.success === true };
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
 * named in the words the caller prints. `quiet` is the reasons of the records read as saying nothing.
 */
export function readVerusRun(stdout: string, quiet: ReadonlySet<string> = quietReasons): VerusRun {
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
      unread.push(`"${printedText(line.slice(0, 200))}${line.length > 200 ? "…" : ""}"`);
      continue;
    }
    if (quiet.has(record.reason)) continue;
    if (record.reason !== "compiler-message") {
      unread.push(`a cargo record of reason "${printedText(record.reason)}"`);
      continue;
    }
    const diagnostic = diagnosticOf(record);
    if (diagnostic === undefined) unread.push(`a compiler-message that isn't one, at line ${at + 1}`);
    else diagnostics.push(diagnostic);
  }
  return { records: { diagnostics, documents }, unread };
}

/**
 * The standard output of a plain `cargo verus verify -- --output-json` run, whose root package's crates alone are given
 * `--output-json`, read whole: Verus's JSON document of each crate it was given the flag for, over many lines from a
 * line `{` to a line `}`, and the plain `verification results:: N verified, M errors` lines of the crates of other
 * packages. A cargo record of any reason or any other line, which a plain run's standard output never holds, is unread.
 */
export function readVerusDocuments(stdout: string): { records: VerusDocument[]; unread: string[] } {
  const read = readVerusRun(stdout, new Set());
  return { records: read.records.documents, unread: [...read.unread, ...read.records.diagnostics.map(diagnostic => `a cargo compiler-message, which a plain run never prints there: ${printedText(diagnostic.message.slice(0, 200))}`)] };
}

/**
 * The atoms the pinned Verus's VIR printer stopped on, from a run's standard error read whole: each is its sise
 * serializer's panic, Rust's `thread '…' panicked at …/sise-0.8.0/src/serializer.rs:146:9:` line (the pinned sise's
 * `assert!(crate::check_atom(atom), "invalid atom {:?}", atom)`), and then, on the next line, `invalid atom "<atom>"`,
 * the atom as Rust's Debug writes a string. Any other line, `invalid atom` without that panic before it among them,
 * is none.
 */
export function readPrinterStops(stderr: string): string[] {
  const lines = stderr.split(/\r?\n/);
  return lines.flatMap((line, at) => {
    if (!/^thread '[^']*'(?: \(\d+\))? panicked at .*[\\/]sise-0\.8\.0[\\/]src[\\/]serializer\.rs:146:9:$/.test(line)) return [];
    const atom = /^invalid atom "((?:[^"\\]|\\.)*)"$/.exec(lines[at + 1] ?? "");
    return atom === null ? [] : [atom[1]!];
  });
}
