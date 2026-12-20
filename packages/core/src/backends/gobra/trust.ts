/**
 * Gobra's trust gate, which `pdd-kit tool gobra trust` and the committed `.github/pdd-kit/trust-gate.mjs` run so local
 * proofs and CI decide alike. It checks:
 *
 * - Soundness hazards in every `.go` and `.gobra` file (`##(...)` in-file CLI directives, `outline(...)`, `backend[...]`,
 *   `float32`/`float64`, `import "C"`, `import "unsafe"`, `assume`, and `inhale`), refusing them regardless of any
 *   `// TRUSTED:` comment.
 * - Every `//@ trusted` modifier, bodyless top-level `func` declaration, and domain `axiom` (including inline axioms
 *   and `.gobra` files) carries its own `// TRUSTED: <why>` comment directly above it, and no `// TRUSTED:` comment
 *   sits on nothing (`matchTrusted`).
 * - Gobra's `stats.json` (run with `--overflow --noassumeInjectivityOnInhale --checkConsistency`) exits 0 with no
 *   errors, accounts for every declared function and method by `(package, receiver, name)`, and reports
 *   `verified: true` and `success: true` on every non-trusted, non-abstract member with a body.
 * - Stock Go package parity (`go list -json`, `go build`, and `go test -c` when `*_spots_test.go` files are present)
 *   confirms every verified `.go` file compiles cleanly with no `CgoFiles` and no `"unsafe"` imports.
 * - Positive SPOTs (`// pdd_spot`) verify cleanly without being `trusted`, and sibling refuted SPOTs
 *   (`*_refute_*.go` with `//go:build pdd_refute_<name>`) fail Viper verification in `stats.json` (never passing on
 *   syntax errors or tool failures).
 *
 * Imports only Node built-ins and trust-kit-safe modules so the committed `trust-gate.mjs` can bundle it.
 */
import { existsSync } from "node:fs";
import { mkdtemp, readdir, readFile, rm } from "node:fs/promises";
import { homedir, tmpdir } from "node:os";
import { basename, dirname, join, resolve } from "node:path";

import { commandProgram, notOnPath, resolveProgram, spawnProgram } from "../../program-launch.ts";
import { readGoList } from "../../readers/go-list.ts";
import { TrustLedger } from "../../trust/ledger.ts";
import { printedTail } from "../../workflows/lib/printed-path.ts";
import { realPathAsStored, shownPath, type RealPath } from "../../workflows/lib/repository-paths.ts";
import { gobraJavaPin, gobraPin, gobraZ3Pin } from "../gobra-kit/pin-data.ts";
import { scanGoSource } from "../trust-kit/go-lex.ts";
import { matchTrusted, readSourceText, type Site, type SourceText } from "../trust-kit/sites.ts";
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
  /** Internal test-only flag to skip `go list -json` / `go build` checks (not exposed on CLI). */
  noBuild?: boolean;
  /** Internal test-only flag to skip checking sibling `*_refute_*.go` files (not exposed on CLI). */
  noRefute?: boolean;
  /** Optional process runner override for tests. */
  run?: GobraGateRun;
  /** Optional pinned tool paths override for tests. */
  tools?: GobraToolPaths;
  /** Which files own stray `// TRUSTED:` comments; defaults to all input files. */
  owned?: (path: string) => boolean;
}

export interface DeclaredGoFunc {
  pkg: string;
  receiver: string;
  name: string;
  line: number;
  bodyless: boolean;
}

/** Gobra `trusted` modifier at statement/declaration modifier position (not a variable name in an expression). */
const trustedModifierPattern = /^\s*(?:(?:ghost|pure|opaque)\s+)*trusted\b/;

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

/** Extracts the Go package name from masked `codeLines`, or `""` when absent. */
function goPackageName(codeLines: readonly string[]): string {
  for (const line of codeLines) {
    const match = /^\s*package\s+([A-Za-z_][A-Za-z0-9_]*)\b/.exec(line);
    if (match) return match[1]!;
  }
  return "";
}

/** Normalizes a Go receiver clause such as `(c *Counter)` or `(*Counter)` to `*Counter`. */
function normalizeReceiver(rawReceiver: string): string {
  const inner = rawReceiver.replace(/^\s*\(\s*|\s*\)\s*$/g, "").trim();
  if (!inner) return "";
  const parts = inner.split(/\s+/);
  const typeExpr = parts.length >= 2 ? parts.slice(1).join("") : parts[0]!;
  return typeExpr.replace(/\s+/g, "");
}

