import { existsSync, lstatSync, readFileSync } from "node:fs";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { basename, dirname, join, relative, resolve, sep } from "node:path";

import { leavesFolder } from "../../leaves-folder.ts";
import { normalizeLanguage } from "../../workflows/lib/divergence-probes.ts";
import { processFailure, runProcess } from "../../workflows/lib/processes.ts";
import { realPathAsStored } from "../../workflows/lib/repository-paths.ts";
import { pinnedToolHome } from "../install.ts";
import { filesOnDisk } from "../planned.ts";
import type { Command, Support, Unit } from "../types.ts";
import { bundledVerus, installedPinnedVerus, useVerus, verusProgram, verusTool } from "./bundle.ts";

/**
 * Whether `path`, absolute, is `top` or inside it, by `relative` and the folder rule: so `/` and a drive root such as `C:\`
 * hold everything on them, and a folder whose name starts with `..` is inside.
 */
const inside = (top: string, path: string) => !leavesFolder(relative(top, path));

/** Whether there is nothing at `path`, not even a link: only then is it a name a plan may create. */
const nothingAt = (path: string) => {
  try {
    lstatSync(path);
    return false;
  } catch (error) {
    return (error as NodeJS.ErrnoException).code === "ENOENT";
  }
};

/**
 * `path`, absolute, with its folders' links resolved, as far as it exists: a file a plan will create, or a folder not made
 * yet, keeps the rest of its name. macOS's /tmp and /var are links, and the working folder Node reads is the resolved one.
 * Undefined when what is there can't be resolved: a link to nothing, a drive Windows doesn't have, or a folder it may not
 * read. A link to nothing yet isn't a folder a plan will create, since what it makes there lands where the link points.
 */
const realPath = (path: string): string | undefined => {
  const rest: string[] = [];
  let at = path;
  while (nothingAt(at) && dirname(at) !== at) {
    rest.unshift(basename(at));
    at = dirname(at);
  }
  try {
    return join(realPathAsStored(at), ...rest);
  } catch {
    return undefined;
  }
};

/**
 * The project's folder and `file` in it, both absolute: as named, or, when that puts the file outside, with their links
 * resolved (a project reached through /tmp on macOS, and a file named through /private/tmp). Undefined when the file is
 * outside the project either way.
 */
export const inProject = (project: string, file: string): { top: string; path: string } | undefined => {
  const named = { top: resolve(project), path: resolve(project, file) };
  if (inside(named.top, named.path)) return named;
  const top = realPath(named.top);
  const path = realPath(named.path);
  return top !== undefined && path !== undefined && inside(top, path) ? { top, path } : undefined;
};

/** Why a unit's Rust file can't be placed in a crate: it is outside the project, whose crates are the only ones named. */
export const outsideProject = (file: string, top: string) => `${file} is outside the project at ${top}, so the crate it's in can't be named: run this in the project's folder, or name a file inside it`;

/**
 * The folder, from the project root, of the crate a unit's Rust is in: the nearest folder at or above its first `.rs` file
 * whose Cargo.toml names a `[package]`, or the project root when there is none, as for a file a plan will create in a crate
 * not made yet, or for a file outside the project. Verus verifies the crate in place, so its commands run there. The file
 * may be named from the project root or by its absolute path.
 */
export function crateFolder(unit: Pick<Unit, "files">, project = process.cwd()): string {
  const file = unit.files.find(entry => entry.endsWith(".rs"));
  if (file === undefined) return ".";
  const placed = inProject(project, file);
  if (placed === undefined) return ".";
  const { top, path } = placed;
  for (let at = dirname(path); inside(top, at); at = dirname(at)) {
    const manifest = join(at, "Cargo.toml");
    if (existsSync(manifest) && /^\s*\[package\]\s*$/m.test(readFileSync(manifest, "utf8"))) return relative(top, at).split(sep).join("/") || ".";
    if (at === top) break;
  }
  return ".";
}

/**
 * Whether `file` is in the project's folder where the file system puts it: with every link resolved, as far as the path
 * exists, so a file a plan will create is placed by the folders above it. A link in the project to a folder elsewhere
 * leads outside.
 */
const physicallyInProject = (project: string, file: string) => {
  const top = realPath(resolve(project));
  const path = realPath(resolve(project, file));
  return top !== undefined && path !== undefined && inside(top, path);
};

/**
 * `crateFolder` for a command that runs in the crate, such as the runner commands `pdd-kit tool verus knowledge` prints:
 * a unit whose Rust is outside the project, by name or through a link to a folder elsewhere, stops with
 * `outsideProject`'s reason, since no crate of the project holds it, and the project root isn't its crate. So does one
 * whose crate folder is elsewhere through a link, though the file itself leads back into the project: a command runs
 * only in a folder of the project.
 */
