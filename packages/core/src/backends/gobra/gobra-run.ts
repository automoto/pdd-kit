import { existsSync } from "node:fs";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

import { sh } from "../../shell-lines.ts";
import { runProcess, shellQuote } from "../../workflows/lib/processes.ts";
import { javaBinary } from "../java-kit/pins.ts";
import { absolutePathLines } from "../path-program.ts";
import { posixSh } from "../sh.ts";
import type { Command } from "../types.ts";
import { ensureGobra, gobraPin, gobraZ3Pin, javaRuntimePin } from "./pins.ts";
import { goModuleName, goModuleRoot } from "./unit.ts";

/** One Viper member entry inside Gobra's `stats.json`. */
export interface GobraViperMemberStat {
  name: string;
  taskName: string;
  time: number;
  nodeType: string;
  success: boolean;
  cached: boolean;
  fromImport: boolean;
  hasBody: boolean;
  verified: boolean;
}

/** One Gobra member entry inside Gobra's `stats.json`. */
export interface GobraMemberStat {
  id: string;
  pkgId: string;
  pkg: string;
  name: string;
  args: string;
  nodeType: string;
  trusted: boolean;
  abstract: boolean;
  viperMembers: GobraViperMemberStat[];
  dependencies: string[];
}

export interface GobraRunOptions {
  cwd: string;
  noVerify?: boolean;
  checkConsistency?: boolean;
  includeDirs?: readonly string[];
  collectStats?: boolean;
}

export interface GobraRunResult {
  command: string;
  exitCode: number | null;
  stdout: string;
  stderr: string;
  output: string;
  stats?: GobraMemberStat[];
  statsError?: string;
}

/** Extracts Gobra error lines from combined output for refusal reasons and summaries. */
export function gobraErrorLines(output: string): string[] {
  const lines = output.replace(/\r\n?/g, "\n").split("\n");
  const errors: string[] = [];
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i]!;
    if (line.includes("Error at:") || line.includes("ERROR viper.gobra.") || line.includes("Exception:") || line.includes("LogicException")) {
      errors.push(line.trim());
      const next = lines[i + 1]?.trim();
      if (line.includes("Error at:") && next && !next.startsWith("0") && !next.startsWith("1") && !next.startsWith("2")) {
        errors.push(next);
      }
    }
  }
  return errors;
}

/** Parses `stats.json` written by Gobra's `--gobraDirectory`. */
export function parseGobraStats(text: string): GobraMemberStat[] {
  const parsed: unknown = JSON.parse(text);
  if (!Array.isArray(parsed)) throw new Error("Gobra stats.json is not a JSON array");
  return parsed as GobraMemberStat[];
}

