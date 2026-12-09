import type { SourceMarker } from "../types.ts";

/** F*'s escape-hatch report: every use of `assume`, `admit`, `magic`, `unsafe_coerce`, a top-level `assume` and the options that admit queries, under `--report_assumes`. */
export const escapeReport = 335;
/** "Tactics admitted goal": a goal a tactic such as `tadmit` admitted, which `--report_assumes` reports only as this warning. */
export const tacticAdmit = 296;

/** One message F* printed with `--message_format json`: its level, its warning or error number, its text and the file and line it is about. */
export interface FStarMessage { level: string; number: number; text: string; file: string | undefined; line: number }

/** Each JSON message in `output`, and each line that starts like one but isn't, which a reader can't use. */
export function readFStarMessages(output: string): { messages: FStarMessage[]; unreadable: string[] } {
  const messages: FStarMessage[] = [];
  const unreadable: string[] = [];
  for (const line of output.split("\n")) {
    if (!line.startsWith("{")) continue;
    try {
      const value = JSON.parse(line) as { msg?: unknown; level?: unknown; number?: unknown; range?: { use?: { file_name?: unknown; start_pos?: { line?: unknown } }; def?: { file_name?: unknown; start_pos?: { line?: unknown } } } | null };
      const at = value.range?.use ?? value.range?.def;
      messages.push({
        level: typeof value.level === "string" ? value.level : "",
        number: typeof value.number === "number" ? value.number : -1,
        text: Array.isArray(value.msg) ? value.msg.map(String).join(" ") : String(value.msg ?? ""),
        file: typeof at?.file_name === "string" ? at.file_name : undefined,
        line: typeof at?.start_pos?.line === "number" ? at.start_pos.line : 0,
      });
    } catch {
      unreadable.push(line);
    }
  }
  return { messages, unreadable };
}

/**
 * What F* said, as lines to read: each module it verified, each error, each escape hatch it reported (335, from
 * `--report_assumes`) and each goal a tactic admitted (296), by file and line. F* reports nothing for `assume val`,
 * `[@@admitted]` or Pulse's own `admit()`, `assume_` and `assume p`, so an empty list of escapes says only that F* saw none.
 */
export function describeFStarOutput(output: string): string[] {
  const { messages, unreadable } = readFStarMessages(output);
  const lines = output.split("\n").map(line => line.trim()).filter(line => /^Verified (module|i'face)/.test(line)).map(line => `F* says: ${line}`);
  for (const message of messages) {
    const where = `${message.file ?? "?"}:${message.line}`;
    if (message.level === "Error") lines.push(`ERROR ${message.number} ${where}: ${message.text}`);
    else if (message.number === escapeReport) lines.push(`ASSUMPTION reported (335) ${where}: ${message.text}`);
    else if (message.number === tacticAdmit) lines.push(`ADMITTED GOAL reported (296) ${where}: ${message.text}`);
  }
  if (unreadable.length) lines.push(`${unreadable.length} line(s) F* printed that start like a JSON message and aren't one; read the raw output`);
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

/** The options a `#set-options`, `#push-options` or `#reset-options` line may set without admitting anything: they tune the solver and unfolding. */
const harmlessOptions = new Set(["z3rlimit", "z3rlimit_factor", "z3seed", "fuel", "ifuel", "initial_fuel", "max_fuel", "initial_ifuel", "max_ifuel", "z3refresh", "split_queries"]);

/**
 * The lines of F* or Pulse source that name an escape hatch or a solver override, set an option other than a solver limit, switch to opaque
 * code (`#lang-` or a fenced block) or hold a character that makes the file read differently from how it renders. A
 * plain scan with comments and strings blanked, for generated or short files: the grammar's view is the compiler's.
 */
export function scanFStarSource(source: string): SourceMarker[] {
  const blanked = source.replace(/\(\*[\s\S]*?\*\)/g, match => match.replace(/[^\n]/g, " ")).replace(/\/\/[^\n]*/g, match => " ".repeat(match.length)).replace(/"(?:[^"\\\n]|\\.)*"/g, match => `"${" ".repeat(match.length - 2)}"`);
  const found: SourceMarker[] = [];
  const lines = blanked.split("\n");
  const original = source.split("\n");
  for (const [index, line] of lines.entries()) {
    const note = (marker: string) => found.push({ line: index + 1, marker, text: original[index]!.trim().slice(0, 160) });
    for (const name of new Set(line.match(/(?<![\w'.])(?:[A-Z][\w']*\.)*[a-z_][\w']*/g)?.map(word => word.split(".").at(-1)!) ?? [])) {
      if (escapeNames.includes(name)) note(name);
      else if (solverOverrides.includes(name)) note(`${name}: solver options set from inside the module`);
    }
    const pragma = /^\s*#(?:set|push|reset)-options\s+"([^"]*)"/.exec(original[index]!);
    if (pragma) for (const option of pragma[1]!.match(/--[\w]+/g) ?? []) if (!harmlessOptions.has(option.slice(2))) note(`option ${option}`);
    if (/^\s+#lang-/.test(line)) note("#lang line with leading spaces: F* checks what follows, but a grammar reads it as opaque");
    if (/^\s*```/.test(line)) note("fenced block F* checks as Pulse");
    if (/[\u061c\u200e\u200f\u202a-\u202e\u2066-\u2069\u0085\u00a0\u1680\u2000-\u200a\u2028\u2029\u202f\u205f\u3000\ufeff]/.test(original[index]!)) note("hidden or non-ASCII whitespace character");
  }
  return found;
}

/** The variables in `env` that change what F* checks or which solver answers for it, with their values: FSTAR_*, OTHERFLAGS, ADMIT, Z3*, and the dynamic loader's LD_* and DYLD_*. */
export function fstarEnvironmentNotes(env: NodeJS.ProcessEnv): string[] {
  return Object.entries(env)
    .filter(([name]) => name.startsWith("FSTAR_") || name === "OTHERFLAGS" || name === "ADMIT" || name.startsWith("Z3") || name.startsWith("LD_") || name.startsWith("DYLD_"))
    .map(([name, value]) => `${name}=${value}`);
}
