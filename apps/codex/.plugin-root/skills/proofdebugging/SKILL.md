---
description: >
  Find why an F* or Pulse proof fails or broke after an edit and fix the cause: locate the failing
  goal, cut with assert and admit, factor lemmas, check the usual culprits (missing lemma or bound,
  sequence equality, ghost vs concrete, resource mismatch, loop without decreases, wrong symbol). Use
  before raising rlimits or blaming F*, and to shrink a suspected F* bug to a repro; slow or flaky
  queries go to smtprofiling.
license: Apache-2.0
metadata:
    upstream-repo: https://github.com/FStarLang/proof-copilot
    upstream-path: plugins/proof-copilot/skills/proofdebugging
    upstream-commit: c833a8cccf76fbffeaea0db18c65b4edd2ade0af
    pdd-kit-changes: Rewritten around the installed F* (no --split_queries; goals split by itself; one Pulse error per run), with Pulse causes and pdd-kit's no-weakening rule; description made pushier.
name: proofdebugging
---

# Debugging F* and Pulse proofs

A failing proof is almost always missing one fact in one place. The work is finding that place, naming the fact, and
supplying it at its source. Raising the rlimit, admitting, or weakening the spec only moves the problem.

## The loop

1. **Reproduce with one command** and keep it: the exact `fstar.exe` line with its `--include`s and cache (see
   `fstarverifier`). F\* often stops a Pulse module at its first failing `fn`, so after each fix rerun and expect the
   next error; don't assume the first list is complete.
2. **Locate the goal.** The error's range and its `Failed to prove:` line name the obligation. `fstar.exe --query_stats`
   prints one line per goal, so you can see which goal of which definition fails or crawls. Before you pass an option
   older advice names (`--split_queries`, `--detail_errors`), ask `fstar.exe --help` whether the installed F\* has it.
3. **Cut.** Put `assert (P);` (in Pulse, `assert (pure P);`) at successive points: the first that fails is where your
   knowledge and Z3's diverge. To confirm everything before a point is fine, put `admit ()` right after it, then move it
   earlier to bracket the failure. Split a conjunctive goal into one assert per conjunct to find the guilty part.
4. **Name the missing fact** and supply it at its source: a lemma call, a stronger loop invariant, a callee
   postcondition (see **Pulse**), a `decreases`, a fold. If it's a property of pure functions, prove it as a separate lemma
   in plain F\* and call it.
5. **Remove every `admit ()`** you added, then harden: default rlimit, and `--quake 5/5` (or `--z3refresh`) to check it
   passes every time.

## Usual causes

**Z3 doesn't know a library fact.** Call the lemma: `FStar.Math.Lemmas` for arithmetic (`pow2_plus`,
`lemma_mod_plus`, `lemma_div_mod` ...), `FStar.Seq.Properties` and `Seq.lemma_eq_intro` for sequences,
`FS.all_finite_set_facts_lemma ()` before finite-set reasoning. Search `$(fstar.exe --locate_lib)/ulib` before writing
your own.

**Sequence or set equality.** `s1 == s2` needs extensionality: assert `Seq.equal s1 s2` (or `Set.equal`) first.

**A missing bound.** A machine-integer add or an index fails because nothing bounds the operand at that point; for example, a
running sum needs a lemma that the partial sum is at most the total. Prove the bound as a lemma and call it right before
the operation.

**Quantifiers.** A `forall` is in scope but never used: give it a pattern (`{:pattern (f x)}`), or instantiate it by
calling a lemma at the term you need, or make the definition `[@@"opaque_to_smt"]` and `reveal_opaque` where needed.
Prefer `introduce forall x. P x with ...` over hoping Z3 finds an instantiation.

**Postcondition not well-formed.** `pure` facts in `requires` don't scope over `ensures`; an `ensures` that indexes with
a bound only the `requires` states fails to typecheck. Restate the bound in the `ensures`.

**Too much in the context.** A proof that works in a small file breaks in a big one: split the module, scope options
with `#push-options`/`#pop-options`, use `assert_spinoff P` to prove P in its own query, make unrelated definitions
opaque.

**A symbol from the wrong module.** The code looks right and fails anyway, often after copying between modules or
reordering `open`s. `fstar.exe --print_full_names --print_implicits` shows what each name resolved to.

## Pulse

- **Resource mismatch** (Error 228 `Cannot prove: <slprop>`): assert each slprop conjunct the step needs to find the
  missing one; check `fold`/`unfold` balance, `rewrite p as q` targets, and that nothing was consumed earlier. Name an
  existential's witness with `with w. assert (p w);` before passing it on.
- **Ghost leaking into code** (Error 76 `Expected a Total computation, but got Ghost`, also for a read or write in a
  branch on a ghost condition): an `if` or a computation depends on a `with` binder or an `erased` value. Branch on
  concrete values (a length parameter, a value you read) instead.
- **A loop without `decreases`** (Error 228 `Cannot compose computations in this divergent block`): a `while` in a total
  `fn` needs `decreases <measure>` after its invariants. Don't make the function divergent to silence it: that drops
  termination from what is proven.
- **A lemma that works in F\* but not in Pulse:** assert its exact precondition just before the call; check equalities are
  in the form it expects (`U64.v x = U64.v y` vs `x == y`); facts established inside one branch or loop body don't
  survive outside it.
- **Caller can't prove something about a callee's result:** callers see only the callee's contract (its `.fsti`, or for
  PAL the generated `Func_X.fsti`). Strengthen the callee's postcondition and reprove the callee; don't rebuild the fact
  in the caller.

## Before you blame the tool

"F\* can't" or "Pulse can't handle X" needs evidence: a minimal standalone file, checked with the installed `fstar.exe`,
that fails while the same reasoning in a simpler form succeeds. Look for the idiom in the Pulse library and its tests
under `$(fstar.exe --locate_lib)/pulse` first. Most "tool limits" turn out to be a wrong symbol, a missing fold, or a
fact that never entered scope. Real tool bugs exist (for PAL, `pal-proving`'s `references/stuck-proofs.md`; for F\*,
`pulse-c`'s `references/attacking.md`); report them with the repro and stop rather than building a workaround.

## Don'ts

- Don't raise the rlimit to make a failure go away; it hides the cause and makes the proof flaky. A proof that needs
  more than a small budget goes to `smtprofiling`.
- Don't accept "passes sometimes": measure with `--quake` and stabilize.
- Don't leave `admit ()`, `assume`, `assume_` or `assume val` "for now": extract the exact property into a named lemma
  and prove it. In pdd-kit the proof gate fails on any of them.
- Don't weaken a `requires`/`ensures`, a SPOT or a published spec to get a proof through. If the spec is wrong, say so
  and stop; that is a plan change, not a proof fix.
- For PAL (C) and palcs (C#), debug at the generated module, then carry the fix back into the annotations
  (`pal-proving` for C); never edit generated files.
