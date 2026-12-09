import assert from "node:assert/strict";

/**
 * The CPU milliseconds `run` takes: the least of three samples, each of as many runs as last 10 ms between them. On
 * Windows the process's CPU time counts in steps of about 15.6 ms, so a sample that short reads 0 there; it takes the
 * wall time instead.
 */
export function cpuMilliseconds(run: () => unknown): number {
  let runs = 1;
  for (;;) {
    const started = performance.now();
    for (let index = 0; index < runs; index++) run();
    if (performance.now() - started >= 10 || runs >= 4096) break;
    runs *= 2;
  }
  let least = Infinity;
  for (let sample = 0; sample < 3; sample++) {
    const before = process.cpuUsage();
    const started = performance.now();
    for (let index = 0; index < runs; index++) run();
    const used = process.cpuUsage(before);
    const milliseconds = process.platform === "win32" ? performance.now() - started : (used.user + used.system) / 1_000;
    least = Math.min(least, milliseconds / runs);
  }
  return least;
}

/** Work at one size, for assertLinearTime: what its message calls the size, and the work. */
export type Sized = { size: string; run: () => unknown };

/** How many times a linear reading's growth a reading may take: one that takes as many times longer as it reads more is linear. */
const slack = 5;

/**
 * Asserts that `small` and `large`, the same work on inputs far apart, of which `large` reads `ratio` times as much, take
 * time that grows linearly with what they read: `large` takes at most 5 times `ratio` as long as `small`, or 5 times the
 * growth of `baseline`, work V8 itself does on the two (keeping as many objects), where that is larger. A quadratic
 * reading takes `ratio` times as long as a linear one, so with `ratio` 100 or more it fails 20 times over, while a
 * linear one has room for a busy runner. Two sizes one tenfold step apart, allowed 12 and 15 times as long, failed on
 * CI's 2-vCPU runners, which took linear readings up to 16.5 and 18.7 times as long. Each time is the least seen over up
 * to three rounds: noise only adds time, and a quadratic reading fails every round. A tenth of a millisecond more is the
 * timer's own share.
 * Returns `large`'s time, for a bound of the test's own.
 */
export function assertLinearTime(name: string, small: Sized, large: Sized, ratio: number, baseline?: { small: () => unknown; large: () => unknown }): number {
  let [shortest, longest, baseShortest, baseLongest, allowed] = [Infinity, Infinity, Infinity, Infinity, 0];
  for (let round = 0; round < 3; round++) {
    shortest = Math.min(shortest, cpuMilliseconds(small.run));
    longest = Math.min(longest, cpuMilliseconds(large.run));
    if (baseline) {
      baseShortest = Math.min(baseShortest, cpuMilliseconds(baseline.small));
      baseLongest = Math.min(baseLongest, cpuMilliseconds(baseline.large));
    }
    allowed = slack * Math.max(ratio, baseline ? baseLongest / baseShortest : 0);
    if (longest <= allowed * shortest + 0.1) break;
  }
  assert.ok(longest <= allowed * shortest + 0.1,
    `${name} took ${shortest.toFixed(3)} ms at ${small.size} and ${longest.toFixed(3)} ms at ${large.size}, more than ${allowed.toFixed(0)} times as long`);
  return longest;
}
