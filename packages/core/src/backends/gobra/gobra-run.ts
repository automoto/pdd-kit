import { existsSync } from "node:fs";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

import { sh } from "../../shell-lines.ts";
import { runProcess, shellQuote } from "../../workflows/lib/processes.ts";
import { ensureGobra, gobraPin, gobraZ3Pin, javaRuntimePin } from "../gobra-kit/pins.ts";
import { javaBinary } from "../java-kit/pins.ts";
import { absolutePathLines } from "../path-program.ts";
import { posixSh } from "../sh.ts";
import { trustGateFile, trustGateFolder } from "../trust-kit/file.ts";
import type { Command } from "../types.ts";
import { gobraErrorLines, parseGobraStats, type GobraMemberStat, type GobraViperMemberStat } from "./stats.ts";
import { goModuleName, goModuleRoot } from "./unit.ts";

export { gobraErrorLines, parseGobraStats, type GobraMemberStat, type GobraViperMemberStat };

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
  error?: string;
  stats?: GobraMemberStat[];
  statsError?: string;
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
  const baseArgv: string[] = [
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
  if (moduleName) baseArgv.push("--module", moduleName);
  const includes = new Set<string>([moduleRoot, ...(options.includeDirs ?? []).map(dir => resolve(options.cwd, dir))]);
  for (const dir of includes) baseArgv.push("--include", dir);
  if (options.noVerify) baseArgv.push("--noVerify");
  if (options.checkConsistency) baseArgv.push("--checkConsistency");

  const cleanEnv: NodeJS.ProcessEnv = { ...env };
  delete cleanEnv.JAVA_TOOL_OPTIONS;
  delete cleanEnv._JAVA_OPTIONS;
  delete cleanEnv.JDK_JAVA_OPTIONS;
  delete cleanEnv.Z3_EXE;
  delete cleanEnv.BOOGIE_EXE;

  if (!options.collectStats) {
    const argv = [...baseArgv, "-i", ...resolved];
    const run = await runProcess(argv, { cwd: moduleRoot, env: cleanEnv, signal });
    return {
      command: argv.map(shellQuote).join(" "),
      exitCode: run.exit_code,
      stdout: run.stdout,
      stderr: run.stderr,
      output: `${run.stdout}${run.stderr}`,
      ...(run.error !== undefined ? { error: run.error } : {}),
    };
  }

  const statsDir = await mkdtemp(join(tmpdir(), "pdd-kit-gobra-stats-"));
  const argv = [...baseArgv, "--gobraDirectory", statsDir, "-i", ...resolved];
  try {
    const run = await runProcess(argv, { cwd: moduleRoot, env: cleanEnv, signal });
    const output = `${run.stdout}${run.stderr}`;
    let stats: GobraMemberStat[] | undefined;
    let statsError: string | undefined;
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
    return {
      command: argv.map(shellQuote).join(" "),
      exitCode: run.exit_code,
      stdout: run.stdout,
      stderr: run.stderr,
      output,
      ...(run.error !== undefined ? { error: run.error } : {}),
      stats,
      statsError,
    };
  } finally {
    await rm(statsDir, { recursive: true, force: true });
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
  "unset JAVA_TOOL_OPTIONS _JAVA_OPTIONS JDK_JAVA_OPTIONS Z3_EXE BOOGIE_EXE",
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
 * Builds the `check`, `prove`, or CI shell command for a unit's Go files. Neither carries a wall-clock timeout or a
 * pinned `cwd` (so `mutate` runs cleanly in temporary mutant copies).
 * When `files` is empty (repository-wide CI), discovers tracked `.gobra` files and annotated `.go` files (carrying
 * `//@`, `/*@`, or `// pdd_spot`, excluding plain `*_test.go` and `*_refute_*.go`) via NUL-delimited `git ls-files -z`,
 * groups them by package directory (Bash 3.2+ portable), and runs Gobra + the trust gate per package.
 */
export function gobraCommand(files: readonly string[], strict: boolean, forCi = false): Command {
  if (files.length === 0) {
    const ciGateLines = forCi
      ? [sh`  node ${`${trustGateFolder}/${trustGateFile}`} gobra --stats ${sh.raw('"$stats_dir/stats.json"')} ${sh.raw('"${pkg_files[@]}"')}`.text]
      : [
          '  pdd-kit tool gobra trust --stats "$stats_dir/stats.json" "${pkg_files[@]}"',
          sh`  case "\${CI:-}" in "" | 0 | false) ;; *) pdd-kit tool gobra trust-gate --check --dir "$(git rev-parse --show-toplevel 2>/dev/null || pwd)/"${trustGateFolder} ;; esac`.text,
        ];

    const script = [
      "set -eu",
      ...absolutePathLines,
      ...pinnedGobraLines,
      "all_files=()",
      "pkg_dirs=()",
      'while IFS= read -r -d "" f; do',
      '  base="${f##*/}"',
      '  case "$base" in *_refute_*.go) continue ;; *_spots_test.go) ;; *_test.go) continue ;; esac',
      '  case "$base" in',
      '    *.gobra) ;;',
      '    *) grep -Eq \'(//@|/\\*@|//[[:space:]]*pdd_spot([[:space:]]|$))\' "$f" || continue ;;',
      "  esac",
      '  case "$f" in -*) f="./$f" ;; esac',
      '  all_files+=("$f")',
      '  dir="$(dirname "$f")"',
      "  seen=0",
      '  for existing in "${pkg_dirs[@]+"${pkg_dirs[@]}"}"; do',
      '    if [ "$existing" = "$dir" ]; then seen=1; break; fi',
      "  done",
      '  [ "$seen" -eq 1 ] || pkg_dirs+=("$dir")',
      'done < <(git ls-files -z -- "*.go" "*.gobra")',
      '[ "${#all_files[@]}" -gt 0 ] || { echo "no annotated Go or Gobra source files found to verify" >&2; exit 1; }',
      'top="$(pwd)"',
      'work_root="$(mktemp -d)"',
      "trap 'rm -rf \"$work_root\"' EXIT",
      "pkg_idx=0",
      'for pkg_dir in "${pkg_dirs[@]}"; do',
      "  pkg_files=()",
      '  for f in "${all_files[@]}"; do',
      '    [ "$(dirname "$f")" = "$pkg_dir" ] && pkg_files+=("$f")',
      "  done",
      '  mod_root="$(cd "$pkg_dir" && pwd)"',
      '  while [ ! -f "$mod_root/go.mod" ] && [ "$mod_root" != "$top" ] && [ "$mod_root" != / ]; do mod_root="$(dirname "$mod_root")"; done',
      '  [ -f "$mod_root/go.mod" ] || mod_root="$top"',
      '  mod_name="$(sed -n \'s/^[[:space:]]*module[[:space:]]*"\\{0,1\\}\\([^[:space:]"]*\\).*/\\1/p\' "$mod_root/go.mod" 2>/dev/null | head -n 1 || true)"',
      '  pkg_idx=$((pkg_idx + 1))',
      '  stats_dir="$work_root/pkg-$pkg_idx"',
      '  mkdir -p "$stats_dir"',
      '  if [ -n "$mod_name" ]; then',
      '    "$JAVA" -Xss128m -Dfile.encoding=UTF-8 -jar "$GOBRA_JAR" --backend SILICON --z3Exe "$GOBRA_Z3" --overflow --noassumeInjectivityOnInhale --include "$mod_root" --checkConsistency --gobraDirectory "$stats_dir" --module "$mod_name" -i "${pkg_files[@]}"',
      "  else",
      '    "$JAVA" -Xss128m -Dfile.encoding=UTF-8 -jar "$GOBRA_JAR" --backend SILICON --z3Exe "$GOBRA_Z3" --overflow --noassumeInjectivityOnInhale --include "$mod_root" --checkConsistency --gobraDirectory "$stats_dir" -i "${pkg_files[@]}"',
      "  fi",
      ...(strict ? ciGateLines : []),
      "done",
    ].join("\n");

    return { argv: ["bash", "--norc", "--noprofile", "-c", script] };
  }

  const targetWords = files.map(file => sh.path(file));

  const moduleSetup = [
    sh`first=${sh.path(files[0]!)}`.text,
    'top="$(pwd)"',
    'mod_root="$(cd "$(dirname "$first")" && pwd)"',
    'while [ ! -f "$mod_root/go.mod" ] && [ "$mod_root" != "$top" ] && [ "$mod_root" != / ]; do mod_root="$(dirname "$mod_root")"; done',
    '[ -f "$mod_root/go.mod" ] || mod_root="$top"',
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

  const gateLines = !strict
    ? []
    : forCi
      ? [
          sh`node ${`${trustGateFolder}/${trustGateFile}`} gobra --stats "$stats_dir/stats.json" ${targetWords}`.text,
        ]
      : [
          sh`pdd-kit tool gobra trust --stats "$stats_dir/stats.json" ${targetWords}`.text,
          sh`case "\${CI:-}" in "" | 0 | false) ;; *) pdd-kit tool gobra trust-gate --check --dir "$(git rev-parse --show-toplevel 2>/dev/null || pwd)/"${trustGateFolder} ;; esac`.text,
        ];

  return {
    argv: [
      posixSh,
      "-c",
      [
        "set -eu",
        ...absolutePathLines,
        ...pinnedGobraLines,
        ...moduleSetup,
        ...statsSetup,
        ...invoke,
        ...gateLines,
      ].join("\n"),
    ],
  };
}
