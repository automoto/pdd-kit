import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

import { sh } from "../../shell-lines.ts";
import { runProcess, shellQuote } from "../../workflows/lib/processes.ts";
import { realPathAsStored } from "../../workflows/lib/repository-paths.ts";
import { modelSuffix } from "../layout.ts";
import type { Command } from "../types.ts";
import { previousRoot, verifiedRoot } from "./unit.ts";
import { tlcConfigGapsAwk } from "./config.ts";
import { javaRuntimePin, tlaJar, tlaJarInShell, tlaToolsPin, verifiedDownload } from "./pins.ts";

const javaOptions = ["-XX:+UseParallelGC"];

/*
 * Each TLC run gets a temporary folder of its own as Java's java.io.tmpdir. TLC copies each standard module it reads
 * from its jar (Naturals, Sequences, …) into that folder, and deletes it when it exits. Two runs that share a folder,
 * such as mutate's checks running side by side, can read a module the other is rewriting or has just deleted. That run
 * then fails with a parse error, exit 150, which says nothing about the spec.
 */

export interface TlcRun {
  command: string;
  output: string;
  exitCode: number | null;
  timedOut: boolean;
}

/**
 * Runs TLC from the pinned jar on `spec` in `cwd`, with `config` when given (TLC otherwise reads the `.cfg` named like
 * the spec) and any other TLC options in `args`. Its states go to a scratch folder that is removed after, so a run leaves
 * nothing in the project. What TLC printed comes back whole, standard error after standard output.
 */
export async function runTlc(spec: string, options: { cwd: string; signal: AbortSignal; config?: string; args?: readonly string[]; timeoutMs?: number; jar?: string; env?: NodeJS.ProcessEnv }): Promise<TlcRun> {
  const made = await mkdtemp(join(resolve(tmpdir()), "pdd-kit-tlc-"));
  try {
    // Absolute and physical, as TLC runs in `cwd`; the folder mkdtemp made is removed whatever happens after.
    const meta = realPathAsStored(made);
    const argv = ["java", ...javaOptions, `-Djava.io.tmpdir=${meta}`, "-cp", options.jar ?? tlaJar(), "tlc2.TLC", "-cleanup", "-metadir", join(meta, "states"), ...options.config === undefined ? [] : ["-config", options.config], ...options.args ?? [], spec];
    const result = await runProcess(argv, { cwd: options.cwd, signal: options.signal, env: options.env, ...options.timeoutMs === undefined ? {} : { timeoutMs: options.timeoutMs } });
    return {
      command: argv.map(shellQuote).join(" "),
      output: [result.stdout, result.stderr, result.error ?? ""].filter(Boolean).join("\n"),
      exitCode: result.exit_code,
      timedOut: result.timed_out,
    };
  } finally {
    await rm(made, { recursive: true, force: true });
  }
}

const tlcRuntime = [
  sh`jre="\${PDD_KIT_TOOLS_HOME:-$HOME/.pdd-kit/tools}/"${javaRuntimePin.tool}/${javaRuntimePin.version}`.text,
  'if [ -x "$jre/bin/java" ]; then java() { "$jre/bin/java" "$@"; }; fi',
  `jar=${tlaJarInShell}`,
  `[ -f "$jar" ] || { echo "No tla2tools.jar ${tlaToolsPin.version} at $jar: run the TLA+ backend's install command first." >&2; exit 1; }`,
];

/**
 * Shell lines that refuse a run whose result is unchecked, reading TLC's output in `$out` and its configuration in
 * `$cfg`: no "Model checking completed" line, states left on the queue, liveness under symmetry, a configuration that
 * checks nothing, or a simulation or depth-first search. The configuration is read token by token as TLC reads it, so
 * neither a comment nor a line break hides what it says. They also refuse a run that printed an error or a violation,
 * as parseTlcOutput reads one (an `Error: ` line other than a trace's header, or TLC's count of errors), whatever its exit
 * status: what TLC said it found outweighs how it exited. A pass needs all of them to be clear.
 */
