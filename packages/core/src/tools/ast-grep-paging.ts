/** The largest skip the native search takes: its offset is a u32, which a larger number would wrap round to page 1. */
export const maxSkip = 4294967295;

export function validSkip(value: number): boolean {
  // The skip rule refuses a skip above 4294967295 instead of wrapping it round to the first page
  //@ ensures value > 4294967295 ==> !\result
  //@ ensures value < 0 ==> !\result
  //@ ensures value >= 0 && value <= 4294967295 ==> \result
  return value >= 0 && value <= 4294967295;
}

export function nextPageSkip(skip: number, shown: number, total: number): number {
  // When more matches remain, the limit line names the skip that starts the next page: the skip used plus the matches shown
  //@ ensures \result === skip + shown
  return skip + shown;
}

//@ pure
export function decimal(value: number): string {
  return `${value}`;
}

export function limitLine(skip: number, shown: number, total: number): string {
  // When more matches remain, the limit line names the skip that starts the next page: the skip used plus the matches shown
  //@ ensures \result === "Result limit reached: matches " + decimal(skip + 1) + "-" + decimal(skip + shown) + " of " + decimal(total) + " shown. Page with skip: " + decimal(skip + shown) + ", or narrow paths."
  const next = nextPageSkip(skip, shown, total);
  return `Result limit reached: matches ${skip + 1}-${next} of ${total} shown. Page with skip: ${next}, or narrow paths.`;
}
