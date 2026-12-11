#!/usr/bin/env node
import { spawn, spawnSync } from "node:child_process";
import { availableParallelism } from "node:os";
import { readdirSync, readFileSync, rmSync } from "node:fs";
import { resolve } from "node:path";
import { parseArgs } from "node:util";

import { missingSources, readyModules } from "../../packages/core/src/fstar-lib-rules.ts";

/**
 * Checks every *.fst and *.fsti of one F* library folder into its cache folder, as a Makefile that runs
 * `fstar.exe <flags> <file>` per module after `fstar.exe <flags> --dep full` would, but without make (Git Bash has none):
 *
 *   node check-fstar-lib.mjs --fstar <fstar.exe> --library <folder> --already-cached <modules>
 *                            [--cache-dir _cache] [--include <folder>]... [--jobs <n>]
 *
 * Every F* run gets, in this order: one `--include <folder>` per --include, then `--cache_checked_modules --cache_dir
 * <cache-dir> --already_cached <modules> --include <cache-dir>`, and runs in the library folder. The order of the
 * modules comes from F*'s own `--dep full`; up to --jobs (default: the machine's parallelism) run at once. It stops at
 * the first module F* fails on, printing F*'s output, and leaves no .depend behind. Which files F* gave no rule for, and
 * which modules can be checked next, are packages/core/src/fstar-lib-rules.ts's proved rules: a module is checked only
 * once every module of the library it needs is, each module once, and a cycle leaves modules no rule makes ready, which
 * stops the check.
 */
const { values } = parseArgs({
  options: {
    fstar: { type: "string" },
    library: { type: "string" },
    "already-cached": { type: "string" },
    "cache-dir": { type: "string", default: "_cache" },
    include: { type: "string", multiple: true, default: [] },
    jobs: { type: "string" },
  },
});
if (!values.fstar || !values.library || !values["already-cached"]) {
  process.stderr.write("usage: node check-fstar-lib.mjs --fstar <fstar.exe> --library <folder> --already-cached <modules> [--cache-dir _cache] [--include <folder>]... [--jobs <n>]\n");
  process.exit(2);
}
const fstar = resolve(values.fstar);
const library = resolve(values.library);
const cache = values["cache-dir"];
const jobs = Number(values.jobs || availableParallelism());
const flags = [...values.include.flatMap(folder => ["--include", resolve(folder)]), "--cache_checked_modules", "--cache_dir", cache, "--already_cached", values["already-cached"], "--include", cache];
const sources = readdirSync(library).filter(name => /\.fsti?$/.test(name)).sort();
if (!sources.length) {
  process.stderr.write(`${library} has no .fst or .fsti file\n`);
  process.exit(1);
}

const dep = spawnSync(fstar, [...flags, "--dep", "full", ...sources, "--output_deps_to", ".depend"], { cwd: library, encoding: "utf8" });
if (dep.status !== 0) {
  process.stderr.write(`${dep.stdout}${dep.stderr}F* --dep full exited ${dep.status}\n`);
  process.exit(1);
}
const prefix = `${cache.replace(/\\/g, "/").replace(/\/$/, "")}/`;
const rules = new Map();
for (const block of readFileSync(resolve(library, ".depend"), "utf8").split(/\n\s*\n/)) {
  const parts = block.replace(/\\\r?\n/g, " ").split(/\s+/).filter(Boolean);
  const target = parts[0]?.endsWith(".checked:") ? parts[0].slice(0, -1) : undefined;
  if (!target?.startsWith(prefix)) continue;
  const source = parts.slice(1).find(part => sources.includes(part));
  if (!source) continue;
  rules.set(target, { source, needs: parts.slice(1).filter(part => part.startsWith(prefix) && part !== target) });
}
rmSync(resolve(library, ".depend"));
const missing = missingSources(sources, [...rules.values()].map(rule => rule.source));
if (missing.length) {
  process.stderr.write(`F* --dep full gave no rule for ${missing.join(", ")}\n`);
  process.exit(1);
}

// The modules by number, in the order F* listed them, and each need one of them has on another as a pair of numbers. A
// need on a module outside the library, which F* finds already checked, is none.
const targets = [...rules.keys()];
const numbers = new Map(targets.map((target, number) => [target, number]));
const needFrom = [];
const needTo = [];
for (const [number, target] of targets.entries()) {
  for (const need of rules.get(target).needs) {
    if (numbers.has(need)) {
      needFrom.push(number);
      needTo.push(numbers.get(need));
    }
  }
}
const done = new Set();
const running = new Set();
let failed = false;
const ready = () => readyModules(targets, needFrom, needTo, targets.map(target => done.has(target)), targets.map(target => running.has(target))).map(number => targets[number]);
await new Promise(finish => {
  const next = () => {
    if (failed) { if (!running.size) finish(); return; }
    if (done.size === rules.size) { finish(); return; }
    for (const target of ready()) {
      if (running.size >= jobs) break;
      running.add(target);
      const { source } = rules.get(target);
      const started = Date.now();
      const child = spawn(fstar, [...flags, source], { cwd: library, stdio: ["ignore", "pipe", "pipe"] });
      let output = "";
      child.stdout.on("data", chunk => { output += chunk; });
      child.stderr.on("data", chunk => { output += chunk; });
      child.on("close", code => {
        running.delete(target);
        if (code === 0) {
          done.add(target);
          process.stdout.write(`checked ${source} in ${((Date.now() - started) / 1000).toFixed(1)} s\n`);
        } else {
          failed = true;
          process.stderr.write(`${output}F* exited ${code} on ${source}\n`);
        }
        next();
      });
    }
    if (!running.size && !failed && done.size < rules.size) {
      process.stderr.write(`no module can be checked next; left: ${[...rules.keys()].filter(target => !done.has(target)).join(", ")}\n`);
      failed = true;
      finish();
    }
  };
  next();
});
if (failed) process.exit(1);
process.stdout.write(`checked ${done.size} modules of ${library}\n`);
