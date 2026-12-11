/**
 * The decisions scripts/tools/check-fstar-lib.mjs makes when it checks an F* library's modules in dependency order: which
 * of the library's files F* gave no rule for, and which modules can be checked next. The script reads F*'s `--dep full`
 * output and runs `fstar.exe`, both trusted; it numbers the library's modules in the order F* listed them, and passes
 * each module's needs on other modules of the library as two lists of the same length, one entry a need: `needFrom[e]`
 * needs `needTo[e]`. A need on a module outside the library, one F* finds already checked, is no entry. Which modules
 * are checked, and which are being checked, are flags by module number.
 *
 * Value domain: any strings; module numbers are natural numbers below the number of modules, as the script makes them.
 */

/** Whether module `x` is marked in `flags`, by its number; a number outside them is not. */
//@ pure
export function marked(flags: boolean[], x: number): boolean {
  // Note: the rule itself, so the contracts that call it can be read.
  //@ ensures \result <==> (0 <= x && x < flags.length && flags[x])
  return 0 <= x && x < flags.length && flags[x]!;
}

/**
 * Whether module `module` has every need it has on the library checked: each `e` with `needFrom[e]` the module has
 * `needTo[e]` marked in `done`.
 */
export function needsDone(module: number, needFrom: number[], needTo: number[], done: boolean[]): boolean {
  //@ type e nat
  // Note: the rule itself, so the contracts that call it can be read.
  //@ ensures \result <==> forall(k: nat, k < needFrom.length && k < needTo.length && needFrom[k] === module ==> marked(done, needTo[k]))
  let met = true;
  let e = 0;
  while (met && e < needFrom.length && e < needTo.length) {
    //@ invariant met ==> forall(k: nat, k < e && k < needFrom.length && k < needTo.length && needFrom[k] === module ==> marked(done, needTo[k]))
    //@ invariant !met ==> e >= 1 && e - 1 < needFrom.length && e - 1 < needTo.length && needFrom[e - 1] === module && !marked(done, needTo[e - 1])
    //@ decreases needFrom.length - e
    met = needFrom[e] !== module || marked(done, needTo[e]! - 0);
    e = e + 1;
  }
  return met;
}

/**
 * The modules of `modules`, by their number (their place in it), that can be checked next, in their order: each is
 * neither marked checked (`done`) nor marked being checked (`running`), and has every need it has on the library checked.
 */
export function readyModules(modules: string[], needFrom: number[], needTo: number[], done: boolean[], running: boolean[]): number[] {
  //@ type i nat
  // A module is checked only once every module of the library it needs is, and never again once it is checked or being checked
  //@ ensures forall(j: nat, j < \result.length ==> 0 <= \result[j] && \result[j] < modules.length && !marked(done, \result[j]) && !marked(running, \result[j]) && forall(k: nat, k < needFrom.length && k < needTo.length && needFrom[k] === \result[j] ==> marked(done, needTo[k])))
  // Every module that can be checked is offered, each once, in the order the modules are numbered
  //@ ensures forall(m: nat, m < modules.length && !marked(done, m) && !marked(running, m) && forall(k: nat, k < needFrom.length && k < needTo.length && needFrom[k] === m ==> marked(done, needTo[k])) ==> \result.includes(m))
  //@ ensures forall(j: nat, j + 1 < \result.length ==> \result[j] < \result[j + 1])
  // With none being checked and none ready, each module left needs a module left, so the modules left hold a cycle and the check stops
  //@ ensures \result.length === 0 && forall(m: nat, m < modules.length ==> !marked(running, m)) ==> forall(m: nat, m < modules.length && !marked(done, m) ==> exists(k: nat, k < needFrom.length && k < needTo.length && needFrom[k] === m && !marked(done, needTo[k])))
  const ready: number[] = [];
  let i = 0;
  while (i < modules.length) {
    //@ invariant i <= modules.length
    //@ invariant forall(j: nat, j < ready.length ==> 0 <= ready[j] && ready[j] < i && !marked(done, ready[j]) && !marked(running, ready[j]) && forall(k: nat, k < needFrom.length && k < needTo.length && needFrom[k] === ready[j] ==> marked(done, needTo[k])))
    //@ invariant forall(m: nat, m < i && !marked(done, m) && !marked(running, m) && forall(k: nat, k < needFrom.length && k < needTo.length && needFrom[k] === m ==> marked(done, needTo[k])) ==> ready.includes(m))
    //@ invariant forall(j: nat, j + 1 < ready.length ==> ready[j] < ready[j + 1])
    //@ decreases modules.length - i
    if (!marked(done, i) && !marked(running, i) && needsDone(i, needFrom, needTo, done)) ready.push(i);
    i = i + 1;
  }
  return ready;
}

/** The files of `sources`, in their order, that none of `ruled`, the files F* gave a rule for, is. */
export function missingSources(sources: string[], ruled: string[]): string[] {
  //@ type i nat
  // A library file F* gave no rule for is refused, by name, and no file F* gave a rule for is
  //@ ensures forall(j: nat, j < \result.length ==> sources.includes(\result[j]) && !ruled.includes(\result[j]))
  //@ ensures forall(k: nat, k < sources.length && !ruled.includes(sources[k]) ==> \result.includes(sources[k]))
  //@ ensures \result.length <= sources.length
  const missing: string[] = [];
  let i = 0;
  while (i < sources.length) {
    //@ invariant i <= sources.length
    //@ invariant missing.length <= i
    //@ invariant forall(j: nat, j < missing.length ==> sources.includes(missing[j]) && !ruled.includes(missing[j]))
    //@ invariant forall(k: nat, k < i && !ruled.includes(sources[k]) ==> missing.includes(sources[k]))
    //@ decreases sources.length - i
    if (!ruled.includes(sources[i]!)) missing.push(sources[i]!);
    i = i + 1;
  }
  return missing;
}
