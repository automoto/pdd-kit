//@ requires lo <= hi
//@ ensures \result >= lo
export function clamp(x: number, lo: number, hi: number): number {
  return x < lo ? lo : x > hi ? hi : x;
}