/**
 * Finds top-level `func` declarations in Go `code` (comments and string/rune contents already blanked to spaces)
 * along with their package, normalized receiver type, name, 1-based line number, and whether they lack a `{ ... }` body.
 * Only recognizes `func` at the start of a line (or right after `;`) at brace depth 0, so `type F func(...)` and
 * `var f = func(...)` are never misparsed as top-level function declarations.
 */
export function scanGoTopLevelFuncs(codeLines: readonly string[]): DeclaredGoFunc[] {
  const pkg = goPackageName(codeLines);
  const joined = codeLines.join("\n");
  const funcs: DeclaredGoFunc[] = [];
  let braceDepth = 0;
  let line = 1;
  let lineHasNonWs = false;
  let i = 0;

  while (i < joined.length) {
    const ch = joined[i]!;
    if (ch === "\n") {
      line++;
      lineHasNonWs = false;
      i++;
      continue;
    }
    if (ch === " " || ch === "\t" || ch === "\r") {
      i++;
      continue;
    }
    if (ch === "{") {
      braceDepth++;
      lineHasNonWs = true;
      i++;
      continue;
    }
    if (ch === "}") {
      if (braceDepth > 0) braceDepth--;
      lineHasNonWs = true;
      i++;
      continue;
    }
    if (ch === ";") {
      lineHasNonWs = false;
      i++;
      continue;
    }

    if (braceDepth === 0 && !lineHasNonWs && ch === "f" && joined.slice(i, i + 4) === "func") {
      const next = joined[i + 4] ?? "";
      if (next === " " || next === "\t" || next === "(") {
        const declLine = line;
        let k = i + 4;
        const skipWs = () => {
          while (k < joined.length && (joined[k] === " " || joined[k] === "\t")) k++;
        };
        const skipBalanced = (open: string, close: string): string => {
          const start = k;
          let depth = 0;
          while (k < joined.length) {
            if (joined[k] === "\n") line++;
            if (joined[k] === open) depth++;
            else if (joined[k] === close) {
              depth--;
              if (depth === 0) {
                k++;
                return joined.slice(start, k);
              }
            }
            k++;
          }
          return joined.slice(start, k);
        };

        skipWs();
        let receiver = "";
        if (joined[k] === "(") {
          receiver = normalizeReceiver(skipBalanced("(", ")"));
          skipWs();
        }
        const nameMatch = /^[A-Za-z_][A-Za-z0-9_]*/.exec(joined.slice(k));
        if (nameMatch) {
          const name = nameMatch[0]!;
          k += name.length;
          let parenDepth = 0;
          let bracketDepth = 0;
          let bodyless = true;
          let lastWord = "";
          while (k < joined.length) {
            const c = joined[k]!;
            if (/[A-Za-z_]/.test(c)) {
              const wStart = k;
              while (k < joined.length && /[A-Za-z0-9_]/.test(joined[k]!)) k++;
              lastWord = joined.slice(wStart, k);
              continue;
            }
            if (c === "(") {
              parenDepth++;
              lastWord = "";
            } else if (c === ")" && parenDepth > 0) {
              parenDepth--;
              lastWord = "";
            } else if (c === "[") {
              bracketDepth++;
              lastWord = "";
            } else if (c === "]" && bracketDepth > 0) {
              bracketDepth--;
              lastWord = "";
            } else if (parenDepth === 0 && bracketDepth === 0) {
              if (c === "{") {
                // `interface{}` or `struct{}` in a return type is part of the signature, not the function body.
                if (lastWord === "interface" || lastWord === "struct") {
                  skipBalanced("{", "}");
                  lastWord = "";
                  continue;
                }
                bodyless = false;
                braceDepth++;
                k++;
                break;
              }
              if (c === "\n") {
                line++;
                lineHasNonWs = false;
                k++;
                break;
              }
              if (c === ";") {
                lineHasNonWs = false;
                k++;
                break;
              }
            } else if (c !== " " && c !== "\t" && c !== "\r") {
              lastWord = "";
            }
            if (c === "\n") line++;
            k++;
          }
          funcs.push({ pkg, receiver, name, line: declLine, bodyless });
          i = k;
          continue;
        }
      }
    }
    lineHasNonWs = true;
    i++;
  }
  return funcs;
}

