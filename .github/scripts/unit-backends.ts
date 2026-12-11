import { AsyncResource } from "node:async_hooks";
import { execFileSync, fork, spawn } from "node:child_process";
import { readFileSync } from "node:fs";
import { availableParallelism } from "node:os";
import { join, posix } from "node:path";

import { leanModuleDirective } from "../../packages/core/src/backends/lemmascript/lean-modules.ts";
import { isTypeScript } from "../../packages/core/src/backends/lemmascript/unit.ts";
import { imports, type Repository } from "./test-plan.ts";

/** A test's source: its name ends in `.test` before the extension. */
const isTest = (file: string) => /\.test\.[cm]?ts$/.test(file);

/**
 * The `.def.lean` file `lsc gen --backend=lean` writes for a source, as it names it (`leanBase`, with git's `/` paths):
 * in the source's own folder, the name a `//@ lean-module <name>` anywhere in its text gives, else its file name with a
 * final `.ts` taken off, then `.def.lean`, so `unit.ts` makes `unit.def.lean` and `unit.mts` makes `unit.mts.def.lean`.
 * The suffix goes on before the path is joined, as lsc does it, so a name of dots stays a file name.
 */
export function generatedDefinition(source: string, text: string): string {
  const named = leanModuleDirective.exec(text)?.[1];
  return posix.join(posix.dirname(source), `${named ?? posix.basename(source, ".ts")}.def.lean`);
}

/**
 * Each committed LemmaScript unit, as `pdd-kit tool backend` takes one: its name, and its files, which are its
 * TypeScript source, its test file when that is committed too, and the source of every unit those import, and so on
 * through those units' own imports, since the backend refuses a helper's contract unless the helper's file is in the
 * unit. A tracked `.def.lean` is matched to the one tracked source lsc gen writes it for (`generatedDefinition`), of
 * the files the backend reads as TypeScript (`isTypeScript`: `.ts`, `.mts` and `.cts`, as the CI steps' `lean_unit`
 * lists them, never TSX, which the backend refuses);
 * one that matches none, or more than one, is `unmatched`, which the check fails on rather than leaving it out. A unit
 * is a matched source that isn't a test, and its test is the source beside it named like it with `.test` before the
 * extension. Units are checked apart, so one unit's code never counts in another's checks.
 */
export function committedUnits(repository: Repository): { units: { name: string; files: string[] }[]; unmatched: string[] } {
  const writers = new Map<string, string[]>();
  for (const file of repository.files.filter(isTypeScript)) {
    const generated = generatedDefinition(file, repository.read(file));
    writers.set(generated, [...writers.get(generated) ?? [], file]);
  }
  const sources = new Set<string>();
  const unmatched: string[] = [];
  for (const generated of repository.files.filter(file => file.endsWith(".def.lean"))) {
    const matches = writers.get(generated) ?? [];
    if (matches.length === 1) sources.add(matches[0]!);
    else unmatched.push(generated);
  }
  const edges = imports(repository);
  const units = [...sources].filter(source => !isTest(source)).map(source => {
    const extension = /\.[cm]?ts$/.exec(source)![0];
    const test = `${source.slice(0, -extension.length)}.test${extension}`;
    const own = sources.has(test) ? [source, test] : [source];
    const files = new Set(own);
    const queue = [...own];
    while (queue.length > 0) {
      for (const imported of edges.get(queue.pop()!) ?? []) {
        if (!sources.has(imported) || isTest(imported) || files.has(imported)) continue;
        files.add(imported);
        queue.push(imported);
      }
    }
    return { name: posix.basename(source, extension), files: [...files] };
  });
  return { units, unmatched };
}

/** A unit as the tool takes it: its name, and its files. */
type Unit = { name: string; files: string[] };

/** The output of one unit's check, both streams as they came, and whether the tool took the unit. */
type Checked = { output: Buffer; ok: boolean };

/** What a check process sends back for the unit at `index`. */
type Answer = { index: number; output: string; ok: boolean };

const pddKit = join(import.meta.dirname, "..", "..", "bin", "pdd-kit.mjs");
const core = new URL("../../packages/core/", import.meta.url);

