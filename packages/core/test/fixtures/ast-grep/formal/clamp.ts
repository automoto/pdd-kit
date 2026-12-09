//@ requires lo <= hi
//@ ensures lo <= \result && \result <= hi
export function clamp(x: number, lo: number, hi: number): number {
  return Math.min(hi, Math.max(lo, x));
}
