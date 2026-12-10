import { readFStarOutput } from "../../readers/fstar.ts";
import type { SourceMarker } from "../types.ts";
import { scanMarks } from "./fstar-scan-rules.ts";

/** F*'s escape-hatch report: every use of `assume`, `admit`, `magic`, `unsafe_coerce`, a top-level `assume` and the options that admit queries, under `--report_assumes`. */
export const escapeReport = 335;
/** "Tactics admitted goal": a goal a tactic such as `tadmit` admitted, which `--report_assumes` reports only as this warning. */
export const tacticAdmit = 296;

/** One message F* printed with `--message_format json`: its level, its warning or error number, its text and the file and line it is about. */
export interface FStarMessage { level: string; number: number; text: string; file: string | undefined; line: number }

/**
 * Each issue F* printed in `output`, read by readers/fstar.ts, its number -1 when F* gives none; the most errors F* says it
 * reported, 0 when it says none; each module F* says it verified as an implementation (`Verified module: <name>`);
 * whether F* says it discharged every verification condition; and each line that isn't an issue or one of F*'s own
 * lines of what it verified or reported, which a reader can't use.
 */
export function readFStarMessages(output: string): { messages: FStarMessage[]; errorsReported: number; verified: string[]; discharged: boolean; unreadable: string[] } {
  const read = readFStarOutput(output);
  const messages = read.records.flatMap(record => record.kind === "issue" ? [{ ...record.issue, number: record.issue.number ?? -1 }] : []);
  const errorsReported = Math.max(0, ...read.records.flatMap(record => record.kind === "errors" ? [record.count] : []));
  const verified = read.records.flatMap(record => record.kind === "verified" && !record.iface ? [record.module] : []);
  const discharged = read.records.some(record => record.kind === "errors" && record.count === 0);
  return { messages, errorsReported, verified, discharged, unreadable: read.unread };
}

/**
 * What F* said, as lines to read: each module it verified, each error, each escape hatch it reported (335, from
 * `--report_assumes`) and each goal a tactic admitted (296), by file and line. F* reports nothing for `assume val`,
 * `[@@admitted]` or Pulse's own `admit()`, `assume_` and `assume p`, so an empty list of escapes says only that F* saw none.
 */
export function describeFStarOutput(output: string): string[] {
  const read = readFStarOutput(output);
  const lines = read.records.flatMap(record => record.kind === "verified" ? [`F* says: Verified ${record.iface ? "i'face (or impl+i'face)" : "module"}: ${record.module}`] : []);
  for (const record of read.records) {
    if (record.kind !== "issue") continue;
    const message = record.issue;
    const where = `${message.file ?? "?"}:${message.line}`;
    if (message.level === "Error") lines.push(`ERROR ${message.number ?? -1} ${where}: ${message.text}`);
    else if (message.number === escapeReport) lines.push(`ASSUMPTION reported (335) ${where}: ${message.text}`);
    else if (message.number === tacticAdmit) lines.push(`ADMITTED GOAL reported (296) ${where}: ${message.text}`);
  }
  if (read.unread.length) lines.push(`${read.unread.length} line(s) F* printed that pdd-kit can't read; read the raw output`);
  return lines;
}

/**
 * The names whose every use is an escape hatch, in F* or Pulse: Prims' `admit`, `magic`, `unsafe_coerce` and `_assume`
 * (what the `assume` keyword desugars to); the `admitted` and `admit_termination` attributes; the tactics library's
 * admits; and Pulse's `assume_`, `stt_admit` and `as_atomic`.
 */
export const escapeNames: readonly string[] = [
  "admit", "admitted", "admit_termination", "admit1", "admit_all", "admit_dump", "admit_dump_t", "tadmit", "tadmit_t",
  "magic", "unsafe_coerce", "_assume", "assume", "assume_", "stt_admit", "as_atomic",
];

/**
 * The names that hand the solver options of their own from inside a module, past every `#set-options`: F*'s VConfig
 * (`check_with`, `set_vconfig`), the raw solver options it carries (`z3smtopt`, `z3cliopt`), with which an `(assert
 * false)` sent to Z3 proves anything, and a tactic's `set_options` (`FStar.Tactics.set_options "--admit_smt_queries
 * true"`).
 */
export const solverOverrides: readonly string[] = ["check_with", "set_vconfig", "z3smtopt", "z3cliopt", "set_options"];

/**
 * The lines of F* or Pulse source that name an escape hatch or a solver override where F* reads code, set an option other
 * than a solver limit, switch to opaque code (`#lang-` or a fenced block) or hold a character that makes the file read
 * differently from how it renders. The source is split into tokens the way F*'s lexer splits it, so a comment or a string
 * hides only what it hides from F*: a string holding `(*` or `//`, a character literal holding a quote, `// IN F*:`, a
 * name ending in a prime and a pragma's string with escapes in it all leave the code after them scanned. Each mark
 * names the column of every token it is for. A plain scan for generated or short files: the grammar's view is the
 * compiler's.
 */
export function scanFStarSource(source: string): (SourceMarker & { columns: number[] })[] {
  const original = source.split("\n");
  return scanMarks(source).map(mark => ({ line: mark.line, marker: mark.marker, text: original[mark.line - 1]!.trim().slice(0, 160), columns: mark.columns }));
}

/** The variables in `env` that change what F* checks or which solver answers for it, with their values: FSTAR_*, OTHERFLAGS, ADMIT, Z3*, and the dynamic loader's LD_* and DYLD_*. */
export function fstarEnvironmentNotes(env: NodeJS.ProcessEnv): string[] {
  return Object.entries(env)
    .filter(([name]) => name.startsWith("FSTAR_") || name === "OTHERFLAGS" || name === "ADMIT" || name.startsWith("Z3") || name.startsWith("LD_") || name.startsWith("DYLD_"))
    .map(([name, value]) => `${name}=${value}`);
}
