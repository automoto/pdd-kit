import { dirname, join, resolve } from "node:path";

import { runProcess, tail } from "../../workflows/lib/processes.ts";
import { requireFolder, requireProgram } from "../programs.ts";
import { UsageError, type ToolHelp } from "../tool-help.ts";
import type { BackendGate, BackendTool } from "../types.ts";
import { verusRelease, verusSource } from "./release.ts";
import { bundledVerus, installedPinnedVerus, isPinnedVerusSync, useVerus, verusProgram, verusTool } from "./bundle.ts";
import { pinnedToolHome, toolsHome } from "../install.ts";
import { scaffoldCrate } from "./scaffold.ts";
import { buildEnvironment, cargoPackages, configEntries, filesWithExpect, missingVerus, noFiles, trustAccount, type RunCommand } from "./account.ts";
import { trustGateAdvice, trustGateFolderOf, trustGateState } from "../trust-kit/file.ts";
import { justifiedLine } from "../trust-kit/ledger.ts";
import { trustGateTool } from "../trust-kit/tools.ts";

const quickTimeoutMs = 120_000;

const accountMaxStderrChars = 16 * 1024 * 1024;

/** pdd-kit's own process runner, stopped by `signal`, for the code this tool shares with the committed trust-gate.mjs. */
const runIn = (signal: AbortSignal): RunCommand => (argv, options) => runProcess(argv, { ...options, maxStderrChars: accountMaxStderrChars, env: options.clean ? { ...options.env } : { ...process.env, ...options.env }, signal });

/** Puts the pinned Verus first on this process's PATH when one is installed where `installedPinnedVerus` looks, so `cargo verus` finds it (see useVerus). */
const useInstalledVerus = (crate: string) => {
  const folder = installedPinnedVerus(crate);
  if (folder !== undefined) useVerus(folder);
};

/**
 * Puts the pinned Verus first on PATH for the account (see account.ts): the release in pdd-kit's tools folder when it is
 * there; then, when the account would still find no verus it trusts (missingVerus, the same check the account makes
 * before it runs anything), the release installed into the tools folder now, checksum first, as scaffold and the
 * backend's own checks install it. So the account never meets a missing Verus, and never the project's own copy.
 */
async function useTrustedVerus(crate: string, signal: AbortSignal): Promise<string | undefined> {
  const installed = dirname(bundledVerus(join(toolsHome(), verusTool.tool, verusTool.version)));
  if (isPinnedVerusSync(verusProgram(installed))) useVerus(installed);
  if (missingVerus(buildEnvironment(crate, verusRelease.version), verusRelease) === undefined) return undefined;
  const folder = dirname(bundledVerus(await pinnedToolHome(verusTool, signal)));
  useVerus(folder);
  return `note: installed Verus ${verusRelease.version}, the release pdd-kit pins, in ${folder}, its SHA-256 checked first`;
}

/** The value of `--<name> <value>` or `--<name>=<value>`, when given. */
const optionOf = (args: readonly string[], name: string): string | undefined => {
  const at = args.indexOf(name);
  if (at !== -1) return args[at + 1];
  return args.find(arg => arg.startsWith(`${name}=`))?.slice(name.length + 1);
};

/** `--crate <dir>` when given, else the crate in the current folder. */
const crateOf = (args: readonly string[]): string => resolve(optionOf(args, "--crate") || ".");

/** Each top-level JSON object in `text`, the way Verus prints one for each package it verified. */
export function jsonObjects(text: string): unknown[] {
  const objects: unknown[] = [];
  let depth = 0;
  let start = -1;
  let inString = false;
  for (let index = 0; index < text.length; index++) {
    const char = text[index];
    if (inString) {
      if (char === "\\") index++;
      else if (char === "\"") inString = false;
    } else if (char === "\"" && depth > 0) inString = true;
    else if (char === "{") {
      if (depth++ === 0) start = index;
    } else if (char === "}" && depth > 0 && --depth === 0) {
      try {
        objects.push(JSON.parse(text.slice(start, index + 1)));
      } catch {
        continue;
      }
    }
  }
  return objects;
}

type VerusJson = {
  "verification-results"?: { "encountered-error"?: boolean; "encountered-vir-error"?: boolean; success?: boolean; verified?: number; errors?: number; "is-verifying-entire-crate"?: boolean };
  "times-ms"?: { smt?: { "smt-run-module-times"?: { "function-breakdown"?: { function?: string; success?: boolean }[] }[] } };
};

/**
 * What Verus printed with `--output-json --time-expanded`, as lines to read: for each package it verified, whether it
 * succeeded, how many functions it verified and how many failed, whether it saw the whole crate, and each function's
 * result. A function it lists as failed is a failure; a function it doesn't list was not checked.
 */
