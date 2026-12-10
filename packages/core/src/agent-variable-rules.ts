/**
 * The agent variable rules: which variables the plugins' launchers read, and which value they take. The generator
 * (`scripts/sync-skill-copies.ts`) lists each plugin's variable once, in the plugins' order, through `distinctNames`,
 * and writes the list into every plugin's `agent-variables.mjs`. `firstSet` is the reference rule for the value: the
 * first of those variables set to a non-empty value, else a fallback. Both are proved with LemmaScript.
 *
 * The launchers (`pdd-kit.mjs` for its project folder, falling back to the folder it runs in, and `session-env.mjs`
 * for its hook file) are plain JavaScript copies that run without this package, so they keep the rule inline and the
 * proof doesn't cover them. `tests/plugins.test.ts` runs them under combinations of their variables and checks they
 * agree with `firstSet` at run time.
 */

/** `names`' first `n` entries, each name kept at its first place only. */
//@ pure
export function firstPlaces(names: string[], n: number): string[] {
  //@ type n nat
  //@ requires n <= names.length
  //@ decreases n
  if (n === 0) return [];
  const before = firstPlaces(names, n - 1);
  const name = names[n - 1]!;
  if (before.includes(name)) return before;
  return before.concat([name]);
}

/** Each of `names` once, at its first place, in their order: the variable list the generator writes. */
export function distinctNames(names: string[]): string[] {
  //@ type k nat
  // The generator lists each plugin's variable once, in the plugins' order
  //@ ensures \result === firstPlaces(names, names.length)
  // Note: the list holds each name once, and every name it was given.
  //@ ensures forall(i: nat, forall(j: nat, i < j && j < \result.length ==> \result[i] !== \result[j]))
  //@ ensures forall(k: nat, k < names.length ==> \result.includes(names[k]))
  let out: string[] = [];
  let k = 0;
  while (k < names.length) {
    //@ invariant k <= names.length
    //@ invariant out === firstPlaces(names, k)
    //@ decreases names.length - k
    const name = names[k]!;
    if (!out.includes(name)) out = out.concat([name]);
    k = k + 1;
  }
  return out;
}

/** The first of `values` that isn't empty, or `fallback` when every one is: the reference rule the launchers follow. */
export function firstSet(values: string[], fallback: string): string {
  //@ type k nat
  // The reference rule takes the first agent variable set to a non-empty value, in the list's order, and the fallback when none is
  //@ ensures forall(k: nat, k < values.length && values[k] !== "" && forall(j: nat, j < k ==> values[j] === "") ==> \result === values[k])
  //@ ensures forall(j: nat, j < values.length ==> values[j] === "") ==> \result === fallback
  let k = 0;
  while (k < values.length && values[k]! === "") {
    //@ invariant k <= values.length
    //@ invariant forall(j: nat, j < k ==> values[j] === "")
    //@ decreases values.length - k
    k = k + 1;
  }
  if (k < values.length) return values[k]!;
  return fallback;
}

// The spot functions: exact answers, each proved from the contracts above alone, and each run by agent-variable-rules.test.ts.
// They sit here, beside firstPlaces, which distinctNames' contract names: lsc writes an imported function's contract into
// another module without its module's helpers, so a spot in agent-variable-rules.test.ts can't build.

// pdd_spot: two plugins' project-folder variables stay in the plugins' order.
//@ ensures \result === "CLAUDE_PROJECT_DIR,COPILOT_SESSION_CWD"
export function spotDistinctKeepsOrder(): string {
  const names = distinctNames(["CLAUDE_PROJECT_DIR", "COPILOT_SESSION_CWD"]);
  return names.join(",");
}

// pdd_spot: two plugins that share their env-file variable list it once.
//@ ensures \result === "CLAUDE_ENV_FILE"
export function spotDistinctSharedOnce(): string {
  const names = distinctNames(["CLAUDE_ENV_FILE", "CLAUDE_ENV_FILE"]);
  return names.join(",");
}

// pdd_spot: a name that comes back keeps its first place, and the names after it keep theirs.
//@ ensures \result === "A,B,C"
export function spotDistinctFirstPlace(): string {
  const names = distinctNames(["A", "B", "A", "C"]);
  return names.join(",");
}

// pdd_spot: no plugin names a variable, so the list is empty.
//@ ensures \result === 0
export function spotDistinctNone(): number {
  const names = distinctNames([]);
  return names.length;
}

// pdd_spot: an empty variable is skipped for the next one that is set.
//@ ensures \result === "/work/project"
export function spotFirstSetSkipsEmpty(): string {
  return firstSet(["", "/work/project"], "/elsewhere");
}

// pdd_spot: when two variables are set, the first in the list wins.
//@ ensures \result === "/a"
export function spotFirstSetFirstWins(): string {
  return firstSet(["/a", "/b"], "/elsewhere");
}

// pdd_spot: when every variable is empty, the launcher takes its fallback.
//@ ensures \result === "/elsewhere"
export function spotFirstSetFallback(): string {
  return firstSet(["", ""], "/elsewhere");
}

// pdd_spot: with no variables at all, the launcher takes its fallback.
//@ ensures \result === "/elsewhere"
export function spotFirstSetNoVariables(): string {
  return firstSet([], "/elsewhere");
}
