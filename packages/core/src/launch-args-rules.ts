/**
 * How the door starts Git for Windows' sh with an `sh -c` script (`launchArgs` in program-launch.ts). The script goes
 * to sh in its environment, and sh's own command line holds `-c`, `scriptFromVariable`, a script of pdd-kit's own, and
 * then every argument that came after the script, each as it was given, in order. sh reads those arguments only as its
 * positional parameters: none of them, a path read from the environment among them, is ever text sh runs as code.
 */

/**
 * What sh runs in place of a script `launchArgs` passes in `PDD_KIT_SH_SCRIPT`: the script as a new sh's own `-c`
 * script, with this sh's `$0` and arguments, once the variable is unset, so it is never in the new sh's environment.
 * One MSYS2 program passes another its arguments whole, with no Windows command line between them.
 */
export const scriptFromVariable = 'set -- "$PDD_KIT_SH_SCRIPT" "$0" "$@"; unset PDD_KIT_SH_SCRIPT; exec /bin/sh -c "$@"';

/**
 * Whether a start hands its script to sh in the environment: on Windows (`windows`), to the sh pdd-kit selects
 * (`toSh`), with `-c` and a script as its first two arguments.
 */
export function scriptViaVariable(windows: boolean, toSh: boolean, args: string[]): boolean {
  //@ ensures \result <==> (windows && toSh && args.length >= 2 && args[0] === "-c")
  return windows && toSh && args.length >= 2 && args[0] === "-c";
}

/**
 * The arguments sh starts with once its script is in the environment: `-c` and `scriptFromVariable` in place of `-c`
 * and the script, and every argument after the script as it was, at the same place, so sh reads each as the same
 * positional parameter the script would have read.
 */
export function argsAfterScript(args: string[]): string[] {
  //@ type i nat
  //@ requires args.length >= 2
  //@ ensures \result.length === args.length
  //@ ensures \result[0] === "-c" && \result[1] === scriptFromVariable
  //@ ensures forall(k: nat, 2 <= k && k < args.length ==> \result[k] === args[k])
  const out: string[] = ["-c", scriptFromVariable];
  let i = 2;
  while (i < args.length) {
    //@ invariant 2 <= i && i <= args.length
    //@ invariant out.length === i
    //@ invariant out[0] === "-c" && out[1] === scriptFromVariable
    //@ invariant forall(k: nat, 2 <= k && k < i ==> out[k] === args[k])
    //@ decreases args.length - i
    out.push(args[i]!);
    i = i + 1;
  }
  return out;
}

// pdd_spot: on Windows, to the sh pdd-kit selects, a script goes in the environment.
//@ ensures \result === true
export function spotScriptViaVariable(): boolean {
  return scriptViaVariable(true, true, ["-c", "echo \"$1\"", "C:\\x"]);
}

// pdd_spot: a start that isn't on Windows keeps its script on the command line.
//@ ensures \result === false
export function spotKeptOffWindows(): boolean {
  return scriptViaVariable(false, true, ["-c", "echo \"$1\"", "/x"]);
}

// pdd_spot: a start of another program keeps its arguments.
//@ ensures \result === false
export function spotKeptForAnotherProgram(): boolean {
  return scriptViaVariable(true, false, ["-c", "echo", "x"]);
}

// pdd_spot: an sh run with no -c script keeps its arguments.
//@ ensures \result === false
export function spotKeptWithoutScript(): boolean {
  return scriptViaVariable(true, true, ["-l", "x"]);
}

// pdd_spot: a path the script takes, shell syntax in its name, stays the first positional parameter, as given.
//@ ensures \result === "C:\\Users\\x\\$(touch y);z"
export function spotPathStaysParameter(): string {
  const args = argsAfterScript(["-c", "cd \"$1\"", "C:\\Users\\x\\$(touch y);z"]);
  return args.length > 2 ? args[2]! : "";
}

// pdd_spot: sh's own command line holds pdd-kit's script, never the one it is handed.
//@ ensures \result === "set -- \"$PDD_KIT_SH_SCRIPT\" \"$0\" \"$@\"; unset PDD_KIT_SH_SCRIPT; exec /bin/sh -c \"$@\""
export function spotOwnScriptOnly(): string {
  const args = argsAfterScript(["-c", "rm -rf \"$1\"", "x"]);
  return args.length > 1 ? args[1]! : "";
}
