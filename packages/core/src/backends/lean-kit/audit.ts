/**
 * Lean's own account of a built project, for the commands that print it. `runLeanAudit` runs pdd-kit's audit program, which
 * loads the built project's modules as data and prints every constant with its pp.all type and value and its axioms; what
 * that means is for the reader to say. `normalizeStatement` reads a Lean statement without Lean, so two Trust cards can be
 * compared clause for clause.
 */
import { fileURLToPath } from "node:url";

import { parseLeanAudit, type AuditedConstant } from "./audit-records.ts";
import { pinnedLeanEnvironment } from "./elan.ts";
import { processFailure, runProcess, truncationNote, type ProcessResult } from "../../workflows/lib/processes.ts";

/** A command a gate ran on a Lean project, shaped like the workflows' verification records. */
export type LeanRun = {
  command: string;
  exit_code: number | null;
  output: string;
  timed_out: boolean;
  /** Set when some of the command's output was dropped; `output` then starts with a line saying what was cut. */
  output_truncated?: true;
};

/** How a Lean run is bounded: `timeoutMs` when a caller gives one; a check or a proof has no wall-clock limit otherwise. */
export type LeanRunOptions = { signal: AbortSignal; timeoutMs?: number; env?: NodeJS.ProcessEnv };

const outputKept = 20_000;

/**
 * The command's stdout and stderr as one text, cut to its last `outputKept` characters, with a first line saying what
 * was cut whenever the process runner or this cut dropped any of it, so lost diagnostics are never silent.
 */
function runOutput(result: ProcessResult, stdout: string, lead?: string): Pick<LeanRun, "output" | "output_truncated"> {
  const joined = `${stdout}${stdout && result.stderr ? "\n" : ""}${result.stderr}`;
  const notes = [
    ...(truncationNote(result) ? [truncationNote(result)!] : []),
    ...(joined.length > outputKept ? [`only the last ${outputKept} characters of its output are shown`] : []),
  ];
  const body = [...(lead ? [lead] : []), ...(notes.length ? [`[output cut: ${notes.join("; ")}]`] : []), joined.slice(-outputKept)].join("\n");
  return { output: body, ...(notes.length ? { output_truncated: true as const } : {}) };
}

const identifierChar = /[\p{L}\p{N}_'!?]/u;
const interpolatingPrefix = /(?:[\p{L}_][\p{L}\p{N}_']*!\s*|(?<![\p{L}\p{N}_'!?.])(?:throwError|throwErrorAt\s+\S+|dbg_trace|trace\[[^\]\n]*\])\s+)$/u;
const prefixLookback = 256;

/** What each character of Lean source is: code, comment, literal text, an interpolation hole's code, a `{…}` run inside a plain string, or a `«…»` name in code or in a hole. */
const Kind = { Code: 0, Comment: 1, Literal: 2, Hole: 3, PlainBraces: 4, QuotedName: 5, HoleQuotedName: 6 } as const;

/**
 * Classifies every character of `text`: nested block and doc comments, line comments, string literals (raw `r#"…"#`
 * ones included), character literals and `«…»` names. Interpolated strings (`s!"…"`, `s! "…"`, `m!"…"`, `f!"…"`, and
 * the strings `throwError`, `dbg_trace` and `trace[…]` read) keep each `{…}` hole as code, lexed in turn. With
 * `interpolateAll`, every string is lexed as interpolated, for audits that must not trust the prefix guess.
 */
function classifyLean(text: string, interpolateAll = false): Uint8Array {
  const kinds = new Uint8Array(text.length);
  const rawString = /r(#*)"/y;
  const charLiteral = /'(?:\\(?:x[0-9a-fA-F]{2}|u[0-9a-fA-F]{4}|.)|[^\\'\n])'/uy;
  const interpolates = (at: number) => interpolateAll || interpolatingPrefix.test(text.slice(Math.max(0, at - prefixLookback), at));
  const matchAt = (pattern: RegExp, at: number) => {
    pattern.lastIndex = at;
    return pattern.exec(text);
  };
  const code = (start: number, inHole: boolean): number => {
    let at = start;
    let braces = 0;
    while (at < text.length) {
      const char = text[at]!;
      const afterIdentifier = identifierChar.test(text[at - 1] ?? " ");
      const raw = char === "r" && !afterIdentifier ? matchAt(rawString, at) : null;
      const character = char === "'" && !afterIdentifier ? matchAt(charLiteral, at) : null;
      if (inHole && char === "}") {
        if (!braces) return at;
        braces--;
        at++;
      } else if (inHole && char === "{") {
        braces++;
        at++;
      } else if (text.startsWith("--", at)) {
        const newline = text.indexOf("\n", at);
        const stop = newline < 0 ? text.length : newline;
        kinds.fill(Kind.Comment, at, stop);
        at = stop;
      } else if (text.startsWith("/-", at)) {
        let depth = 0;
        let stop = at;
        while (stop < text.length) {
          if (text.startsWith("/-", stop)) { depth++; stop += 2; }
          else if (text.startsWith("-/", stop)) { depth--; stop += 2; if (!depth) break; }
          else stop++;
        }
        kinds.fill(Kind.Comment, at, stop);
        at = stop;
      } else if (char === "«") {
        const close = text.indexOf("»", at + 1);
        const stop = close < 0 ? text.length : close + 1;
        kinds.fill(Kind.QuotedName, at, stop);
        at = stop;
      } else if (char === '"') {
        at = string(at, interpolates(at));
      } else if (raw) {
        const closing = `"${raw[1]}`;
        const close = text.indexOf(closing, at + raw[0].length);
        const stop = close < 0 ? text.length : close + closing.length;
        kinds.fill(Kind.Literal, at, stop);
        at = stop;
      } else if (character) {
        kinds.fill(Kind.Literal, at, at + character[0].length);
        at += character[0].length;
      } else at++;
    }
    return at;
  };
  const plainBracesEnd = (open: number): number | undefined => {
    let depth = 0;
    for (let at = open; at < text.length; at++) {
      const char = text[at]!;
      if (char === "\\") at++;
      else if (char === '"') return undefined;
      else if (char === "{") depth++;
      else if (char === "}" && !--depth) return at;
    }
    return undefined;
  };
  const string = (open: number, interpolated: boolean): number => {
    let segment = open;
    let at = open + 1;
    while (at < text.length && text[at] !== '"') {
      if (text[at] === "\\") {
        at += 2;
        continue;
      }
      if (text[at] === "{") {
        const close = interpolated ? code(at + 1, true) : plainBracesEnd(at);
        if (close !== undefined) {
          kinds.fill(Kind.Literal, segment, at + 1);
          if (interpolated) {
            for (let inner = at + 1; inner < close; inner++) {
              if (kinds[inner] === Kind.Code) kinds[inner] = Kind.Hole;
              else if (kinds[inner] === Kind.QuotedName) kinds[inner] = Kind.HoleQuotedName;
            }
          } else kinds.fill(Kind.PlainBraces, at + 1, close);
          segment = close;
          at = close + 1;
          continue;
        }
      }
      at++;
    }
    const stop = Math.min(at + 1, text.length);
    kinds.fill(Kind.Literal, segment, stop);
    return stop;
  };
  code(0, false);
  return kinds;
}

