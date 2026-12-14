const esc = "\x1b";
export const interruptKey = "\x03";

export type WatchAction = "up" | "down" | "open" | "page-up" | "page-down" | "close" | "interrupt" | "other";

/** The action of one complete key from the terminal, leaving ordinary text to the panel. */
export function watchAction(key: string): WatchAction {
  // Watch recognizes only the arrow, Enter and page sequences, q or Esc to close and Ctrl-C to interrupt
  //@ ensures \result === "up" <==> (key === esc + "[A" || key === esc + "OA")
  //@ ensures \result === "down" <==> (key === esc + "[B" || key === esc + "OB")
  //@ ensures \result === "open" <==> (key === "\r" || key === "\n" || key === esc + "OM")
  //@ ensures \result === "page-up" <==> key === esc + "[5~"
  //@ ensures \result === "page-down" <==> key === esc + "[6~"
  //@ ensures \result === "close" <==> (key === esc || key === "q")
  //@ ensures \result === "interrupt" <==> key === interruptKey
  if (key === "\x1b[A" || key === "\x1bOA") return "up";
  if (key === "\x1b[B" || key === "\x1bOB") return "down";
  if (key === "\r" || key === "\n" || key === "\x1bOM") return "open";
  if (key === "\x1b[5~") return "page-up";
  if (key === "\x1b[6~") return "page-down";
  if (key === esc || key === "q") return "close";
  if (key === interruptKey) return "interrupt";
  return "other";
}

/** The part of the watch refusal that names the non-terminal streams; empty means watch can open. */
export function missingTerminal(inputTTY: boolean, outputTTY: boolean): string {
  // Watch opens only with two terminals and names each missing side otherwise
  //@ ensures \result === "" <==> (inputTTY && outputTTY)
  //@ ensures \result === "input isn't one" <==> (!inputTTY && outputTTY)
  //@ ensures \result === "output isn't one" <==> (inputTTY && !outputTTY)
  //@ ensures \result === "input and output aren't terminals" <==> (!inputTTY && !outputTTY)
  if (inputTTY) return outputTTY ? "" : "output isn't one";
  return outputTTY ? "input isn't one" : "input and output aren't terminals";
}

/** The half-open slice of the original lines to show, with the first and last lines added separately if framed. */
export type ScreenWindow = { framed: boolean; start: number; end: number };

/** `count` includes both edges; `at` indexes the body between them, or is -1 when no pointer was found. */
export function screenWindow(count: number, rows: number, at: number): ScreenWindow {
  //@ requires count >= 0
  //@ requires at === -1 || (at >= 0 && at < count - 2)
  // Watch shows all lines that fit or just the prefix below three rows; otherwise it keeps both edges and scrolls only enough to show the pointer
  //@ ensures \result.framed <==> (count > rows && rows >= 3)
  //@ ensures 0 <= \result.start && \result.start <= \result.end && \result.end <= count
  //@ ensures \result.end - \result.start + (\result.framed ? 2 : 0) === (rows < 0 ? 0 : rows < count ? rows : count)
  //@ ensures !\result.framed ==> \result.start === 0
  //@ ensures \result.framed ==> \result.start >= 1 && \result.end < count && \result.end - \result.start === rows - 2
  //@ ensures \result.framed && at < rows - 2 ==> \result.start === 1
  //@ ensures \result.framed && at >= rows - 2 ==> \result.end === at + 2
  //@ ensures at >= 0 ==> ((\result.start <= at + 1 && at + 1 < \result.end) <==> (rows >= 3 || at + 1 < rows))
  if (count <= rows) return { framed: false, start: 0, end: count };
  if (rows < 3) return { framed: false, start: 0, end: rows < 0 ? 0 : rows };
  const room = rows - 2;
  const start = at < room ? 1 : at - room + 2;
  return { framed: true, start: start, end: start + room };
}

/** A picker supplies the target identifier it displayed; a plain numbered open has no expectation. */
export function currentSelection(hasExpected: boolean, expected: string, actual: string): boolean {
  // Opening a numbered row with an expected target requires the current target to match it
  //@ ensures \result <==> (!hasExpected || expected === actual)
  return !hasExpected || expected === actual;
}

// lsc doesn't carry esc and interruptKey into imports of watchAction's contract, so its spots live here.

// pdd_spot: Alt-q is a single token, not a request to close.
//@ ensures \result === "other"
export function spotAltQ(): WatchAction {
  return watchAction("\x1bq");
}

// pdd_spot: Ctrl-C interrupts rather than going back from a preview.
//@ ensures \result === "interrupt"
export function spotInterrupt(): WatchAction {
  return watchAction("\x03");
}
