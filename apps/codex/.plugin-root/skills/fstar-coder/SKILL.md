---
description: >
  Write F* and Pulse code with its spec and proof: pure spec modules, .fsti interfaces callers can
  use, lemmas, Pulse fns with loop invariants and decreases, ghost state, arrays, Box and Vec,
  machine-integer bounds, code that extracts to C. Use when writing new F*/Pulse code or specs,
  including a Pulse rewrite of C; failing proofs go to proofdebugging.
license: Apache-2.0
metadata:
    upstream-repo: https://github.com/FStarLang/proof-copilot
    upstream-path: plugins/proof-copilot/agents/fstar-coder.md
    upstream-commit: c833a8cccf76fbffeaea0db18c65b4edd2ade0af
    pdd-kit-changes: Upstream's sub-agent as a skill, without its model/tools keys, install line or setup skills; Pulse idioms updated to the installed F* (loops need decreases); where F* code lives in a pdd-kit project; description made pushier.
name: fstar-coder
---

# Writing F* and Pulse

F\* is a proof-oriented language; Pulse is its separation-logic language for imperative code (`#lang-pulse`).
`fstar.exe` checks both. Write the specification first, then the code, then the proof, and keep every piece small
enough that Z3 proves it quickly.

## Ground truth is the installed F*

Pulse syntax and library names move between F\* releases, so copy idioms from the library you are checking against,
not from memory or old examples. `fstar.exe --locate_lib` prints the library root: `ulib/` is F\*'s standard library
(`FStar.Seq.Properties`, `FStar.Math.Lemmas`, `FStar.Classical` ...), and the Pulse library sources sit under
`pulse/` (`Pulse.Lib.Array`, `Pulse.Lib.Vec`, `Pulse.Lib.Box`, `Pulse.Lib.Reference`; `Pulse.Lib.InsertionSort` is a
compact example of current loop syntax). `rg` there before defining a type, writing a lemma or guessing a function
name. `fstar.exe --help` is the list of options it has. Use `fstarverifier` for the check command and error meanings.

## Workflow

1. **Spec.** Pure F\* functions over unbounded types (`nat`, `int`, `list`, `Seq.seq`) saying what the code computes.
2. **Interface.** The `.fsti` with full `requires`/`ensures` tying the implementation to the spec. Check it first.
3. **Implementation** with `admit ()` where proofs go, to check the structure typechecks.
4. **Proofs.** Remove admits one at a time, easiest first, adding lemmas as needed.
5. **Harden.** Default rlimit, no retries, `--quake` to confirm stability. Nothing assumed is left.

Done means every module checks from a clean cache and nothing is admitted or assumed. `Verified module` alone doesn't
show that (a Pulse `admit ()` passes silently): scan for escapes as `fstarverifier` describes.

## Specifications callers can use

- The postcondition states functional correctness against the pure spec (`U32.v r == Spec.sum s`), not just that the
  result is in range.
- It relates output to input: a sort's result is sorted *and* a permutation of the input; a table insert sets the key
  *and* leaves every other key alone.
- It is in the `.fsti`, in terms a caller has (spec functions, not implementation-internal predicates). An abstract
  predicate needs exported lemmas that let callers use it.
- `pure` facts in `requires` don't scope over `returns`/`ensures`. An `ensures` that indexes with a bound only the
  `requires` states fails to typecheck: restate the bound, or carry the value through a ghost parameter.
- Collections compare extensionally: `Seq.equal s1 s2`, `Set.equal`, then `==` follows.
- Check the spec before proving: a concrete client call with the expected answer must verify from the `.fsti` alone,
  and the same call with a wrong answer must fail (in pdd-kit, a SPOT). `specreview` has the full checklist.

## F* patterns

These F\* forms come up in most proofs:

```fstar
let rec my_lemma (x: t)
  : Lemma (requires pre x) (ensures post x) (decreases measure x)
  = ...                                         (* small; call it from the bigger proof *)

forall (x: t). {:pattern (f x)} P x            (* control instantiation with a pattern *)

[@@"opaque_to_smt"] let inv = ...              (* hide; reveal_opaque (`%inv) inv where needed *)

introduce forall (x: t). P x with proof_of_P_x;   (* instead of hoping Z3 finds the instance *)

calc (==) {
  a * (b + c);
  == { FStar.Math.Lemmas.distributivity_add_right a b c }
  a * b + a * c;
}
```

- Nonlinear arithmetic: give the steps with `FStar.Math.Lemmas` (or turn Z3's off for that definition, see
  `smtprofiling`).
- Hide special constants behind an interface (`val inf : nat` and `val inf_is_max : ...`) so Z3 can't unfold them.
- Keep modules small: a long file slows every later query. Put pure lemmas in their own module and call them from
  Pulse; Z3 often instantiates them more easily there.

## Pulse patterns (checked against the installed F*)

This small Pulse function checks with the installed F\*:

```fstar
module Max3
#lang-pulse
open Pulse.Lib.Pervasives