export function describeResults(stdout: string): string[] {
  const lines: string[] = [];
  const reports = (jsonObjects(stdout) as VerusJson[]).filter(object => typeof object["verification-results"] === "object");
  if (!reports.length) return ["Verus printed no verification results: either it didn't run (cargo found the crate fresh), the package sets no `verify = true` under [package.metadata.verus], or the run failed before verifying. Read the output below."];
  for (const [index, report] of reports.entries()) {
    const results = report["verification-results"]!;
    lines.push(`result ${index + 1}: success=${results.success} verified=${results.verified} errors=${results.errors} whole-crate=${results["is-verifying-entire-crate"]} vir-error=${results["encountered-vir-error"]}`);
    const functions = new Map<string, boolean>();
    for (const module of report["times-ms"]?.smt?.["smt-run-module-times"] ?? []) {
      for (const entry of module["function-breakdown"] ?? []) {
        if (typeof entry.function === "string") functions.set(entry.function, (functions.get(entry.function) ?? true) && entry.success === true);
      }
    }
    for (const [name, ok] of [...functions].sort(([left], [right]) => left.localeCompare(right))) lines.push(`  ${ok ? "verified" : "FAILED  "} ${name}`);
  }
  return lines;
}

const readPackages = (crate: string, signal: AbortSignal, graph: boolean) => cargoPackages(crate, runIn(signal), graph);

const reportHelp: ToolHelp = {
  summary: "Runs Verus from a clean build and prints per-package and per-function verification results.",
  usage: "pdd-kit tool verus report [--crate <dir>]",
  details: [
    "Runs cargo clean for each workspace package, then runs cargo verus verify --output-json --time-expanded and summarizes verified counts, errors, whole-crate status, and every checked function.",
  ],
  options: [
    { term: "--crate <dir>", description: "The Rust crate or workspace directory to verify. Default: the current directory." },
  ],
  exitCodes: [
    { term: "0", description: "Ran Verus and printed the report (or Cargo metadata diagnostics)." },
    { term: "1", description: "cargo isn't on PATH, cargo metadata couldn't read the crate, or the run couldn't complete." },
    { term: "2", description: "An argument or option was missing or wasn't recognized, or --crate isn't a folder." },
  ],
  example: "pdd-kit tool verus report --crate backend",
  expectedOutput: [
    "$ cargo verus verify --fwd-verus-args-to roots -- --output-json --time-expanded ...",
    "exit 0",
    "result 1: success=true verified=12 errors=0 whole-crate=true vir-error=false",
    "  verified crate::parse",
  ].join("\n"),
};

const report: BackendTool = {
  describe: reportHelp.summary,
  help: reportHelp,
  async run(args, signal) {
    const crate = crateOf(args);
    useInstalledVerus(crate);
    await requireProgram(["cargo", "--version"], { path: crate, option: "--crate" }, signal, "Install Rust with rustup; pdd-setup installs the toolchain Verus pins.");
    const out: string[] = [];
    const found = await readPackages(crate, signal, false);
    if (found.error !== undefined) throw new Error(found.error);
    for (const entry of found.packages) {
      if (entry.metadata?.verus?.verify !== true) out.push(`note: package ${entry.name} doesn't set verify = true under [package.metadata.verus], so cargo verus compiles it as plain Rust and checks none of its proofs`);
      await runProcess(["cargo", "clean", "-p", entry.name], { cwd: crate, timeoutMs: quickTimeoutMs, signal });
    }
    const command = ["cargo", "verus", "verify", "--fwd-verus-args-to", "roots", "--", "--output-json", "--time-expanded"];
    const run = await runProcess(command, { cwd: crate, signal });
    out.push(`$ ${command.join(" ")}   (in ${crate}, after cargo clean -p for each package)`, `exit ${run.exit_code ?? "none"}${run.timed_out ? ", timed out" : ""}`, ...describeResults(run.stdout), "--- stderr, last lines ---", tail(run.stderr, 1_500));
    return out.join("\n");
  },
};

