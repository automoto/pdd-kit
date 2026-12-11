/**
 * The plain words pdd-kit says a command's result in, on plain values: what of its output was cut, and why it failed.
 * The caller reads the result, trims the stderr and spells the numbers, and asks these rules.
 */

/**
 * What of a command's output was cut, in plain words, or `""` when all of it was kept: its stdout when that was cut
 * (`stdoutCut`), then its stderr, of which only the last `stderrKept` characters were kept, when that was (`stderrCut`).
 */
export function truncationNote(stdoutCut: boolean, stderrCut: boolean, stderrKept: number): string {
  // A command's note on its cut output names its stdout and then its stderr, each only when it was cut, and is empty only when neither was
  //@ ensures \result === (stdoutCut && stderrCut ? "its stdout was cut short and only the last " + stderrKept + " characters of its stderr were kept" : stdoutCut ? "its stdout was cut short" : stderrCut ? "only the last " + stderrKept + " characters of its stderr were kept" : "")
  if (stdoutCut && stderrCut) return `its stdout was cut short and only the last ${stderrKept} characters of its stderr were kept`;
  if (stdoutCut) return "its stdout was cut short";
  if (stderrCut) return `only the last ${stderrKept} characters of its stderr were kept`;
  return "";
}

/**
 * What a failed command's stderr (`stderr`, trimmed) shows: nothing when it is empty, else its last 500 characters,
 * after a note saying so when it had more or was cut before (`stderrCut`).
 */
export function stderrExcerpt(stderr: string, stderrCut: boolean): string {
  // A failed command shows the last 500 characters of its stderr, and says it cut them when the stderr was longer or already cut
  //@ ensures \result === (stderr === "" ? "" : stderr.length > 500 ? " (stderr cut to its last 500 characters): " + stderr.slice(stderr.length - 500, stderr.length) : stderrCut ? " (stderr cut to its last " + stderr.length + " characters): " + stderr : ": " + stderr)
  if (stderr === "") return "";
  if (stderr.length > 500) return ` (stderr cut to its last 500 characters): ${stderr.slice(stderr.length - 500, stderr.length)}`;
  if (stderrCut) return ` (stderr cut to its last ${stderr.length} characters): ${stderr}`;
  return `: ${stderr}`;
}

/**
 * The plain reason a command failed, or `""` when it exited 0 with all its output kept: that it couldn't start
 * (`error`, its reason, empty when it started), timed out (`timedOut`, after `timeoutText` ms, with what it left running,
 * `leftRunning`), exited otherwise than 0 (`failed`, with `exitText`, its code or "by signal", and the stderr's excerpt
 * `excerpt`), or printed more than is kept (`stdoutCut`).
 */
export function processFailure(error: string, timedOut: boolean, timeoutText: string, leftRunning: string, failed: boolean, exitText: string, excerpt: string, stdoutCut: boolean): string {
  // A command's failure is the first that holds of a start error, a timeout, an exit other than 0 and cut stdout, and there is none only when none holds
  //@ ensures \result === (error !== "" ? "could not start: " + error : timedOut ? (leftRunning === "" ? "timed out after " + timeoutText + " ms" : "timed out after " + timeoutText + " ms, and " + leftRunning) : failed ? "exited " + exitText + excerpt : stdoutCut ? "printed more output than is kept, so its output was cut short" : "")
  if (error !== "") return `could not start: ${error}`;
  if (timedOut) return leftRunning === "" ? `timed out after ${timeoutText} ms` : `timed out after ${timeoutText} ms, and ${leftRunning}`;
  if (failed) return `exited ${exitText}${excerpt}`;
  if (stdoutCut) return "printed more output than is kept, so its output was cut short";
  return "";
}