/** `pdd-kit tool backend`'s arguments for `unit`. The tool reads a word that starts with - as an option, and takes no --, so such a path goes by ./ instead. */
function toolArguments(unit: Unit): string[] {
  return ["--backend", "lemmascript", "--name", unit.name, ...unit.files.map(file => (file.startsWith("-") ? `./${file}` : file))];
}

/** The first line of a unit's output: its name and files. */
const heading = (unit: Unit) => `${unit.name}: ${unit.files.join(" ")}\n`;

/** Runs `pdd-kit tool backend` on one unit in a process of its own, in `cwd`, keeping what it prints for the caller to show. */
function checkUnit(unit: Unit, cwd: string): Promise<Checked> {
  return new Promise(resolve => {
    const chunks: Buffer[] = [Buffer.from(heading(unit))];
    const child = spawn(process.execPath, [pddKit, "tool", "backend", ...toolArguments(unit)], { cwd, stdio: ["ignore", "pipe", "pipe"] });
    child.stdout.on("data", (chunk: Buffer) => chunks.push(chunk));
    child.stderr.on("data", (chunk: Buffer) => chunks.push(chunk));
    child.on("error", error => resolve({ output: Buffer.concat([...chunks, Buffer.from(`${error.message}\n`)]), ok: false }));
    child.on("close", code => resolve({ output: Buffer.concat(chunks), ok: code === 0 }));
  });
}

/** Checks `units` in `cwd` with one `pdd-kit tool backend` process per unit, `atOnce` of them at a time, as a person runs the tool: each unit's result, in the units' order. */
export function checkApart(units: readonly Unit[], cwd: string, atOnce: number): Promise<Checked>[] {
  const checked = units.map(() => Promise.withResolvers<Checked>());
  let next = 0;
  const worker = async () => {
    while (next < units.length) {
      const index = next++;
      checked[index]!.resolve(await checkUnit(units[index]!, cwd));
    }
  };
  for (let started = 0; started < Math.min(units.length, atOnce); started++) void worker();
  return checked.map(entry => entry.promise);
}

/**
 * How many check processes `checkTogether` starts, and how many units each checks at once, on a machine with `cores`:
 * every core but one busy, in about one process per four, since a process's checks share one program and run one at a
 * time between lsc's runs.
 */
export function checkShape(cores: number): { processes: number; each: number } {
  const slots = Math.max(1, cores - 1);
  const processes = Math.ceil(slots / 4);
  return { processes, each: Math.ceil(slots / processes) };
}

/**
 * Checks `units` in `cwd` in `shape.processes` processes, each running `pdd-kit tool backend` in itself on `shape.each`
 * units at once, with one lsc program per tsconfig.json for all of them (`withSharedLscPrograms`): the verdicts of
 * `checkApart`, without loading the whole program again for every check. A process gets its first units once it says
 * it is ready, and its next one each time it answers; a unit whose process ends before it answers, or fails to start or
 * to be sent to, is refused, with why. Each unit's result, in the units' order.
 */
export function checkTogether(units: readonly Unit[], cwd: string, shape: { processes: number; each: number }): Promise<Checked>[] {
  const checked = units.map(() => Promise.withResolvers<Checked>());
  let next = 0;
  let running = 0;
  const lost = (index: number, why: string) => checked[index]!.resolve({ output: Buffer.from(`${heading(units[index]!)}${why}\n`), ok: false });
  for (let started = 0; started < Math.min(units.length, shape.processes); started++) {
    const child = fork(import.meta.filename, ["--check-units"], { cwd, execArgv: [], stdio: ["ignore", "inherit", "inherit", "ipc"] });
    running++;
    const pending = new Set<number>();
    let ended = false;
    /** The process is done with: what it was given and hasn't answered is refused with `why`, once. */
    const end = (why: string) => {
      if (ended) return;
      ended = true;
      running--;
      for (const index of pending) lost(index, why);
      pending.clear();
      if (running === 0) while (next < units.length) lost(next++, "No process was left to check it.");
    };
    const give = () => {
      if (next >= units.length) return false;
      const index = next++;
      pending.add(index);
      child.send({ index, unit: units[index] });
      return true;
    };
    child.on("message", (message: Answer | "ready") => {
      if (ended) return;
      if (message === "ready") {
        for (let given = 0; given < shape.each && give(); given++);
        if (pending.size === 0) child.disconnect();
        return;
      }
      const { index, output, ok } = message;
      pending.delete(index);
      checked[index]!.resolve({ output: Buffer.from(output), ok });
      if (!give() && pending.size === 0 && child.connected) child.disconnect();
    });
    // A process that can't start, or can't be sent a unit, reports an error, and may never exit: it is done with, as
    // one that ends is, and stopped if it runs.
    child.on("error", error => {
      end(`The process that checked it failed: ${error.message}`);
      if (child.exitCode === null && child.signalCode === null) child.kill();
    });
    child.on("exit", (code, signal) => end(`The process that checked it ended (${signal ?? `exit ${code}`}) before it answered.`));
  }
  if (running === 0) while (next < units.length) lost(next++, "No process was left to check it.");
  return checked.map(entry => entry.promise);
}

