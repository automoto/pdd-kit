import { maxSkip } from "../../src/tools/ast-grep-paging.ts";

/** `count` seeded sample doubles, of each kind a caller can pass: whole and fractional, negative, at the maximum and past it, past 2^53, and NaN and ±Infinity. */
export function doubles(count: number): number[] {
  let state = 0x9e3779b9;
  const next = () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), state | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const edges = [0, -0, 0.5, -0.5, 1, maxSkip, maxSkip - 0.5, maxSkip + 0.5, maxSkip + 1, 2 ** 53 - 1, 2 ** 53, 2 ** 53 + 1, 1e300, -1e300, Number.MIN_VALUE, Number.NaN, Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY];
  const kinds = [
    () => Math.floor(next() * (maxSkip + 1)),
    () => next() * maxSkip,
    () => maxSkip + Math.floor(next() * 1000) - 500 + (next() < 0.5 ? 0 : 0.5),
    () => -Math.floor(next() * 1e6) - next(),
    () => 2 ** 53 * (1 + next()),
    () => 10 ** Math.floor(next() * 309),
  ];
  return [...edges, ...Array.from({ length: count - edges.length }, () => kinds[Math.floor(next() * kinds.length)]!())];
}