fn max3 (x y z: ref int) (#u #v #w: erased int)
  preserves x |-> u ** y |-> v ** z |-> w
  returns res: int
  ensures pure (res >= u /\ res >= v /\ res >= w)
{
  let xv = !x; let yv = !y; let zv = !z;
  if (xv >= yv && xv >= zv) { xv } else if (yv >= zv) { yv } else { zv }
}
```

**Loops.** A `while` inside a total `fn` needs a `decreases` measure. Without one, read the error the installed F\*
gives (such as `Cannot compose computations in this divergent block`) and add the measure:

```fstar
fn count (a: A.array U8.t) (len: SZ.t) (x: U8.t) (#p: perm) (#s: erased (Seq.seq U8.t))
  preserves A.pts_to a #p s
  requires pure (SZ.v len == Seq.length s)
  returns r: SZ.t
  ensures pure (SZ.v r == count_upto s x (Seq.length s))
{
  let mut i = 0sz;
  let mut n = 0sz;
  while (SZ.lt !i len)
    invariant exists* vi vn.
      pts_to i vi ** pts_to n vn ** A.pts_to a #p s **
      pure (SZ.v vi <= SZ.v len /\ SZ.v vn == count_upto s x (SZ.v vi))
    decreases (SZ.v len - SZ.v !i)
  {
    let vi = !i;
    count_upto_le s x (SZ.v vi);       (* n <= i < len, so n + 1 fits *)
    if (a.(vi) = x) { n := SZ.add !n 1sz };
    i := SZ.add vi 1sz;
  };
  !n
}
```

The invariant ties the loop's state to the spec at the current index; a lemma call supplies the bound an add needs.
The library also writes invariants as several `invariant` clauses with `live i` and `!i` inside them; either style
checks. A loop that can exit early carries a flag in its condition. Set it, then `break` (as `Pulse.Lib.InsertionSort`
does with `done := true; break`) or let the iteration end, in which case the measure must still drop. A `break` while
the loop condition still holds fails to verify.

**Ghost versus concrete.** Values bound by `with x. _` or of type `erased t` are ghost: they can appear in assertions
and specs but can't choose a branch or feed a read or write. Branch on concrete values (a length parameter, a value you
read from the array). `with w. assert (p w);` names an existential's witness so you can pass it to a lemma.

**Allocation.** `let mut x = v` and `let mut buf = [| 0ul; 64sz |]` live on the stack and are freed at scope exit.
`Box.alloc`/`Box.free` and `Vec.alloc`/`Vec.free` are the heap. Never `drop_` a live resource: that's a leak.

**Predicates.** `unfold (p args)` and `fold (p args)` (arguments included) open and close your own slprops; `rewrite p
as q` moves a resource across an equality already in scope.

**Machine integers.** Establish the bound before the operation (`assert (pure (SZ.fits (SZ.v x + 1)))`, or call the
lemma that gives it), then `SZ.add`/`U32.add`. To write `vi + 1sz` instead, open the type's operators the way the
library does: `open FStar.SizeT { (+), (-), (<) }` at the top of `Pulse.Lib.InsertionSort`.

**FiniteSet.** Call `FS.all_finite_set_facts_lemma ()` before reasoning about cardinality or membership.

## Code that extracts to C

When the code is meant to become C: extractable code uses `UInt8/16/32/64.t`, `SizeT.t`, `bool`, arrays and
references; `nat`, `int`, `list`, `string` and `Seq.seq` stay in specs, ghost arguments and lemmas, which extraction
erases. Mark small helpers `inline_for_extraction`. Extracting is a separate step with its own commands (ask
`fstar.exe --help` which `--codegen` options the installed F\* has): `krmlextraction` has them. Don't extract code
nobody asked to ship as C.

## Where F* code goes in a pdd-kit project

pdd-kit keeps the user's project shape and never creates a `verified/` folder:

- **PAL proofs (C):** helper predicates and lemmas are Pulse text inside `_include_pulse(<Module>, ...)`, in the
  library's `pal_specs.h` when several files share them or in the one C file that uses them. PAL writes that text out
  as a module; there is no separate helper `.fst`. `pal-proving` has the idioms.
- **A Pulse rewrite** of a C unit PAL can't annotate is `<Module>.fst` in a `<Module>/` folder beside the original C;
  its extracted C lands there too. `pulse-c` decides when a rewrite is warranted and prints the commands.
- **palcs (C#)** writes its own modules; you write C# attributes, not F\* (`pulse-csharp`).
- Never weaken a contract or spec to get a proof through, and leave no admit, assume or `assume val`: pdd-kit's proof
  gate fails on them. An assumption that must stay is a recorded trusted piece.

## Hard-won lessons

1. A failing proof is almost always your bug, not a tool limit. Before claiming one, build a minimal file that shows it.
2. Copying code between modules is a classic source of failures: a name can resolve to a different definition.
   `--print_full_names --print_implicits` shows what each one is.
3. Don't raise rlimits to make progress; factor the proof instead. A proof that needs a big budget is fragile
   (`smtprofiling`).
4. Admits are debt: when you need one to move on, turn the admitted property into a named lemma and prove it next.