/** Runs the pinned Gobra jar on `files` with mandatory `--overflow` and `--noassumeInjectivityOnInhale`. */
export async function runGobra(
  files: readonly string[],
  options: GobraRunOptions,
  signal: AbortSignal,
): Promise<GobraRunResult> {
  const { jar, z3, env } = await ensureGobra(signal);
  const java = env.JAVA_HOME ? javaBinary(env.JAVA_HOME) : "java";
  const resolved = files.map(file => resolve(options.cwd, file));
  const moduleRoot = resolved.length ? goModuleRoot(resolved[0]!, options.cwd) : resolve(options.cwd);
  const moduleName = goModuleName(moduleRoot);
  const statsDir = options.collectStats ? await mkdtemp(join(tmpdir(), "pdd-kit-gobra-stats-")) : undefined;

  const argv: string[] = [
    java,
    "-Xss128m",
    "-Dfile.encoding=UTF-8",
    "-jar",
    jar,
    "--backend",
    "SILICON",
    "--z3Exe",
    z3,
    "--overflow",
    "--noassumeInjectivityOnInhale",
  ];
  if (moduleName) argv.push("--module", moduleName);
  const includes = new Set<string>([moduleRoot, ...(options.includeDirs ?? []).map(dir => resolve(options.cwd, dir))]);
  for (const dir of includes) argv.push("--include", dir);
  if (options.noVerify) argv.push("--noVerify");
  if (options.checkConsistency) argv.push("--checkConsistency");
  if (statsDir) argv.push("--gobraDirectory", statsDir);
  argv.push("-i", ...resolved);

  const cleanEnv: NodeJS.ProcessEnv = { ...env };
  delete cleanEnv.JAVA_TOOL_OPTIONS;
  delete cleanEnv.Z3_EXE;

  try {
    const run = await runProcess(argv, { cwd: moduleRoot, env: cleanEnv, signal });
    const output = `${run.stdout}${run.stderr}`;
    let stats: GobraMemberStat[] | undefined;
    let statsError: string | undefined;
    if (statsDir) {
      const statsPath = join(statsDir, "stats.json");
      if (existsSync(statsPath)) {
        try {
          stats = parseGobraStats(await readFile(statsPath, "utf8"));
        } catch (error) {
          statsError = error instanceof Error ? error.message : String(error);
        }
      } else {
        statsError = "Gobra wrote no stats.json";
      }
    }
    return {
      command: argv.map(shellQuote).join(" "),
      exitCode: run.exit_code,
      stdout: run.stdout,
      stderr: run.stderr,
      output,
      stats,
      statsError,
    };
  } finally {
    if (statsDir) await rm(statsDir, { recursive: true, force: true });
  }
}

/** POSIX shell lines that locate the pinned Temurin JRE, `gobra.jar`, and `gobra-z3` in `PDD_KIT_TOOLS_HOME`. */
export const pinnedGobraLines: readonly string[] = [
  sh`jre="\${PDD_KIT_TOOLS_HOME:-$HOME/.pdd-kit/tools}/"${javaRuntimePin.tool}/${javaRuntimePin.version}`.text,
  'if [ -x "$jre/bin/java" ]; then JAVA="$jre/bin/java"; elif [ -x "$jre/bin/java.exe" ]; then JAVA="$jre/bin/java.exe"; else echo "No pinned Temurin JRE at $jre: run the Gobra backend\'s install command first." >&2; exit 127; fi',
  sh`GOBRA_JAR="\${PDD_KIT_TOOLS_HOME:-$HOME/.pdd-kit/tools}/"${gobraPin.tool}/${gobraPin.version}/gobra.jar`.text,
  '[ -f "$GOBRA_JAR" ] || { echo "No pinned gobra.jar at $GOBRA_JAR: run the Gobra backend\'s install command first." >&2; exit 127; }',
  sh`Z3_BASE="\${PDD_KIT_TOOLS_HOME:-$HOME/.pdd-kit/tools}/"${gobraZ3Pin.tool}/${gobraZ3Pin.version}/bin/z3`.text,
  'if [ -x "$Z3_BASE" ]; then GOBRA_Z3="$Z3_BASE"; elif [ -x "$Z3_BASE.exe" ]; then GOBRA_Z3="$Z3_BASE.exe"; else echo "No pinned gobra-z3 at $Z3_BASE: run the Gobra backend\'s install command first." >&2; exit 127; fi',
  "unset JAVA_TOOL_OPTIONS Z3_EXE",
];

const smokeGo = [
  "package smoke",
  "",
  "//@ requires 0 <= lo && lo <= hi",
  "//@ ensures lo <= res && res <= hi",
  "func SafeMidpoint(lo, hi int) (res int) {",
  "\treturn lo + (hi-lo)/2",
  "}",
  "",
].join("\n");

