//@ requires lo <= hi
//@ ensures \result >= lo
//@ ensures \result <= hi
export function clampToRange(x: number, lo: number, hi: number): number {
  return x < lo ? lo : x > hi ? hi : x;
}
