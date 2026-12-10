//@ requires lo <= hi
//@ ensures \result > hi
export function clampAbove(x: number, lo: number, hi: number): number {
  return x < lo ? lo : x > hi ? hi : x;
}