/** Ready check for Gobra: checks pinned JRE, `gobra.jar`, `gobra-z3`, and proves a small Go file with `--overflow`. */
export const gobraReady: Command = {
  argv: [
    posixSh,
    "-c",
    [
      "set -eu",
      ...absolutePathLines,
      ...pinnedGobraLines,
      '"$JAVA" -version',
      '"$GOBRA_Z3" --version',
      'w="$(mktemp -d)"',
      "trap 'rm -rf \"$w\"' EXIT",
      'mkdir -p "$w/smoke" "$w/stats"',
      sh`printf '%s' ${smokeGo} > "$w/smoke/smoke.go"`.text,
      '"$JAVA" -Xss128m -Dfile.encoding=UTF-8 -jar "$GOBRA_JAR" --backend SILICON --z3Exe "$GOBRA_Z3" --overflow --noassumeInjectivityOnInhale --checkConsistency --gobraDirectory "$w/stats" -i "$w/smoke/smoke.go"',
      '[ -f "$w/stats/stats.json" ] || { echo "Gobra wrote no stats.json during ready check" >&2; exit 1; }',
    ].join("\n"),
  ],
};

/**
 * Builds the `check` or `prove` shell command for a unit's Go files. Neither carries a wall-clock timeout.
 * When `files` is empty (as in repository-wide CI), verifies every tracked non-refute `.go` file (excluding plain `*_test.go`).
 */
export function gobraCommand(files: readonly string[], strict: boolean, project?: string): Command {
  const targetWords = files.length ? files.map(file => sh.path(file)) : [sh.raw('"$@"')];
  const moduleSetup = files.length
    ? [
        sh`first=${sh.path(files[0]!)}`.text,
        'top="$(pwd)"',
        'mod_root="$(cd "$(dirname "$first")" && pwd)"',
        'while [ ! -f "$mod_root/go.mod" ] && [ "$mod_root" != "$top" ] && [ "$mod_root" != / ]; do mod_root="$(dirname "$mod_root")"; done',
        '[ -f "$mod_root/go.mod" ] || mod_root="$top"',
        'mod_name="$(sed -n \'s/^[[:space:]]*module[[:space:]]*"\\{0,1\\}\\([^[:space:]"]*\\).*/\\1/p\' "$mod_root/go.mod" 2>/dev/null | head -n 1 || true)"',
      ]
    : [
        'mod_root="$(pwd)"',
        'mod_name="$(sed -n \'s/^[[:space:]]*module[[:space:]]*"\\{0,1\\}\\([^[:space:]"]*\\).*/\\1/p\' "$mod_root/go.mod" 2>/dev/null | head -n 1 || true)"',
      ];

  const statsSetup = strict
    ? [
        'stats_dir="$(mktemp -d)"',
        "trap 'rm -rf \"$stats_dir\"' EXIT",
      ]
    : [];

  const flags = strict
    ? sh.raw('--backend SILICON --z3Exe "$GOBRA_Z3" --overflow --noassumeInjectivityOnInhale --include "$mod_root" --checkConsistency --gobraDirectory "$stats_dir"')
    : sh.raw('--backend SILICON --z3Exe "$GOBRA_Z3" --overflow --noassumeInjectivityOnInhale --include "$mod_root"');

  const invoke = [
    'if [ -n "$mod_name" ]; then',
    sh`  "$JAVA" -Xss128m -Dfile.encoding=UTF-8 -jar "$GOBRA_JAR" ${flags} --module "$mod_name" -i ${targetWords}`.text,
    "else",
    sh`  "$JAVA" -Xss128m -Dfile.encoding=UTF-8 -jar "$GOBRA_JAR" ${flags} -i ${targetWords}`.text,
    "fi",
  ];

  const discover = files.length
    ? []
    : [
        'set -- $(git ls-files "*.go" | grep -Ev "(^|/)[^/]*_test\\.go$" | grep -v "_refute_" || true)',
        '[ "$#" -gt 0 ] || { echo "no Go source files found to verify" >&2; exit 1; }',
      ];

  return {
    argv: [
      posixSh,
      "-c",
      [
        "set -eu",
        ...absolutePathLines,
        ...pinnedGobraLines,
        ...discover,
        ...moduleSetup,
        ...statsSetup,
        ...invoke,
      ].join("\n"),
    ],
    ...(project ? { cwd: project } : {}),
  };
}
