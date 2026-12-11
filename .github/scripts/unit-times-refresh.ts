import { execFileSync } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";

import { readUnitTimes, unitSeconds, unitTimesFile } from "./unit-shards.ts";

/**
 * Refreshes .github/scripts/lemmascript-unit-times.json from a finished `test` run in which every LemmaScript runner
 * proved its whole part, such as a push to main: each runner's units, as unit-shards.ts printed them in its log, and the
 * seconds its Lean steps took (regenerating, building and the trust gate), as the run's jobs report them. A runner's
 * seconds are shared among its units in proportion to their old seconds, so units that ran together keep their order
 * and the runners' measured totals become the file's. It reads the run and writes only the timings file.
 *
 *   node .github/scripts/unit-times-refresh.ts RUN_ID [OWNER/REPO]
 */

/** The steps of a LemmaScript runner whose time grows with its units' proofs. */
export const leanSteps = [/^Regenerate each committed \.def\.lean/, /^Build every committed unit's modules/, /^Run the committed \.github\/pdd-kit\/trust-gate\.mjs/];

/**
 * The generated files a LemmaScript runner's log says it proved: the list unit-shards.ts prints after its last
 * "Runner k of n proves" line, one indented path per line. Undefined when the log has no such line.
 */
export function provedFiles(log: string): string[] | undefined {
  const lines = log.split("\n").map(line => line.replace(/\x1b\[[0-9;]*m/g, "").replace(/^\d{4}-\d{2}-\d{2}T[\d:.]+Z /, "").replace(/\r$/, ""));
  const start = lines.findLastIndex(line => /^Runner \d+ of \d+ proves /.test(line));
  if (start < 0) return undefined;
  const files: string[] = [];
  for (const line of lines.slice(start + 1)) {
    const listed = /^ {2}(\S.*\.def\.lean)$/.exec(line);
    if (!listed) break;
    files.push(listed[1]!);
  }
  return files;
}

/** The unit a generated file names, as the timings file keys it: the TypeScript file beside it, or the file itself. */
export function unitKey(tracked: ReadonlySet<string>, file: string): string {
  const source = `${file.slice(0, -".def.lean".length)}.ts`;
  return tracked.has(source) ? source : file;
}

/**
 * New seconds by unit: each runner's `seconds` shared among its `units` in proportion to `old` (a unit with no old
 * seconds weighs the mean of the measured ones), each at least one second, rounded. Units no runner proved are left out,
 * as units that no longer exist.
 */
export function refreshedTimes(old: ReadonlyMap<string, number>, runners: readonly { units: readonly string[]; seconds: number }[]): Record<string, number> {
  const weight = unitSeconds(old);
  const times: Record<string, number> = {};
  for (const { units, seconds } of runners) {
    const total = units.reduce((sum, unit) => sum + weight(unit), 0);
    for (const unit of units) times[unit] = Math.max(1, Math.round(total === 0 ? seconds / units.length : (seconds * weight(unit)) / total));
  }
  return Object.fromEntries(Object.entries(times).sort(([left], [right]) => (left < right ? -1 : left > right ? 1 : 0)));
}

type Job = { id: number; name: string; conclusion: string | null; steps?: { name: string; started_at: string | null; completed_at: string | null }[] };

function gh(...args: string[]): string {
  return execFileSync("gh", args, { encoding: "utf8", maxBuffer: 256 * 1024 * 1024 });
}

function main(argv: readonly string[]): number {
  const [run, repository = "githubnext/pdd-kit"] = argv;
  if (!run || !/^\d+$/.test(run)) {
    console.error("usage: unit-times-refresh.ts RUN_ID [OWNER/REPO]");
    return 2;
  }
  const jobs = (JSON.parse(gh("api", "--paginate", "--slurp", `repos/${repository}/actions/runs/${run}/jobs?per_page=100&filter=latest`)) as { jobs: Job[] }[]).flatMap(page => page.jobs);
  const runners = jobs.filter(job => /^proofs \(LemmaScript, \d+\/\d+\)$/.test(job.name));
  if (runners.length === 0) throw new Error(`run ${run} has no LemmaScript runner`);
  const failed = runners.filter(job => job.conclusion !== "success");
  if (failed.length > 0) throw new Error(`run ${run}'s LemmaScript runners didn't all pass: ${failed.map(job => job.name).join(", ")}`);
  const tracked = new Set(execFileSync("git", ["ls-files", "-z"], { encoding: "utf8", maxBuffer: 64 * 1024 * 1024 }).split("\0").filter(Boolean));
  const parts = runners.map(job => {
    const files = provedFiles(gh("api", "--allow-escape-sequences", `repos/${repository}/actions/jobs/${job.id}/logs`));
    if (files === undefined) throw new Error(`${job.name}'s log says nothing of the units it proved`);
    const steps = (job.steps ?? []).filter(step => leanSteps.some(pattern => pattern.test(step.name)) && step.started_at && step.completed_at);
    if (steps.length !== leanSteps.length) throw new Error(`${job.name} reports ${steps.length} of its ${leanSteps.length} Lean steps`);
    const seconds = steps.reduce((sum, step) => sum + (Date.parse(step.completed_at!) - Date.parse(step.started_at!)) / 1000, 0);
    return { name: job.name, units: [...new Set(files.map(file => unitKey(tracked, file)))], seconds };
  });
  const seen = new Map<string, string>();
  for (const part of parts) for (const unit of part.units) {
    if (seen.has(unit)) throw new Error(`${unit} was proved by both ${seen.get(unit)} and ${part.name}: the run didn't split its units`);
    seen.set(unit, part.name);
  }
  const times = refreshedTimes(readUnitTimes(readFileSync(unitTimesFile, "utf8")), parts);
  writeFileSync(unitTimesFile, `${JSON.stringify(times, null, 2)}\n`);
  for (const part of parts.toSorted((left, right) => right.seconds - left.seconds)) console.log(`${part.name}: ${Math.round(part.seconds)} s over ${part.units.length} units`);
  console.log(`Wrote ${Object.keys(times).length} units' seconds from run ${run} to ${unitTimesFile}.`);
  return 0;
}

if (import.meta.main) process.exitCode = main(process.argv.slice(2));