const trustHelp: ToolHelp = {
  summary: "Runs the Verus trust gate on a crate and prints its account; exits 0 only when it is justified.",
  usage: "pdd-kit tool verus trust [--crate <dir>] [--files <file,...>] [--expect <trusted.txt>]",
  details: [
    "Runs Verus with --log vir across every library and binary target with verify = true, accounts for every assumption across linked crates (requiring `// TRUSTED: <why>` directly above each assumption with no stray comments), compares build and verifier macro expansions, verifies pdd_spot tests, and requires pdd_refute tests to fail. Prints the account and ends with `trust account: justified` only when every check holds. The committed `node .github/pdd-kit/trust-gate.mjs verus` runs the same code in CI.",
    "An impl that rustc's built-in derive writes is listed as compiler-trusted and needs no comment, when rustc's own record of the build shows the derive written on the type is that built-in. A derive that only shares a built-in's name needs its comment.",
  ],
  options: [
    { term: "--crate <dir>", description: "The Rust crate or workspace directory to check. Default: the current directory." },
    { term: "--files <file,...>", description: "Repeatable or comma-separated, relative to the crate; a folder ends in /. Limits TRUSTED-comment checks to the listed files. The account fails when one names no source it reads." },
    { term: "--expect <trusted.txt>", description: "Compares assumptions against a legacy trust-list file instead of inline TRUSTED comments." },
  ],
  exitCodes: [
    { term: "0", description: "The trust account is justified, or matches the --expect list." },
    { term: "1", description: "The trust account isn't justified, Verus isn't installed, or cargo or Verus couldn't read the crate." },
    { term: "2", description: "An argument or option was missing or wasn't recognized, or --crate isn't a folder." },
    { term: "125", description: "The trust account isn't justified only because cargo or rustc refused a target (no verification result counts an error) and no target's verification failed: no contract was checked." },
  ],
  example: "pdd-kit tool verus trust --crate backend",
  expectedOutput: `verified targets: backend (lib)\nassumptions: 0\n${justifiedLine}`,
};

const trust: BackendGate = {
  describe: trustHelp.summary,
  help: trustHelp,
  async run(args, signal) {
    const crate = crateOf(args);
    await requireFolder({ path: crate, option: "--crate" });
    const expect = optionOf(args, "--expect");
    const limited = args.includes("--files");
    const files = args.flatMap((arg, index) => arg === "--files" && args[index + 1] !== undefined ? args[index + 1]!.split(",") : []).map(file => file.trim()).filter(Boolean);
    if (limited && !files.length) throw new UsageError(`${noFiles}.`);
    if (limited && expect !== undefined) throw new UsageError(`${filesWithExpect}.`);
    const install = await useTrustedVerus(crate, signal);
    const account = await trustAccount(crate, expect, runIn(signal), verusRelease, limited ? files : undefined);
    const folder = trustGateFolderOf(crate);
    const gate = await trustGateState(folder, "verus");
    const text = [...install === undefined ? [] : [install], ...gate.state === "current" ? [] : [`note: ${trustGateAdvice(folder, "verus", gate)}`], ...account.lines].join("\n");
    return { text, exitCode: account.matches ? 0 : account.refused ? 125 : 1 };
  },
};

/** The cargo configuration keys that can change what a verifier run builds or runs, as `cargo config get` prints them. */
const risky = /^(?:env\b|alias\b|source\b|paths\b|patch\b|replace\b|unstable\b|build\.(?:rustc|rustc-wrapper|rustc-workspace-wrapper|rustflags|rustdocflags|target)\b|host\.|target\..*\.(?:runner|linker|rustflags|rustdocflags)\b|target\.[^.]+\.[^.]+\.|profile\..*rustflags)/;
const variables = ["RUSTC_WRAPPER", "RUSTC_WORKSPACE_WRAPPER", "RUSTFLAGS", "RUSTDOCFLAGS", "CARGO_ENCODED_RUSTFLAGS", "CARGO_BUILD_RUSTFLAGS", "VERUS_Z3_PATH", "CARGO_HOME", "RUSTUP_TOOLCHAIN"];

const buildHelp: ToolHelp = {
  summary: "Prints environment, Cargo config, and build-graph settings that can alter Verus builds.",
  usage: "pdd-kit tool verus build [--crate <dir>]",
  details: [
    "Inspects compiler and solver environment variables, risky Cargo configuration keys, and every package in the dependency graph (source, verify flag, build scripts, and proc macros).",
  ],
  options: [
    { term: "--crate <dir>", description: "The Rust crate or workspace directory to inspect. Default: the current directory." },
  ],
  exitCodes: [
    { term: "0", description: "Inspected the build environment and printed the report." },
    { term: "1", description: "cargo isn't on PATH, or the run couldn't complete." },
    { term: "2", description: "An argument or option was missing or wasn't recognized, or --crate isn't a folder." },
  ],
  example: "pdd-kit tool verus build --crate backend",
  expectedOutput: [
    "--- environment",
    "none of the variables this tool looks at is set",
    "--- cargo configuration keys that can change the build, ...",
    "no key that substitutes programs, flags, sources or build-script output",
    "--- packages in the build graph (source; verify; build script / proc macro)",
    "backend  path or workspace  verify=true",
  ].join("\n"),
};

