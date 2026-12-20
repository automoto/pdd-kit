/**
 * Gobra's trust gate, which `pdd-kit tool gobra trust` and the committed `.github/pdd-kit/trust-gate.mjs` run so local
 * proofs and CI decide alike. It checks:
 *
 * - Soundness hazards in every input file (`##(...)` in-file CLI directives, `outline(...)`, `backend[...]`,
 *   `float32`/`float64`, `import "C"`, `import "unsafe"`, `assume`, and `inhale`), refusing them regardless of any
 *   `// TRUSTED:` comment.
 * - Every `//@ trusted` / `/*@ ... trusted ... @*\/` annotation, bodyless top-level `func` declaration, and domain
 *   `axiom` carries its own `// TRUSTED: <why>` comment directly above it, and no `// TRUSTED:` comment sits on
 *   nothing (`matchTrusted`).
 * - Gobra's own `stats.json` (run with `--overflow --noassumeInjectivityOnInhale --checkConsistency`) exits 0 with no
 *   errors, accounts for every declared function and method, and reports `verified: true` and `success: true` on every
 *   non-trusted, non-abstract member with a body.
 * - Stock Go package parity (`go list -json` and `go build`) confirms every verified `.go` file is compiled by the host
 *   build, `*_spots_test.go` files are part of `TestGoFiles`, `CgoFiles` is empty, and the package builds cleanly.
 * - Positive SPOTs (`// pdd_spot`) are verified cleanly without being `trusted`, and sibling refuted SPOTs
 *   (`*_refute_*.go` with `//go:build pdd_refute_<name>`) fail Gobra verification.
 *
 * Imports only Node built-ins and trust-kit-safe modules so the committed `trust-gate.mjs` can bundle it.
 */
import { existsSync } from "node:fs";
import { mkdtemp, readdir, readFile, rm } from "node:fs/promises";
import { homedir, tmpdir } from "node:os";
import { basename, dirname, join, resolve } from "node:path";

import { commandProgram, notOnPath, resolveProgram, spawnProgram } from "../../program-launch.ts";
import { TrustLedger } from "../../trust/ledger.ts";
import { shownPath } from "../../workflows/lib/repository-paths.ts";
import { gobraJavaPin, gobraPin, gobraZ3Pin } from "../gobra-kit/pin-data.ts";
import { matchTrusted, readSourceText, type Site, type SourceText } from "../trust-kit/sites.ts";
import { scanGoSource } from "./annotations.ts";
import { gobraSoundnessProblems } from "./soundness.ts";
import { gobraErrorLines, parseGobraStats, type GobraMemberStat } from "./stats.ts";
import { goModuleName, goModuleRoot, isGoRefuteFile, isGoSpotFile } from "./unit.ts";

export type GobraGateRunResult = { code: number | null; stdout: string; stderr: string };
export type GobraGateRun = (argv: readonly string[], cwd: string, env?: NodeJS.ProcessEnv) => Promise<GobraGateRunResult>;

/** Node's own process runner, as the committed trust gate runs external tools. */
const spawnRun: GobraGateRun = (argv, cwd, env) => new Promise(done => {
  const file = commandProgram(argv[0]!, cwd, env ?? process.env);
  if (file === undefined) return done({ code: null, stdout: "", stderr: notOnPath(argv[0]!) });
  const child = spawnProgram(file, argv.slice(1), { cwd, env: env ?? process.env, stdio: ["ignore", "pipe", "pipe"] });
  let stdout = "";
  let stderr = "";
  child.stdout.on("data", chunk => { stdout += String(chunk); });
  child.stderr.on("data", chunk => { stderr += String(chunk); });
  child.on("error", error => done({ code: null, stdout, stderr: `${stderr}${error.message}` }));
  child.on("close", code => done({ code, stdout, stderr }));
});

export interface GobraToolPaths {
  java: string;
  jar: string;
  z3: string;
}