export function commandCrate(unit: Pick<Unit, "files">, project = process.cwd()): string {
  const file = unit.files.find(entry => entry.endsWith(".rs"));
  if (file !== undefined && (inProject(project, file) === undefined || !physicallyInProject(project, file))) throw new Error(outsideProject(file, resolve(project)));
  const folder = crateFolder(unit, project);
  if (file !== undefined && !physicallyInProject(project, folder)) throw new Error(`${file} is in the crate ${folder}, which leads outside the project at ${resolve(project)} through a link, so its commands don't run there: run this in the project's folder, or name a file of a crate inside it`);
  return folder;
}

/** Plain `cargo build` erases ghost code, so the crate's own build is the code with its annotations erased. */
export const erasure = (crate: string): Command => ({ argv: ["cargo", "build"], cwd: crate });

/** The files of a Cargo crate that aren't Rust source but belong to the crate: its manifest, lock file and toolchain file. */
const crateFiles = new Set(["Cargo.toml", "Cargo.lock", "rust-toolchain", "rust-toolchain.toml"]);

const probeTimeoutMs = 120_000;

/**
 * The pinned Verus to ask: the first one `installedPinnedVerus` finds (pdd-kit's tools folder, the project's or its main
 * checkout's `.verus`, ~/.local/verus, then PATH); otherwise the copy pdd-kit installs in its tools folder (see
 * `pinnedToolHome`). Its folder goes first on PATH, with its Z3 named (see useVerus), so whatever runs `cargo verus` later
 * runs the same Verus and finds a crate nothing changed in fresh.
 */
export async function pinnedVerus(project: string, signal: AbortSignal): Promise<string> {
  const found = installedPinnedVerus(project);
  const folder = found ?? dirname(bundledVerus(await pinnedToolHome(verusTool, signal)));
  useVerus(folder);
  return verusProgram(folder);
}

type Diagnostic = { message: string; code: string | null; level: string; line?: number };

/** rustc's `--error-format=json` lines: one diagnostic per line, among whatever else was printed. */
function diagnostics(output: string): Diagnostic[] {
  return output.split("\n").flatMap(line => {
    if (!line.startsWith("{")) return [];
    try {
      const value = JSON.parse(line) as { message?: unknown; code?: { code?: unknown } | null; level?: unknown; spans?: { is_primary?: boolean; line_start?: number }[] };
      if (typeof value.message !== "string" || typeof value.level !== "string") return [];
      const span = value.spans?.find(entry => entry.is_primary) ?? value.spans?.[0];
      return [{ message: value.message, code: typeof value.code?.code === "string" ? value.code.code : null, level: value.level, line: span?.line_start }];
    } catch {
      return [];
    }
  });
}

/** What asking Verus about one file found: the refusals Verus itself gave, or why it couldn't be asked. */
type Probe = { refusals: string[] } | { unchecked: string };

/**
 * The inner doc comments (`//!`, and blocks that open with `/*!`) and inner attributes (`#![...]`) a file opens with, which belong to the
 * module itself and can't go inside `verus!`, where Verus refuses them ("expected square brackets"): each with its line
 * number, to put before `verus!`, and the source with those lines left blank, so every other line keeps its number.
 */
function innerAttributes(source: string): { head: { line: number; text: string }[]; body: string } {
  const lines = source.split("\n");
  const head: { line: number; text: string }[] = [];
  const take = (from: number, to: number) => {
    for (let index = from; index <= to; index++) {
      head.push({ line: index + 1, text: lines[index]! });
      lines[index] = "";
    }
    return to + 1;
  };
  let at = 0;
  while (at < lines.length) {
    const line = lines[at]!.trim();
    if (line === "" || line.startsWith("//") && !line.startsWith("//!") && !line.startsWith("///")) at++;
    else if (line.startsWith("//!")) at = take(at, at);
    else if (line.startsWith("/*!")) {
      let end = at;
      while (end < lines.length - 1 && !lines[end]!.includes("*/")) end++;
      at = take(at, end);
    } else if (line.startsWith("#![")) {
      let depth = 0;
      let end = at;
      for (; end < lines.length; end++) {
        for (const char of lines[end]!) depth += char === "[" ? 1 : char === "]" ? -1 : 0;
        if (depth <= 0) break;
      }
      at = take(at, Math.min(end, lines.length - 1));
    } else break;
  }
  return { head, body: lines.join("\n") };
}

/**
 * Runs `verus --no-verify` on `file`'s code, wrapped in `verus!` unless it already uses it, with the inner doc comments
 * and attributes it opens with kept before `verus!`, where Rust puts them. `--no-verify` still turns the
 * crate into Verus's VIR, which is where Verus refuses a Rust feature it can't verify, and skips only the proof. An error
 * with a rustc code means Rust itself couldn't build the file on its own (an import of the rest of its crate, a
 * dependency), so Verus was never asked: nothing is concluded about any construct, and the message says how to ask
 * properly. Any other error is Verus's own, and is the refusal.
 */