const build: BackendTool = {
  describe: buildHelp.summary,
  help: buildHelp,
  async run(args, signal) {
    const crate = crateOf(args);
    useInstalledVerus(crate);
    await requireProgram(["cargo", "--version"], { path: crate, option: "--crate" }, signal, "Install Rust with rustup; pdd-setup installs the toolchain Verus pins.");
    const out = ["--- environment"];
    for (const name of variables) if (process.env[name] !== undefined) out.push(`${name}=${process.env[name]}`);
    if (out.length === 1) out.push("none of the variables this tool looks at is set");
    out.push("--- cargo configuration keys that can change the build, as `cargo config get --show-origin` prints them: each value is followed by the file that set it");
    const config = await runProcess(["cargo", "config", "get", "-Zunstable-options", "--show-origin"], { cwd: crate, timeoutMs: quickTimeoutMs, signal, env: { ...process.env, RUSTC_BOOTSTRAP: "1" } });
    if (config.exit_code !== 0) out.push(`cargo couldn't report its configuration: ${tail(config.stderr, 400)}`);
    else {
      const entries = configEntries(config.stdout).filter(entry => risky.test(entry));
      out.push(...entries.length ? entries : ["no key that substitutes programs, flags, sources or build-script output"]);
    }
    out.push("--- packages in the build graph (source; verify; build script / proc macro)");
    const found = await readPackages(crate, signal, true);
    if (found.error !== undefined) out.push(found.error);
    else {
      for (const entry of found.packages.sort((left, right) => left.name.localeCompare(right.name))) {
        const source = entry.source == null ? "path or workspace" : /^registry\+|^sparse\+/.test(entry.source) ? "crates.io" : entry.source.startsWith(`git+${verusSource.replace(/\.git$/, "")}`) && entry.source.endsWith(verusRelease.commit) ? "Verus git source at the pinned release" : entry.source;
        const notes = [entry.targets?.some(target => target.kind.includes("custom-build")) && "build script", entry.targets?.some(target => target.kind.includes("proc-macro")) && "proc macro"].filter(Boolean);
        out.push(`${entry.name}  ${source}  verify=${entry.metadata?.verus?.verify === true}${notes.length ? `  ${notes.join(", ")}` : ""}`);
      }
    }
    return out.join("\n");
  },
};

const scaffoldHelp: ToolHelp = {
  summary: "Configures a Rust crate for in-place Verus verification and runs a baseline check.",
  usage: "pdd-kit tool verus scaffold [--crate <dir>] [--name <package>]",
  details: [
    "Adds only what is missing: the vstd dependency, [package.metadata.verus] verify = true, expected cfg lints (verus_only, verus_keep_ghost, pdd_refute), and src/verus_specs.rs declared from the crate root. Installs Verus first when missing, then runs the check command.",
  ],
  options: [
    { term: "--crate <dir>", description: "The crate directory to configure. Default: the current directory." },
    { term: "--name <package>", description: "Optional. Package name when creating a new library crate in an empty --crate directory." },
  ],
  exitCodes: [
    { term: "0", description: "Configured the crate and ran the check command, whether or not Verus verified the crate: run pdd-kit tool verus trust for the verdict." },
    { term: "1", description: "Installing Verus or scaffolding failed, or a file scaffold writes is reached through a symbolic link." },
    { term: "2", description: "An argument or option was missing or wasn't recognized, --crate names no crate and --name is missing, the name isn't a Cargo package name, or --crate is a workspace's manifest." },
  ],
  example: "pdd-kit tool verus scaffold --crate backend",
  expectedOutput: "backend/Cargo.toml: added vstd; [package.metadata.verus] verify = true; unexpected_cfgs.\nbackend/src/lib.rs: declared #[cfg(verus_only)] mod verus_specs;\nWrote backend/src/verus_specs.rs.\nexit 0",
};

const scaffold: BackendTool = {
  writesProject: true,
  describe: scaffoldHelp.summary,
  help: scaffoldHelp,
  async run(args, signal) {
    const name = optionOf(args, "--name");
    return await scaffoldCrate({ crate: crateOf(args), ...name === undefined ? {} : { name } }, signal);
  },
};

/**
 * Optional commands for the Verus backend: each prints what it finds, never a verdict, except trust, the trust gate,
 * and trust-gate, which writes the CI's trust gate and exits 1 when it isn't left current.
 */
export const verusTools = { report, trust, build, scaffold, "trust-gate": trustGateTool("verus") } satisfies Record<string, BackendTool | BackendGate>;