export interface GobraTrustOptions {
  files: readonly string[];
  root: string;
  /** Optional pre-generated `stats.json` path (skips invoking Gobra for the main verification pass). */
  statsPath?: string;
  /** Optional log file from the Gobra run that produced `statsPath`. */
  logPath?: string;
  /** Skip `go list -json` and `go build` checks (for unit tests without Go or partial-file checks). */
  noBuild?: boolean;
  /** Skip checking sibling `*_refute_*.go` files. */
  noRefute?: boolean;
  /** Optional process runner override for tests. */
  run?: GobraGateRun;
  /** Optional pinned tool paths override for tests. */
  tools?: GobraToolPaths;
  /** Which files own stray `// TRUSTED:` comments; defaults to all input files. */
  owned?: (path: string) => boolean;
}

export interface DeclaredGoFunc {
  name: string;
  line: number;
  bodyless: boolean;
}

/** Resolves the pinned Temurin JRE, `gobra.jar`, and `gobra-z3` inside `PDD_KIT_TOOLS_HOME`. */
export function resolvePinnedGobraTools(env: NodeJS.ProcessEnv = process.env): GobraToolPaths | string {
  const toolsHome = env.PDD_KIT_TOOLS_HOME || join(homedir(), ".pdd-kit", "tools");
  const jreDir = join(toolsHome, gobraJavaPin.tool, gobraJavaPin.version);
  const java = existsSync(join(jreDir, "bin", "java"))
    ? join(jreDir, "bin", "java")
    : existsSync(join(jreDir, "bin", "java.exe"))
      ? join(jreDir, "bin", "java.exe")
      : undefined;
  if (!java) return `pinned Temurin JRE ${gobraJavaPin.version} is missing in ${jreDir}: run the Gobra backend's install command first`;

  const jar = join(toolsHome, gobraPin.tool, gobraPin.version, "gobra.jar");
  if (!existsSync(jar)) return `pinned gobra.jar (${gobraPin.version}) is missing at ${jar}: run the Gobra backend's install command first`;

  const z3Dir = join(toolsHome, gobraZ3Pin.tool, gobraZ3Pin.version, "bin");
  const z3 = existsSync(join(z3Dir, "z3"))
    ? join(z3Dir, "z3")
    : existsSync(join(z3Dir, "z3.exe"))
      ? join(z3Dir, "z3.exe")
      : undefined;
  if (!z3) return `pinned gobra-z3 ${gobraZ3Pin.version} is missing in ${z3Dir}: run the Gobra backend's install command first`;

  return { java, jar, z3 };
}

/** First non-comment, non-blank code line at or after `fromLine` (1-based), stopping at a blank line. */
function nextCodeLine(source: SourceText, fromLine: number): number | undefined {
  for (let line = fromLine; line <= source.code.length; line++) {
    const code = source.code[line - 1] ?? "";
    if (code.trim().length > 0) return line;
    if (!source.inBlock[line - 1]) return undefined;
  }
  return undefined;
}

/**
 * Finds top-level `func` declarations in Go `code` (comments and string/rune contents already blanked to spaces)
 * along with their 1-based line number and whether they lack a `{ ... }` body.
 */