const uncheckedRefusals = [
  `  if ! grep -qx 'Model checking completed. No error has been found.' "$out"; then echo "UNCHECKED: TLC didn't finish exploring the states of $spec with $cfg" >&2; status=1; fi`,
  `  left=$(grep -E '^[0-9]+ states generated, [0-9]+ distinct states found, [0-9]+ states left on queue\\.$' "$out" | tail -n 1 | sed -E 's/.* ([0-9]+) states left on queue\\./\\1/')`,
  `  if [ "\${left:-none}" != 0 ]; then echo "UNCHECKED: TLC stopped with \${left:-an unknown number of} states left on its queue for $spec with $cfg" >&2; status=1; fi`,
  `  if ! gaps=$(awk ${shellQuote(tlcConfigGapsAwk)} "$cfg"); then echo "UNCHECKED: awk couldn't read $cfg, so what it checks is unknown" >&2; status=1; fi`,
  `  if grep -q 'Declaring symmetry during liveness checking is dangerous' "$out" || case "$gaps" in *liveness-under-symmetry*) true;; *) false;; esac; then echo "UNCHECKED: $cfg checks temporal properties under SYMMETRY, where TLC may miss a violation" >&2; status=1; fi`,
  `  case "$gaps" in *checks-nothing*) echo "UNCHECKED: $cfg names no invariant and no property and turns deadlock checking off, so TLC checked nothing" >&2; status=1;; esac`,
  `  if grep -qE '^Running (Random Simulation|depth-first search)' "$out"; then echo "UNCHECKED: TLC ran a simulation or a depth-first search for $spec with $cfg, which never explores every reachable state" >&2; status=1; fi`,
  `  if [ "$code" -eq 0 ] && { grep -E '^Error: ' "$out" | grep -qvxE 'Error: The behavior up to this point is:|Error: The following behavior constitutes a counter-example:' || grep -qE '^\\*\\*\\* Errors: [0-9]+$' "$out"; }; then echo "FAILED: TLC printed an error or a violation for $spec with $cfg, though it exited 0" >&2; status=1; fi`,
];

const discoverConfigs = [
  sh`find . -type d \\( -name .git -o -name node_modules -o -name .lake -o -name .pdd-kit -o -name .atomic -o -path '*/test/fixtures' \\) -prune -o -type d -name ${`*${modelSuffix}`} -prune -print0 > "$meta/units" || exit 1`.text,
  sh`set -- ${previousRoot}/*/*.cfg ${verifiedRoot}/*/*.cfg`.text,
  'while IFS= read -r -d "" folder; do',
  '  configs=("$folder"/*.cfg)',
  '  if [ ! -f "${configs[0]}" ]; then echo "No .cfg in $folder" >&2; exit 1; fi',
  '  set -- "$@" "${configs[@]}"',
  'done < "$meta/units"',
];

/**
 * TLC on the unit's `configs` glob, or all model folders in CI: each `<Name>.cfg` with a `<Name>.tla`
 * beside it, run in its folder, printing what TLC prints. The command fails when TLC fails on any of them, when a `.cfg`
 * has no module beside it, or when the glob matches none. `strict` also fails on a run whose result is unchecked, as the prove command must: a bound
 * TLC stopped at, a liveness check under symmetry or a configuration that checks nothing is never a proof. When TLC's only
 * failures are that it couldn't read the spec or the configuration (its exit status 150 or 151: a parse or semantic
 * error), it checked no property, so the command exits 125, as a check does that can't test what it was given.
 */