async function askVerus(verus: string, project: string, file: string, source: string, signal: AbortSignal): Promise<Probe> {
  const wrapped = /\bverus!\s*\{/.test(source);
  const prefix = wrapped ? "" : "#[allow(unused_imports)]\nuse vstd::prelude::*;\nverus! {\n";
  const { head, body } = wrapped ? { head: [], body: source } : innerAttributes(source);
  const offset = head.length + prefix.split("\n").length - 1;
  const dir = await mkdtemp(join(tmpdir(), "pdd-kit-verus-probe-"));
  try {
    const probe = join(dir, "lib.rs");
    await writeFile(probe, wrapped ? source : `${head.map(entry => `${entry.text}\n`).join("")}${prefix}${body}\n} // verus!\n`);
    const run = await runProcess([verus, "--crate-type=lib", "--no-verify", "--error-format=json", probe], { cwd: dir, timeoutMs: probeTimeoutMs, signal });
    if (run.error || run.timed_out) throw new Error(`Verus couldn't check ${file}: verus ${processFailure(run, probeTimeoutMs)}`);
    const errors = diagnostics(`${run.stdout}\n${run.stderr}`).filter(entry => entry.level === "error" && !/^aborting due to/.test(entry.message));
    const lineOf = (line: number) => line <= head.length ? head[line - 1]!.line : Math.max(1, line - offset);
    const at = (entry: Diagnostic) => entry.line === undefined ? file : `${file}:${lineOf(entry.line)}`;
    const rust = errors.find(entry => entry.code !== null);
    if (rust) return { unchecked: `Verus wasn't asked about ${file}: on its own, without the rest of its crate and its dependencies, Rust can't build it (${at(rust)}: ${rust.message}). That error is about the file's imports and says nothing about the constructs it uses; to learn whether Verus takes one, run \`cargo verus verify\` on it in a scratch crate that has the file's dependencies, or with a small stand-in for the missing item, and read Verus's own tests (\`pdd-kit tool verus source\`)` };
    if (errors.length) return { refusals: errors.map(entry => `${at(entry)}: Verus says "${entry.message}"`) };
    if (run.exit_code !== 0) throw new Error(`Verus couldn't check ${file}: verus ${processFailure(run, probeTimeoutMs)}`);
    return { refusals: [] };
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}

/**
 * Whether Verus can take a unit in place, as the installed Verus itself says. The unit must be Rust with at least one
 * `.rs` file, and its other files the crate's own (`crateFiles`). Each `.rs` file the project already has goes to
 * the pinned Verus with `--no-verify` (see `askVerus`; `pinnedVerus` installs it first when it isn't there), and an
 * error Verus gives is the refusal, in its own words. A file the plan will create isn't there to ask about. pdd-kit
 * keeps no list of what Verus lacks. A Verus that can't be installed or can't run stops resolution; a file Rust can't
 * build on its own is the one thing Verus can't be asked about, and `why` says so. A refusal names no fallback, so the
 * unit stays a trusted boundary with tests.
 */
export async function verusSupports(unit: Unit, project: string, signal: AbortSignal): Promise<Support> {
  if (normalizeLanguage(unit.language) !== "rust") return { ok: false, reasons: [`${unit.name} is ${unit.language}, and Verus verifies Rust only`] };
  const reasons: string[] = [];
  const { planned } = await filesOnDisk(unit.files, project);
  const existing: { file: string; source: string }[] = [];
  for (const file of unit.files) {
    signal.throwIfAborted();
    if (crateFiles.has(basename(file))) continue;
    if (!file.endsWith(".rs")) {
      reasons.push(`${file} isn't a Rust source file`);
      continue;
    }
    if (planned.includes(file)) continue;
    const source = await readFile(resolve(project, file), "utf8").catch(() => undefined);
    if (source === undefined) reasons.push(`${file} can't be read`);
    else existing.push({ file, source });
  }
  if (!unit.files.some(file => file.endsWith(".rs"))) reasons.push(`${unit.name} names no Rust source file`);
  if (reasons.length) return { ok: false, reasons };
  const inPlace = (why?: string): Support => ({ ok: true, relation: { kind: "in-place", erasure: erasure(crateFolder(unit, project)) }, ...why ? { why } : {} });
  if (!existing.length) return inPlace();

  const verus = await pinnedVerus(project, signal);
  const unchecked: string[] = [];
  for (const { file, source } of existing) {
    const probe = await askVerus(verus, project, file, source, signal);
    if ("unchecked" in probe) unchecked.push(probe.unchecked);
    else reasons.push(...probe.refusals);
  }
  if (reasons.length) return { ok: false, reasons };
  return inPlace(unchecked.length ? `${unchecked.join(". ")}. The verifier decides when it runs.` : undefined);
}