export function scanGoTopLevelFuncs(codeLines: readonly string[]): DeclaredGoFunc[] {
  const joined = codeLines.join("\n");
  const funcs: DeclaredGoFunc[] = [];
  let braceDepth = 0;
  let line = 1;
  let i = 0;

  while (i < joined.length) {
    const ch = joined[i]!;
    if (ch === "\n") {
      line++;
      i++;
      continue;
    }
    if (ch === "{") {
      braceDepth++;
      i++;
      continue;
    }
    if (ch === "}") {
      if (braceDepth > 0) braceDepth--;
      i++;
      continue;
    }

    if (braceDepth === 0 && ch === "f" && joined.slice(i, i + 4) === "func") {
      const prev = i > 0 ? joined[i - 1]! : "\n";
      const next = joined[i + 4] ?? "";
      if (!/[A-Za-z0-9_]/.test(prev) && (next === " " || next === "\t" || next === "(")) {
        const declLine = line;
        let k = i + 4;
        const skipWs = () => {
          while (k < joined.length && (joined[k] === " " || joined[k] === "\t")) k++;
        };
        const skipBalanced = (open: string, close: string) => {
          let depth = 0;
          while (k < joined.length) {
            if (joined[k] === "\n") line++;
            if (joined[k] === open) depth++;
            else if (joined[k] === close) {
              depth--;
              if (depth === 0) {
                k++;
                return;
              }
            }
            k++;
          }
        };
        skipWs();
        // Optional receiver: `func (r *T) Name(...)`
        if (joined[k] === "(") {
          skipBalanced("(", ")");
          skipWs();
        }
        const nameMatch = /^[A-Za-z_][A-Za-z0-9_]*/.exec(joined.slice(k));
        if (nameMatch) {
          const name = nameMatch[0]!;
          k += name.length;
          // Scan signature until `{` (body) or newline/semicolon at paren/bracket depth 0 (bodyless).
          let parenDepth = 0;
          let bracketDepth = 0;
          let bodyless = true;
          while (k < joined.length) {
            const c = joined[k]!;
            if (c === "(") parenDepth++;
            else if (c === ")" && parenDepth > 0) parenDepth--;
            else if (c === "[") bracketDepth++;
            else if (c === "]" && bracketDepth > 0) bracketDepth--;
            else if (parenDepth === 0 && bracketDepth === 0) {
              if (c === "{") {
                bodyless = false;
                braceDepth++;
                k++;
                break;
              }
              if (c === "\n") {
                line++;
                k++;
                break;
              }
              if (c === ";") {
                k++;
                break;
              }
            }
            if (c === "\n") line++;
            k++;
          }
          funcs.push({ name, line: declLine, bodyless });
          i = k;
          continue;
        }
      }
    }
    i++;
  }
  return funcs;
}

/** Finds functions directly marked with a `// pdd_spot` line comment in `source`. */
function scanPositiveSpots(source: SourceText, funcs: readonly DeclaredGoFunc[]): { name: string; line: number }[] {
  const byLine = new Map<number, DeclaredGoFunc>();
  for (const fn of funcs) byLine.set(fn.line, fn);
  const spots: { name: string; line: number }[] = [];
  for (const comment of source.comments) {
    if (!/^\/\/\s*pdd_spot\b/.test(comment.text.trim())) continue;
    const targetLine = nextCodeLine(source, comment.line + 1);
    const fn = targetLine !== undefined ? byLine.get(targetLine) : undefined;
    if (fn) spots.push({ name: fn.name, line: fn.line });
  }
  return spots;
}

/** Builds Gobra CLI arguments for verifying `files` with `--overflow`, `--noassumeInjectivityOnInhale`, and `--checkConsistency`. */
function gobraArgv(tools: GobraToolPaths, files: readonly string[], moduleRoot: string, moduleName: string | undefined, statsDir: string | undefined): string[] {
  const argv = [
    tools.java,
    "-Xss128m",
    "-Dfile.encoding=UTF-8",
    "-jar",
    tools.jar,
    "--backend",
    "SILICON",
    "--z3Exe",
    tools.z3,
    "--overflow",
    "--noassumeInjectivityOnInhale",
    "--checkConsistency",
    "--include",
    moduleRoot,
  ];
  if (moduleName) argv.push("--module", moduleName);
  if (statsDir) argv.push("--gobraDirectory", statsDir);
  argv.push("-i", ...files);
  return argv;
}

/** Returns a clean child environment without `JAVA_TOOL_OPTIONS` or `Z3_EXE`. */
function cleanGobraEnv(): NodeJS.ProcessEnv {
  const env: NodeJS.ProcessEnv = { ...process.env };
  delete env.JAVA_TOOL_OPTIONS;
  delete env.Z3_EXE;
  return env;
}

interface GoListPackage {
  Dir?: string;
  Name?: string;
  GoFiles?: string[];
  TestGoFiles?: string[];
  CgoFiles?: string[];
  Error?: { Err?: string };
}

/** Extracts the unqualified Go function or method name from Gobra's package/receiver-qualified `stats.json` `name`. */
function memberShortName(member: GobraMemberStat): string {
  const withoutPkg = member.pkg && member.name.startsWith(`${member.pkg}.`)
    ? member.name.slice(member.pkg.length + 1)
    : member.name;
  const dot = withoutPkg.lastIndexOf(".");
  return dot >= 0 ? withoutPkg.slice(dot + 1) : withoutPkg;
}