/** The audit program pdd-kit ships: `lake env lean --run <it> <modules...>` in a built Lake project. */
export const leanAuditProgram = fileURLToPath(new URL("./PddKitAudit.lean", import.meta.url));

export { isAuditedConstant, nativeAxioms, parseLeanAudit, standardAxioms, type AuditedConstant } from "./audit-records.ts";

/** What the audit program found in a built project: its modules and every constant they hold. */
export type LeanAudit = LeanRun & {
  modules: string[];
  constants: AuditedConstant[];
  /** Why the output can't be trusted whole; any problem makes `ok` false. */
  problems: string[];
  ok: boolean;
};

/**
 * Runs the audit program on `modules` of the Lake project at `dir`. Build the project first. With `buildRoots`, the
 * project's constants are those of every module whose .olean lies under one of those build directories, such as a
 * proof project's own and the formal project's it requires; with `allPackages`, those of every module the modules load
 * from outside Lean's own toolchain, every Lake dependency at any depth included; otherwise those under `dir`'s own
 * `.lake/build`.
 */
export async function runLeanAudit(dir: string, options: LeanRunOptions & { modules: readonly string[]; buildRoots?: readonly string[]; allPackages?: boolean }): Promise<LeanAudit> {
  const scope = options.allPackages ? ["--all-packages"] : (options.buildRoots ?? []).flatMap(root => ["--build-root", root]);
  const lean = await pinnedLeanEnvironment(dir, options.env ?? process.env);
  // The pinned toolchain's own lake and lean, by absolute path, never ones PATH names: `lake env` puts the workspace's own
  // bin folders first on the PATH it runs its command with (see pinnedLeanInstalled).
  const command = ["problem" in lean ? "lake" : lean.lake, "env", "problem" in lean ? "lean" : lean.lean, "--run", leanAuditProgram, ...scope, ...options.modules];
  if ("problem" in lean) {
    return { command: command.join(" "), exit_code: null, output: lean.problem, timed_out: false, modules: [...options.modules], constants: [], problems: [lean.problem], ok: false };
  }
  const result = await runProcess(command, { cwd: dir, timeoutMs: options.timeoutMs, signal: options.signal, env: lean.env });
  const problem = processFailure(result, options.timeoutMs);
  const parsed = parseLeanAudit(result.stdout, options.modules);
  const problems = problem ? [`the audit ${problem}`, ...parsed.problems] : parsed.problems;
  return {
    command: command.join(" "),
    exit_code: result.exit_code,
    ...runOutput(result, problem ? "" : `${parsed.constants.length} constants in ${parsed.modules.join(", ")}`),
    timed_out: result.timed_out,
    ...parsed,
    problems,
    ok: !problems.length,
  };
}

/** `text` with comments removed and every run of whitespace outside string and character literals and `«…»` names collapsed to one space. */
export function normalizeStatement(text: string): string {
  const kinds = classifyLean(text);
  let out = "";
  let pendingSpace = false;
  for (let at = 0; at < text.length; at++) {
    const kind = kinds[at]!;
    const char = text[at]!;
    if (kind === Kind.Literal || kind === Kind.PlainBraces || kind === Kind.QuotedName || kind === Kind.HoleQuotedName) {
      if (pendingSpace && out) out += " ";
      pendingSpace = false;
      out += char;
    } else if (kind === Kind.Comment || /\s/.test(char)) pendingSpace = true;
    else {
      if (pendingSpace && out) out += " ";
      pendingSpace = false;
      out += char;
    }
  }
  return out;
}