/**
 * A check process of `checkTogether`: it loads pdd-kit as bin/pdd-kit.mjs does, says it is ready, then answers each
 * unit it is sent with `pdd-kit tool backend`'s output and verdict, every check sharing one lsc program per
 * tsconfig.json, until its parent disconnects.
 */
async function answerUnits(): Promise<number> {
  await import(new URL("bin/load-typescript.mjs", core).href);
  const { searchPathOnly } = await import(new URL("src/program-launch.ts", core).href) as { searchPathOnly(): void };
  searchPathOnly();
  const { runTool } = await import(new URL("src/backends/tool-cli.ts", core).href) as typeof import("../../packages/core/src/backends/tool-cli.ts");
  const { withSharedLscPrograms } = await import(new URL("src/backends/lemmascript/mutations.ts", core).href) as typeof import("../../packages/core/src/backends/lemmascript/mutations.ts");
  await withSharedLscPrograms(() => new Promise<void>(done => {
    process.on("message", AsyncResource.bind(async ({ index, unit }: { index: number; unit: Unit }) => {
      const chunks = [heading(unit)];
      let ok = false;
      try {
        ok = await runTool("backend", undefined, toolArguments(unit), { out: text => chunks.push(text), err: text => chunks.push(text) }) === 0;
      } catch (error) {
        chunks.push(`${error instanceof Error ? error.stack ?? error.message : String(error)}\n`);
      }
      process.send!({ index, output: chunks.join(""), ok } satisfies Answer);
    }));
    process.once("disconnect", done);
    process.send!("ready");
  }));
  return 0;
}

/**
 * Runs `pdd-kit tool backend --backend lemmascript` on each committed unit in git's index, from this checkout's
 * pdd-kit, and fails when one is refused, as a person who runs it locally sees it. A listing git can't give fails too;
 * an index with no units passes. The checks share the machine as `checkShape` says, and each unit's output prints
 * whole, in the units' order.
 *
 *   node .github/scripts/unit-backends.ts
 */
async function main(): Promise<number> {
  const files = execFileSync("git", ["ls-files", "-z"], { encoding: "utf8", maxBuffer: 64 * 1024 * 1024 }).split("\0").filter(Boolean);
  const { units, unmatched } = committedUnits({ files, read: path => readFileSync(path, "utf8") });
  if (unmatched.length > 0) {
    console.error(`No one tracked TypeScript source is what lsc gen names these generated files by (its //@ lean-module name, else its file name without .ts), so their units can't be checked: ${unmatched.join(", ")}`);
    return 1;
  }
  if (units.length === 0) {
    console.log("No committed LemmaScript unit is in git's index.");
    return 0;
  }
  const checked = checkTogether(units, process.cwd(), checkShape(availableParallelism()));
  const refused: string[] = [];
  for (const [index, unit] of units.entries()) {
    const { output, ok } = await checked[index]!;
    process.stdout.write(output);
    if (!ok) refused.push(unit.name);
  }
  if (refused.length > 0) {
    console.error(`pdd-kit tool backend refused ${refused.length} of ${units.length} committed units: ${refused.join(", ")}`);
    return 1;
  }
  return 0;
}

if (import.meta.main) process.exitCode = process.argv.includes("--check-units") ? await answerUnits() : await main();
