/**
 * Whole numbers below `below` from a fixed seed (mulberry32), so every run of a test draws the same inputs and a failure
 * names one that can be run again. Each draw scales all 32 bits of the output into the bound. A linear congruential
 * generator with a power-of-two modulus repeats its low bits on short cycles, so `% n` of it never draws some values.
 */
export function seeded(seed: number): (below: number) => number {
  let state = seed >>> 0;
  return (below: number) => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), state | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return Math.floor((((t ^ (t >>> 14)) >>> 0) / 4294967296) * below);
  };
}