/** Runs `gobra`'s full trust gate over `options.files` and returns the formatted ledger account and verdict. */
export async function gobraTrust(options: GobraTrustOptions): Promise<{ text: string; ok: boolean }> {
  const root = resolve(options.root);
  const files = options.files.map(file => resolve(file));
  const show = (path: string) => shownPath(root, path);
  const run = options.run ?? spawnRun;

  const ledger = new TrustLedger();
  const lines: string[] = [];
  const fail = (line: string) => { lines.push(ledger.refusal(line)); };

  const sources = new Map<string, SourceText>();
  const funcsByFile = new Map<string, DeclaredGoFunc[]>();
  const spotsByFile = new Map<string, { name: string; line: number }[]>();
  const sites: Site[] = [];
  let trustedAnnotationCount = 0;
  let bodylessDeclCount = 0;

  for (const file of files) {
    const shown = show(file);
    ledger.source(shown);
    const text = await readFile(file, "utf8").catch(() => undefined);
    if (text === undefined) {
      lines.push(ledger.incomplete(`PROBLEM    ${shown} can't be read`));
      continue;
    }
    const source = readSourceText(file, text, "go");
    sources.set(file, source);

    // 1. Unconditional soundness refusals (no // TRUSTED: can excuse these).
    for (const problem of gobraSoundnessProblems(shown, text)) {
      fail(`UNSOUND    ${problem.message}`);
    }

    // 2. Scan top-level functions and positive SPOTs.
    const funcs = scanGoTopLevelFuncs(source.code);
    funcsByFile.set(file, funcs);
    spotsByFile.set(file, scanPositiveSpots(source, funcs));

    // 3. Scan Gobra annotations for `trusted` and domain `axiom` sites.
    const trustedDeclLines = new Set<number>();
    const scanned = scanGoSource(text);
    for (const comment of scanned.comments) {
      if (!comment.annotation) continue;
      const bodyLines = comment.body.split("\n");
      for (let offset = 0; offset < bodyLines.length; offset++) {
        const part = bodyLines[offset]!;
        const lineNo = comment.line + offset;
        if (/\btrusted\b/.test(part)) {
          trustedAnnotationCount++;
          const declLine = nextCodeLine(source, lineNo);
          if (declLine !== undefined) trustedDeclLines.add(declLine);
          sites.push({
            label: "//@ trusted, which Gobra skips verifying",
            source,
            anchors: declLine !== undefined ? [declLine, lineNo] : [lineNo],
          });
        }
        if (/^\s*axiom\b/.test(part)) {
          sites.push({
            label: "Gobra domain axiom, which Gobra assumes without proof",
            source,
            anchors: comment.kind === "block" ? [comment.line, lineNo] : [lineNo],
          });
        }
      }
    }

    // 4. Bodyless top-level Go declarations (e.g. external stubs without `//@ trusted`).
    for (const fn of funcs) {
      if (!fn.bodyless || trustedDeclLines.has(fn.line)) continue;
      bodylessDeclCount++;
      sites.push({
        label: `bodyless Go declaration ${fn.name}, which Gobra takes on trust`,
        source,
        anchors: [fn.line],
      });
    }
  }

  // 5. Obtain Gobra output + stats.json (from --stats or by running pinned Gobra).
  let stats: GobraMemberStat[] | undefined;
  let toolsForRefute: GobraToolPaths | undefined = options.tools;
  const moduleRoot = files.length ? goModuleRoot(files[0]!, root) : root;
  const moduleName = goModuleName(moduleRoot);

  if (options.statsPath !== undefined) {
    const rawStats = await readFile(resolve(options.statsPath), "utf8").catch(() => undefined);
    if (rawStats === undefined) {
      lines.push(ledger.incomplete(`GOBRA      ${show(resolve(options.statsPath))} can't be read`));
    } else {
      try {
        stats = parseGobraStats(rawStats);
      } catch (error) {
        lines.push(ledger.unread(`UNREAD     ${show(resolve(options.statsPath))}: ${error instanceof Error ? error.message : String(error)}`));
      }
    }
    if (options.logPath !== undefined) {
      const logText = await readFile(resolve(options.logPath), "utf8").catch(() => undefined);
      if (logText === undefined) {
        lines.push(ledger.incomplete(`GOBRA      ${show(resolve(options.logPath))} can't be read`));
      } else {
        for (const err of gobraErrorLines(logText)) fail(`GOBRA      ${err}`);
      }
    }
  } else if (files.length > 0) {
    const resolvedTools = options.tools ?? resolvePinnedGobraTools();
    if (typeof resolvedTools === "string") {
      lines.push(ledger.incomplete(`GOBRA      ${resolvedTools}`));
    } else {
      toolsForRefute = resolvedTools;
      const statsDir = await mkdtemp(join(tmpdir(), "pdd-kit-gobra-trust-"));
      try {
        const argv = gobraArgv(resolvedTools, files, moduleRoot, moduleName, statsDir);
        const result = await run(argv, moduleRoot, cleanGobraEnv());
        const output = `${result.stdout}${result.stderr}`;
        if (result.code !== 0) {
          const errs = gobraErrorLines(output);
          fail(`GOBRA      exited ${result.code ?? "null"}${errs.length ? `: ${errs[0]}` : ""}`);
        } else {
          for (const err of gobraErrorLines(output)) fail(`GOBRA      ${err}`);
        }
        const rawStats = await readFile(join(statsDir, "stats.json"), "utf8").catch(() => undefined);
        if (rawStats === undefined) {
          lines.push(ledger.incomplete("GOBRA      Gobra wrote no stats.json"));
        } else {
          try {
            stats = parseGobraStats(rawStats);
          } catch (error) {
            lines.push(ledger.unread(`UNREAD     stats.json: ${error instanceof Error ? error.message : String(error)}`));
          }
        }
      } finally {
        await rm(statsDir, { recursive: true, force: true });
      }
    }
  }

  // 6. Account for stats.json members, declared functions, and positive SPOTs.
  const filesWithObligations = new Set<string>();
  const statsByName = new Map<string, GobraMemberStat[]>();

  if (stats !== undefined) {
    const totalDeclared = [...funcsByFile.values()].reduce((acc, list) => acc + list.length, 0);
    if (stats.length === 0 && totalDeclared > 0) {
      fail("GOBRA      stats.json contains 0 members: Gobra verified nothing");
    }

    let statsTrustedCount = 0;
    let statsAbstractFuncCount = 0;

    for (const member of stats) {
      const shortName = memberShortName(member);
      const bucket = statsByName.get(shortName) ?? [];
      bucket.push(member);
      statsByName.set(shortName, bucket);

      // Map member to the input file declaring its name, or the first input file when Gobra reports a synthesized/package member.
      let ownerFile = files[0]!;
      for (const [file, funcs] of funcsByFile) {
        if (funcs.some(fn => fn.name === shortName)) {
          ownerFile = file;
          break;
        }
      }
      const ownerShown = show(ownerFile);
      filesWithObligations.add(ownerFile);
      const err = ledger.obligation(ownerShown, "gobra-member", member.id, `${ownerShown} (${member.name})`);
      if (err) lines.push(err);

      if (member.trusted) {
        statsTrustedCount++;
        lines.push(`trusted    ${member.id}  (${member.nodeType})`);
        ledger.evidence("gobra-member", member.id, `${ownerShown} (trusted)`);
        continue;
      }

      if (member.abstract) {
        if (member.nodeType === "FunctionDeclaration" || member.nodeType === "MethodDeclaration") {
          statsAbstractFuncCount++;
        }
        lines.push(`abstract   ${member.id}  (${member.nodeType})`);
        ledger.evidence("gobra-member", member.id, `${ownerShown} (abstract)`);
        continue;
      }

      const vms = member.viperMembers ?? [];
      const failed = vms.filter(vm => !vm.success);
      const skipped = vms.filter(vm => vm.hasBody && !vm.verified);
      const isCallable = member.nodeType === "FunctionDeclaration" || member.nodeType === "MethodDeclaration";
      if (failed.length > 0) {
        fail(`FAILED     ${member.id}  ${failed.map(vm => vm.name).join(", ")} did not verify cleanly`);
      } else if (skipped.length > 0) {
        fail(`UNVERIFIED ${member.id}  ${skipped.map(vm => vm.name).join(", ")} had hasBody=true with verified=false (verification was skipped)`);
      } else if (vms.length === 0 || (isCallable && !vms.some(vm => vm.verified))) {
        fail(`UNVERIFIED ${member.id}  stats.json holds no verified Viper member for it`);
      } else {
        lines.push(`verified   ${member.id}  (${member.nodeType})`);
        ledger.evidence("gobra-member", member.id, `${ownerShown} (verified)`);
      }
    }

    // Ensure stats.json never reports more trusted/abstract declarations than our source scan anchored for // TRUSTED:.
    if (statsTrustedCount > trustedAnnotationCount) {
      sites.push({
        label: `Gobra stats.json reports ${statsTrustedCount} trusted member(s), but source scan found only ${trustedAnnotationCount} //@ trusted marker(s)`,
        anchors: [],
      });
    }
    if (statsAbstractFuncCount > bodylessDeclCount + trustedAnnotationCount) {
      sites.push({
        label: `Gobra stats.json reports ${statsAbstractFuncCount} abstract function/method(s) not matched to a bodyless declaration`,
        anchors: [],
      });
    }

    // Verify every declared top-level function in input files appeared in stats.json.
    for (const [file, funcs] of funcsByFile) {
      const shown = show(file);
      for (const fn of funcs) {
        if (statsByName.has(fn.name)) continue;
        filesWithObligations.add(file);
        const err = ledger.obligation(shown, "declared-func", `${shown}:${fn.name}`, `${shown}:${fn.line}`);
        if (err) lines.push(err);
      }
    }

    // Verify every positive // pdd_spot function was verified cleanly and is not trusted/abstract.
    for (const [file, spots] of spotsByFile) {
      const shown = show(file);
      for (const spot of spots) {
        const matches = statsByName.get(spot.name) ?? [];
        const verifiedClean = matches.some(m => !m.trusted && !m.abstract && m.viperMembers.length > 0 && m.viperMembers.every(vm => vm.success && (!vm.hasBody || vm.verified)));
        if (!verifiedClean) {
          fail(`SPOT       ${shown}:${spot.line}  pdd_spot ${spot.name} was not verified cleanly by Gobra`);
        } else {
          lines.push(`spot       ${shown}:${spot.line}  ${spot.name} verified`);
        }
      }
    }

    for (const file of files) {
      if (!sources.has(file) || filesWithObligations.has(file)) continue;
      const err = ledger.nothingToCheck(show(file));
      if (err) lines.push(err);
    }
  }

  // 7. Match // TRUSTED: comments against every trust site and reject strays.
  const trust = matchTrusted(sites, [...sources.values()], options.owned ?? (() => true), root);
  for (const line of trust.lines) {
    lines.push(/^(?:MISSING|STRAY) /.test(line) ? ledger.refusal(line) : line);
  }

  // 8. Check Go build parity (`go list -json` + `go build`) per package directory.
  const pkgFiles = new Map<string, string[]>();
  for (const file of files) {
    if (!file.endsWith(".go") || isGoRefuteFile(file)) continue;
    const dir = dirname(file);
    const list = pkgFiles.get(dir) ?? [];
    list.push(file);
    pkgFiles.set(dir, list);
  }

  if (!options.noBuild && pkgFiles.size > 0) {
    const goBin = options.run ? "go" : resolveProgram("go");
    if (goBin === undefined) {
      lines.push(ledger.incomplete("GO         go is not on PATH, so build parity with stock Go could not be checked"));
    } else {
      for (const [dir, dirFiles] of pkgFiles) {
        const listed = await run([goBin, "list", "-json", "."], dir, cleanGobraEnv());
        if (listed.code !== 0) {
          fail(`DRIFT      go list -json failed in ${show(dir)}: ${(listed.stderr || listed.stdout).trim().split("\n")[0] ?? `exit ${listed.code}`}`);
          continue;
        }
        let pkg: GoListPackage;
        try {
          pkg = JSON.parse(listed.stdout) as GoListPackage;
        } catch (error) {
          lines.push(ledger.unread(`UNREAD     go list -json in ${show(dir)}: ${error instanceof Error ? error.message : String(error)}`));
          continue;
        }
        if (pkg.Error?.Err) {
          fail(`DRIFT      go list reported an error in ${show(dir)}: ${pkg.Error.Err}`);
          continue;
        }
        if ((pkg.CgoFiles ?? []).length > 0) {
          fail(`UNSOUND    ${show(dir)} compiles CgoFiles (${pkg.CgoFiles!.join(", ")}), which Gobra does not verify`);
        }
        const goSet = new Set(pkg.GoFiles ?? []);
        const testSet = new Set(pkg.TestGoFiles ?? []);
        for (const file of dirFiles) {
          const base = basename(file);
          if (isGoSpotFile(file)) {
            if (!testSet.has(base)) fail(`DRIFT      ${show(file)} is not in go list TestGoFiles for ${show(dir)}`);
          } else if (!goSet.has(base)) {
            fail(`DRIFT      ${show(file)} is not in go list GoFiles for ${show(dir)}: stock go build does not compile it`);
          }
        }
        const built = await run([goBin, "build", "."], dir, cleanGobraEnv());
        if (built.code !== 0) {
          fail(`DRIFT      go build failed in ${show(dir)}: ${(built.stderr || built.stdout).trim().split("\n")[0] ?? `exit ${built.code}`}`);
        } else {
          lines.push(`built      ${show(dir)}  go list and go build match the verified Go files`);
        }
      }
    }
  }

  // 9. Check sibling refuted SPOT files (`*_refute_*.go` with `//go:build pdd_refute_<name>`).
  if (!options.noRefute && pkgFiles.size > 0 && (toolsForRefute !== undefined || options.run !== undefined)) {
    const tools = toolsForRefute ?? resolvePinnedGobraTools();
    for (const [dir, dirFiles] of pkgFiles) {
      const entries = await readdir(dir).catch(() => [] as string[]);
      const refutes = entries.filter(name => isGoRefuteFile(name)).sort().map(name => join(dir, name));
      for (const refuteFile of refutes) {
        const refuteShown = show(refuteFile);
        ledger.source(refuteShown);
        const refuteText = await readFile(refuteFile, "utf8").catch(() => undefined);
        if (refuteText === undefined) {
          lines.push(ledger.incomplete(`REFUTE     ${refuteShown} can't be read`));
          continue;
        }
        if (!/^\/\/go:build\s+pdd_refute_[A-Za-z0-9_]+\b/m.test(refuteText)) {
          fail(`REFUTE     ${refuteShown} is missing a //go:build pdd_refute_<name> build tag`);
        }
        for (const problem of gobraSoundnessProblems(refuteShown, refuteText)) {
          fail(`REFUTE     ${problem.message}`);
        }
        const obErr = ledger.obligation(refuteShown, "refuted-spot", refuteShown, refuteShown);
        if (obErr) lines.push(obErr);

        if (typeof tools === "string") {
          lines.push(ledger.incomplete(`REFUTE     ${tools}`));
          continue;
        }
        const argv = gobraArgv(tools, [...dirFiles, refuteFile], moduleRoot, moduleName, undefined);
        const result = await run(argv, moduleRoot, cleanGobraEnv());
        if (result.code === 0) {
          fail(`REFUTE     ${refuteShown} verified cleanly, but a refuted SPOT must fail verification`);
        } else if (result.code === null) {
          lines.push(ledger.incomplete(`REFUTE     could not start Gobra on ${refuteShown}: ${result.stderr.trim()}`));
        } else {
          lines.push(`refuted    ${refuteShown}  Gobra rejected it as required`);
          ledger.evidence("refuted-spot", refuteShown, "rejected by Gobra");
        }
      }
    }
  }

  const verdict = ledger.verdict();
  lines.push(...verdict.lines);
  return { text: lines.join("\n"), ok: verdict.justified };
}