/** Finds functions directly marked with a `// pdd_spot` line comment in `source`. */
function scanPositiveSpots(source: SourceText, funcs: readonly DeclaredGoFunc[]): DeclaredGoFunc[] {
  const byLine = new Map<number, DeclaredGoFunc>();
  for (const fn of funcs) byLine.set(fn.line, fn);
  const spots: DeclaredGoFunc[] = [];
  for (const comment of source.comments) {
    if (!/^\/\/\s*pdd_spot\b/.test(comment.text.trim())) continue;
    const targetLine = nextCodeLine(source, comment.line + 1);
    const fn = targetLine !== undefined ? byLine.get(targetLine) : undefined;
    if (fn) spots.push(fn);
  }
  return spots;
}

/** Canonical `(pkg, receiver, name)` key for matching source declarations against Gobra's `stats.json`. */
function funcMatchKey(pkg: string, receiver: string, name: string): string {
  return `${pkg}::${receiver}::${name}`;
}

/** Parses a Gobra `stats.json` member's `(pkg, receiver, name)` match key. */
function statsMemberMatchKey(member: GobraMemberStat): string {
  const pkg = member.pkg ?? "";
  const withoutPkg = pkg && member.name.startsWith(`${pkg}.`)
    ? member.name.slice(pkg.length + 1)
    : member.name;
  const dot = withoutPkg.lastIndexOf(".");
  if (dot < 0) return funcMatchKey(pkg, "", withoutPkg);
  const rawRecv = withoutPkg.slice(0, dot).trim();
  const receiver = rawRecv.replace(/^\(|\)$/g, "").replace(/\s+/g, "");
  const name = withoutPkg.slice(dot + 1);
  return funcMatchKey(pkg, receiver, name);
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

/** Returns a clean child environment without JVM or solver override variables. */
function cleanGobraEnv(): NodeJS.ProcessEnv {
  const env: NodeJS.ProcessEnv = { ...process.env, LC_ALL: "C" };
  delete env.JAVA_TOOL_OPTIONS;
  delete env._JAVA_OPTIONS;
  delete env.JDK_JAVA_OPTIONS;
  delete env.Z3_EXE;
  delete env.BOOGIE_EXE;
  return env;
}

/**
 * Enumerates Gobra's verification obligations into `ledger` for `stats` members and any declared Go functions
 * missing from `stats`, marking readable files with no obligations via `nothingToCheck`.
 */
export function gobraObligations(
  ledger: TrustLedger,
  stats: readonly GobraMemberStat[],
  readableFiles: readonly RealPath[],
  funcsByFile: ReadonlyMap<RealPath, readonly DeclaredGoFunc[]>,
  show: (path: string) => string,
): {
  lines: string[];
  statsByKey: Map<string, GobraMemberStat[]>;
  memberOwners: Map<GobraMemberStat, string>;
} {
  const lines: string[] = [];
  const filesWithObligations = new Set<RealPath>();
  const statsByKey = new Map<string, GobraMemberStat[]>();
  const memberOwners = new Map<GobraMemberStat, string>();
  const ownerCursor = new Map<string, number>();

  for (const member of stats) {
    const key = statsMemberMatchKey(member);
    const bucket = statsByKey.get(key) ?? [];
    bucket.push(member);
    statsByKey.set(key, bucket);

    const matchingFiles: RealPath[] = [];
    for (const [file, funcs] of funcsByFile) {
      if (funcs.some(fn => funcMatchKey(fn.pkg, fn.receiver, fn.name) === key)) matchingFiles.push(file);
    }
    let ownerFile = readableFiles[0]!;
    if (matchingFiles.length > 0) {
      const idx = ownerCursor.get(key) ?? 0;
      ownerFile = matchingFiles[Math.min(idx, matchingFiles.length - 1)]!;
      ownerCursor.set(key, idx + 1);
    }
    const ownerShown = show(ownerFile);
    memberOwners.set(member, ownerShown);
    filesWithObligations.add(ownerFile);
    const err = ledger.obligation(ownerShown, "gobra-member", member.id, `${ownerShown} (${member.name})`);
    if (err) lines.push(err);
  }

  // Every declared top-level function/method in input files must be accounted for in stats.json with count parity.
  const declaredCounts = new Map<string, number>();
  for (const [file, funcs] of funcsByFile) {
    const shown = show(file);
    for (const fn of funcs) {
      const key = funcMatchKey(fn.pkg, fn.receiver, fn.name);
      const seenIndex = declaredCounts.get(key) ?? 0;
      declaredCounts.set(key, seenIndex + 1);
      const matches = statsByKey.get(key) ?? [];
      if (seenIndex < matches.length) continue;
      filesWithObligations.add(file);
      const err = ledger.obligation(shown, "declared-func", `${shown}:${fn.line}:${fn.name}`, `${shown}:${fn.line}`);
      if (err) lines.push(err);
    }
  }

  for (const file of readableFiles) {
    if (filesWithObligations.has(file)) continue;
    const err = ledger.nothingToCheck(show(file));
    if (err) lines.push(err);
  }

  return { lines, statsByKey, memberOwners };
}

/** Enumerates a refuted SPOT obligation into `ledger`. */
export function gobraRefuteObligations(ledger: TrustLedger, refuteShown: string): string | undefined {
  return ledger.obligation(refuteShown, "refuted-spot", refuteShown, refuteShown);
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

  const readableFiles: RealPath[] = [];
  const sources = new Map<RealPath, SourceText>();
  const funcsByFile = new Map<RealPath, DeclaredGoFunc[]>();
  const spotsByFile = new Map<RealPath, DeclaredGoFunc[]>();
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
    const real = realPathAsStored(file);
    if (!sources.has(real)) readableFiles.push(real);
    const source = readSourceText(real, text, "go");
    const scanned = scanGoSource(text);
    sources.set(real, source);

    // 1. Unconditional soundness refusals (no // TRUSTED: can excuse these).
    for (const problem of gobraSoundnessProblems(shown, text, scanned)) {
      fail(`UNSOUND    ${problem.message}`);
    }

    // 2. Scan top-level functions and positive SPOTs.
    const funcs = scanGoTopLevelFuncs(source.code);
    funcsByFile.set(real, funcs);
    spotsByFile.set(real, scanPositiveSpots(source, funcs));

    // 3. Scan Gobra annotations (and top-level code in `.gobra` files) for `trusted` modifiers and every `axiom`.
    const trustedDeclLines = new Set<number>();
    const scanTrustLine = (part: string, lineNo: number, blockStartLine?: number) => {
      if (trustedModifierPattern.test(part)) {
        trustedAnnotationCount++;
        const declLine = nextCodeLine(source, lineNo);
        if (declLine !== undefined) trustedDeclLines.add(declLine);
        sites.push({
          label: "//@ trusted, which Gobra skips verifying",
          source,
          anchors: declLine !== undefined ? [declLine, lineNo] : blockStartLine !== undefined ? [blockStartLine, lineNo] : [lineNo],
        });
      }
      const axiomMatches = part.match(/\baxiom\b/g);
      if (axiomMatches) {
        for (let count = 0; count < axiomMatches.length; count++) {
          sites.push({
            label: "Gobra domain axiom, which Gobra assumes without proof",
            source,
            anchors: blockStartLine !== undefined ? [blockStartLine, lineNo] : [lineNo],
          });
        }
      }
    };

    for (const comment of scanned.comments) {
      if (!comment.annotation) continue;
      const bodyLines = comment.body.split("\n");
      const blockAnchor = comment.kind === "block" ? comment.line : undefined;
      for (let offset = 0; offset < bodyLines.length; offset++) {
        scanTrustLine(bodyLines[offset]!, comment.line + offset, blockAnchor);
      }
    }

    if (/\.gobra$/i.test(real)) {
      for (let idx = 0; idx < source.code.length; idx++) {
        scanTrustLine(source.code[idx]!, idx + 1);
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

  // 6. Account for stats.json members, declared functions, and positive SPOTs by `(pkg, receiver, name)`.
  if (stats !== undefined && readableFiles.length > 0) {
    const totalDeclared = [...funcsByFile.values()].reduce((acc, list) => acc + list.length, 0);
    if (stats.length === 0 && totalDeclared > 0) {
      fail("GOBRA      stats.json contains 0 members: Gobra verified nothing");
    }

    const obligations = gobraObligations(ledger, stats, readableFiles, funcsByFile, show);
    lines.push(...obligations.lines);

    let statsTrustedCount = 0;
    let statsAbstractFuncCount = 0;

    for (const member of stats) {
      const ownerShown = obligations.memberOwners.get(member) ?? show(readableFiles[0]!);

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

    // Ensure stats.json never reports more trusted or abstract declarations than our source scan anchored for // TRUSTED:.
    if (statsTrustedCount > trustedAnnotationCount) {
      sites.push({
        label: `Gobra stats.json reports ${statsTrustedCount} trusted member(s), but source scan found only ${trustedAnnotationCount} //@ trusted marker(s)`,
        anchors: [],
      });
    }
    if (statsAbstractFuncCount > bodylessDeclCount) {
      sites.push({
        label: `Gobra stats.json reports ${statsAbstractFuncCount} abstract function/method(s), but source scan anchored only ${bodylessDeclCount} bodyless declaration(s)`,
        anchors: [],
      });
    }

    // Verify every positive // pdd_spot function was verified cleanly and is not trusted/abstract.
    for (const [file, spots] of spotsByFile) {
      const shown = show(file);
      for (const spot of spots) {
        const matches = obligations.statsByKey.get(funcMatchKey(spot.pkg, spot.receiver, spot.name)) ?? [];
        const verifiedClean = matches.length > 0 && matches.every(m => !m.trusted && !m.abstract && m.viperMembers.length > 0 && m.viperMembers.every(vm => vm.success && (!vm.hasBody || vm.verified)));
        if (!verifiedClean) {
          fail(`SPOT       ${shown}:${spot.line}  pdd_spot ${spot.name} was not verified cleanly by Gobra`);
        } else {
          lines.push(`spot       ${shown}:${spot.line}  ${spot.name} verified`);
        }
      }
    }
  }

  // 7. Match // TRUSTED: comments against every trust site and reject strays.
  const trust = matchTrusted(sites, [...sources.values()], options.owned ?? (() => true), root);
  for (const line of trust.lines) {
    lines.push(/^(?:MISSING|STRAY) /.test(line) ? ledger.refusal(line) : line);
  }

  // 8. Check Go build parity (`go list -json`, `go build`, and `go test -c` for SPOT files) per package directory.
  const pkgFiles = new Map<RealPath, RealPath[]>();
  const gobraSpecFiles = readableFiles.filter(file => /\.gobra$/i.test(file));
  for (const file of readableFiles) {
    if (!file.endsWith(".go") || isGoRefuteFile(file)) continue;
    const dir = realPathAsStored(dirname(file));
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
        const listed = await run([goBin, "list", "-json", "."], dir, { ...cleanGobraEnv(), LC_ALL: "C" });
        if (listed.code !== 0) {
          const detail = printedTail((listed.stderr || listed.stdout).trim().slice(0, 400));
          fail(`DRIFT      go list -json failed in ${show(dir)}: ${detail || `exit ${listed.code}`}`);
          continue;
        }
        const listedPackages = ledger.records(readGoList(listed.stdout), `go list -json in ${show(dir)}`, lines);
        const pkg = listedPackages[0];
        if (!pkg) continue;
        if (pkg.Error?.Err) {
          fail(`DRIFT      go list reported an error in ${show(dir)}: ${printedTail(pkg.Error.Err)}`);
          continue;
        }
        if ((pkg.CgoFiles ?? []).length > 0) {
          fail(`UNSOUND    ${show(dir)} compiles CgoFiles (${pkg.CgoFiles!.join(", ")}), which Gobra does not verify`);
        }
        const allImports = new Set([...(pkg.Imports ?? []), ...(pkg.TestImports ?? [])]);
        if (allImports.has("unsafe")) {
          fail(`UNSOUND    ${show(dir)} imports "unsafe" in go list, which breaks Gobra's memory model`);
        }
        const goSet = new Set(pkg.GoFiles ?? []);
        const testSet = new Set(pkg.TestGoFiles ?? []);
        let hasSpotFiles = false;
        for (const file of dirFiles) {
          const base = basename(file);
          if (isGoSpotFile(file)) {
            hasSpotFiles = true;
            if (!testSet.has(base)) fail(`DRIFT      ${show(file)} is not in go list TestGoFiles for ${show(dir)}`);
          } else if (!goSet.has(base)) {
            fail(`DRIFT      ${show(file)} is not in go list GoFiles for ${show(dir)}: stock go build does not compile it`);
          }
        }
        const built = await run([goBin, "build", "."], dir, cleanGobraEnv());
        if (built.code !== 0) {
          const detail = printedTail((built.stderr || built.stdout).trim().slice(0, 400));
          fail(`DRIFT      go build failed in ${show(dir)}: ${detail || `exit ${built.code}`}`);
          continue;
        }
        if (hasSpotFiles) {
          const binDir = await mkdtemp(join(tmpdir(), "pdd-kit-gobra-testbin-"));
          try {
            const testBuild = await run([goBin, "test", "-c", "-o", join(binDir, "spots.test"), "."], dir, cleanGobraEnv());
            if (testBuild.code !== 0) {
              const detail = printedTail((testBuild.stderr || testBuild.stdout).trim().slice(0, 400));
              fail(`DRIFT      go test -c failed in ${show(dir)} (SPOT files did not compile): ${detail || `exit ${testBuild.code}`}`);
              continue;
            }
          } finally {
            await rm(binDir, { recursive: true, force: true });
          }
        }
        lines.push(`built      ${show(dir)}  go list and go build match the verified Go files`);
      }
    }
  }

  // 9. Check sibling refuted SPOT files (`*_refute_*.go` with `//go:build pdd_refute_<name>`).
  // Runs even when `--stats` supplied the main pass, so `prove` and CI never skip refuted SPOTs.
  if (!options.noRefute && pkgFiles.size > 0) {
    let resolvedRefuteTools: GobraToolPaths | string | undefined = toolsForRefute;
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
        const refuteScanned = scanGoSource(refuteText);
        for (const problem of gobraSoundnessProblems(refuteShown, refuteText, refuteScanned)) {
          fail(`REFUTE     ${problem.message}`);
        }
        const refuteFuncs = scanGoTopLevelFuncs(refuteScanned.code.split("\n"));
        const refuteKeys = new Set(refuteFuncs.map(fn => funcMatchKey(fn.pkg, fn.receiver, fn.name)));
        const obErr = gobraRefuteObligations(ledger, refuteShown);
        if (obErr) lines.push(obErr);

        if (resolvedRefuteTools === undefined) resolvedRefuteTools = resolvePinnedGobraTools();
        if (typeof resolvedRefuteTools === "string") {
          lines.push(ledger.incomplete(`REFUTE     ${resolvedRefuteTools}`));
          continue;
        }

        const refuteStatsDir = await mkdtemp(join(tmpdir(), "pdd-kit-gobra-refute-"));
        try {
          const refuteInputs = [...dirFiles, ...gobraSpecFiles, refuteFile];
          const argv = gobraArgv(resolvedRefuteTools, refuteInputs, moduleRoot, moduleName, refuteStatsDir);
          const result = await run(argv, moduleRoot, cleanGobraEnv());
          if (result.code === 0) {
            fail(`REFUTE     ${refuteShown} verified cleanly, but a refuted SPOT must fail verification`);
          } else if (result.code === null) {
            lines.push(ledger.incomplete(`REFUTE     could not start Gobra on ${refuteShown}: ${printedTail(result.stderr.trim())}`));
          } else {
            // Require stats.json to confirm Gobra reached Viper verification and failed on a member from refuteFile,
            // so syntax errors, typos, or JVM startup failures never count as proof of refutation.
            const rawRefuteStats = await readFile(join(refuteStatsDir, "stats.json"), "utf8").catch(() => undefined);
            if (rawRefuteStats === undefined) {
              fail(`REFUTE     ${refuteShown} failed before verification wrote stats.json (syntax, type, or tool error does not count as refutation)`);
            } else {
              let refuteStats: GobraMemberStat[] | undefined;
              try {
                refuteStats = parseGobraStats(rawRefuteStats);
              } catch (error) {
                lines.push(ledger.unread(`UNREAD     ${refuteShown} stats.json: ${error instanceof Error ? error.message : String(error)}`));
              }
              if (refuteStats !== undefined) {
                const failedRefute = refuteStats.some(m =>
                  (refuteKeys.size === 0 || refuteKeys.has(statsMemberMatchKey(m)))
                  && m.viperMembers.some(vm => vm.verified && !vm.success),
                );
                if (!failedRefute) {
                  fail(`REFUTE     ${refuteShown} did not fail Viper verification of its own member in stats.json`);
                } else {
                  lines.push(`refuted    ${refuteShown}  Gobra rejected it during verification as required`);
                  ledger.evidence("refuted-spot", refuteShown, "rejected by Gobra verification");
                }
              }
            }
          }
        } finally {
          await rm(refuteStatsDir, { recursive: true, force: true });
        }
      }
    }
  }

  const verdict = ledger.verdict();
  lines.push(...verdict.lines);
  return { text: lines.join("\n"), ok: verdict.justified };
}