export function tlcOverConfigs(configs: string | undefined, strict: boolean): Command {
  const script = [
    "set -u",
    ...tlcRuntime,
    // The scratch folder must exist, and its path is made absolute and physical, with no CDPATH: TLC runs from the
    // configuration's folder. Its removal is armed with the name mktemp gave, before anything else can fail. The template
    // names TMPDIR itself, as macOS's mktemp -d with none ignores it.
    `made=$(mktemp -d "\${TMPDIR:-/tmp}/pdd-kit-tlc.XXXXXX") || { echo "No scratch folder could be made for TLC, so it didn't run." >&2; exit 1; }`,
    'trap \'rm -rf "$made"\' EXIT',
    `meta=$(CDPATH= cd -P -- "$made" && pwd -P) && [ -d "$meta" ] || { echo "No scratch folder could be made for TLC, so it didn't run." >&2; exit 1; }`,
    "status=0",
    "unread=0",
    "runs=0",
    ...configs === undefined ? discoverConfigs : [],
    `for cfg in ${configs ?? '"$@"'}; do`,
    '  [ -f "$cfg" ] || continue',
    '  spec="${cfg%.cfg}.tla"',
    '  if [ ! -f "$spec" ]; then echo "$cfg has no $spec beside it" >&2; status=1; continue; fi',
    "  runs=$((runs + 1))",
    '  out="$meta/out-$runs"',
    '  printf "== TLC on %s with %s\\n" "$spec" "$cfg"',
    '  case "$cfg" in */*) dir=${cfg%/*} ;; *) dir=. ;; esac',
    '  mkdir "$meta/tmp-$runs" || { echo "TLC\'s temporary folder $meta/tmp-$runs couldn\'t be made, so TLC didn\'t run." >&2; exit 1; }',
    `  (CDPATH= cd -- "\${dir:-/}" && java ${javaOptions.join(" ")} -Djava.io.tmpdir="$meta/tmp-$runs" -cp "$jar" tlc2.TLC -workers auto -cleanup -metadir "$meta/states-$runs" -config "\${cfg##*/}" "\${spec##*/}") > "$out" 2>&1`,
    "  code=$?",
    '  cat "$out"',
    '  if [ "$code" -eq 150 ] || [ "$code" -eq 151 ]; then unread=1; continue; fi',
    '  if [ "$code" -ne 0 ]; then status=1; continue; fi',
    ...strict ? uncheckedRefusals : [],
    "done",
    `if [ "$runs" -eq 0 ]; then echo ${shellQuote(`No .cfg with a .tla of the same name matches ${configs ?? "the project's model folders"}: TLC checked nothing`)} >&2; exit 1; fi`,
    'if [ "$status" -eq 0 ] && [ "$unread" -eq 1 ]; then exit 125; fi',
    'exit "$status"',
  ].join("\n");
  return { argv: configs === undefined ? ["bash", "--norc", "--noprofile", "-c", script] : ["sh", "-c", script] };
}

export const installTlaTools: Command = {
  lock: tlaToolsPin,
  argv: ["sh", "-c", [
    "set -eu",
    `dir="\${PDD_KIT_TOOLS_HOME:-$HOME/.pdd-kit/tools}/${tlaToolsPin.tool}/${tlaToolsPin.version}"`,
    'mkdir -p "$dir"',
    'cd "$dir"',
    `if [ -f tla2tools.jar ] && [ "$( (sha256sum tla2tools.jar 2>/dev/null || shasum -a 256 tla2tools.jar) | cut -d' ' -f1)" = ${tlaToolsPin.sha256} ]; then exit 0; fi`,
    ...verifiedDownload("tla2tools.jar", tlaToolsPin.url, tlaToolsPin.sha256),
  ].join("\n")],
};

const smokeSpec = "---- MODULE Smoke ----\nEXTENDS Naturals\nVARIABLE x\nInit == x = 0\nNext == x < 2 /\\ x' = x + 1\nBounded == x <= 2\n====\n";
const smokeConfig = "INIT Init\nNEXT Next\nINVARIANT Bounded\nCHECK_DEADLOCK FALSE\n";

/** Ready: Java runs, and the pinned TLC checks a three-state smoke spec to completion in a scratch folder. */
export const tlaReady: Command = {
  argv: ["sh", "-c", [
    "set -eu",
    ...tlcRuntime,
    "java -version",
    'made=$(mktemp -d "${TMPDIR:-/tmp}/pdd-kit-tlc.XXXXXX")',
    'trap \'rm -rf "$made"\' EXIT',
    'd=$(CDPATH= cd -P -- "$made" && pwd -P)',
    `printf '%s' ${shellQuote(smokeSpec)} > "$d/Smoke.tla"`,
    `printf '%s' ${shellQuote(smokeConfig)} > "$d/Smoke.cfg"`,
    `(cd "$d" && java ${javaOptions.join(" ")} -Djava.io.tmpdir="$d" -cp "$jar" tlc2.TLC -cleanup -metadir "$d/states" -config Smoke.cfg Smoke.tla) | tee "$d/out"`,
    `grep -qx 'Model checking completed. No error has been found.' "$d/out"`,
  ].join("\n")],
};
