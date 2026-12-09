---
description: >
  Profile what Z3 does with F*'s queries and fix slow, high-rlimit or flaky proofs at the cause:
  per-goal --query_stats, logged .smt2 through Z3's quantifier profiler, SMTPat matching loops,
  nonlinear arithmetic, fuel and ifuel, then tightening rlimits. Use when an F* proof needs a raised
  --z3rlimit, takes long, passes only sometimes, or a build got slower.
license: Apache-2.0
metadata:
    upstream-repo: https://github.com/FStarLang/proof-copilot
    upstream-path: plugins/proof-copilot/skills/smtprofiling
    upstream-commit: c833a8cccf76fbffeaea0db18c65b4edd2ade0af
    pdd-kit-changes: Commands and output formats checked against the F* pdd-kit installs (per-goal query stats, its own Z3, no --split_queries); AlgoStar case studies condensed to techniques; description made pushier.
name: smtprofiling
---

# Profiling F*'s SMT queries

A slow or flaky proof is Z3 doing work you didn't ask for: a quantifier firing thousands of times, nonlinear arithmetic,
recursion unfolded too deep, or a context carrying everything before it. Measure which goal, see what Z3 instantiates,
remove the cause, then tighten. A higher rlimit is the last step, never the fix.

Every option in this skill is checked against the installed `fstar.exe`; ask `fstar.exe --help` before using one from memory
or from older advice (such as `--split_queries always`): an option it doesn't list is refused as `unrecognized option`.

## 1. Measure

To see each goal's time and budget, run:

```bash
fstar.exe --query_stats Module.fst 2>&1 | grep -a Query-stats
```

Each line is one goal:
`(Module.fst(31,4-31,60))  Query-stats (Module.lemma_name, 1)  goal 3 succeeded in 15.82 seconds with fuel 2 and ifuel 1 and rlimit 40 (used rlimit 22.4)`.

- `used rlimit` close to `rlimit`: the proof is one change away from failing.
- `failed {reason-unknown=unknown because canceled}` followed by a success for the same goal at higher fuel or ifuel:
  F\* retried. The module passes, slowly and fragilely; the first attempt's time is wasted on every build.
- Run the same check twice or with `--quake 3/3`: a goal that sometimes fails is unstable, not unlucky.

For a whole build, collect the lines and rank goals and modules:

```bash
make -j"$(nproc)" OTHERFLAGS=--query_stats 2>&1 | tee build.log   # or loop fstar.exe --query_stats over the files
grep -a Query-stats build.log | sed -nE \
  's/.*Query-stats \(([^,]+), [0-9]+\)[[:space:]]+goal [0-9]+ (succeeded|failed)[^0-9]*([0-9.]+) seconds.*used rlimit ([0-9.]+)\).*/\3\t\4\t\2\t\1/p' \
  | sort -rn | head -20                                              # seconds, used rlimit, result, definition
grep -a Query-stats build.log | sed -nE 's/.*Query-stats \(([^,]+), [0-9]+\).* ([0-9.]+) seconds.*/\1 \2/p' \
  | awk '{m=$1; sub(/\.[^.]*$/, "", m); t[m]+=$2} END {for (k in t) printf "%9.2f %s\n", t[k], k}' | sort -rn | head
```

## 2. Capture the query and profile it

Log only the definition you care about, then run its queries through the Z3 F\* itself uses (another Z3 version can
behave differently):

```fstar
#push-options "--log_queries --z3refresh --query_stats"
let slow_lemma ... = ...
#pop-options
```

`fstar.exe Module.fst` then writes `queries-Module.smt2` (the logged queries, in order). `--log_failing_queries` instead
writes each failing query to its own `failedQueries-Module-<n>.smt2`. F\*'s Z3 is the one `--query_stats` names in its
`Creating new z3proc (cmd=...)` line, or `fstar.exe --locate_z3 <version>` with the version `--help` gives as
`--z3version`'s default. In what you report, call it F\*'s own Z3 rather than quoting its version.

To profile the logged queries with that Z3, run:

```bash
VER="$(fstar.exe --help |
  awk '/^--z3version/{f=1} f && /Default:/{print $NF; exit}')"
Z3="$(fstar.exe --locate_z3 "$VER")"
"$Z3" smt.qi.profile=true queries-Module.smt2 2> qi_profile.txt >/dev/null
awk '/\[quantifier_instances\]/ { total[$2] += $4 }
     END { for (n in total) printf "%8d %s\n", total[n], n }' \
  qi_profile.txt | sort -rn | head -25
```

Reading the profile:

- F\*'s own encoding always fires a lot: `typing_*`, `primitive_*`, `int_inversion`, `projection_inverse_*`,
  `constructor_distinct_*`, `refinement_interpretation_*`, unnamed `k!NN`. Compare against them, don't chase them.
- `lemma_<Module>.<name>` is one of your SMTPat lemmas. Thousands of instances of one, while the rest of your names
  are in the tens, is the culprit.
- `equation_with_fuel_<Module>.<f>` / `token_correspondence_<Module>.<f>.fuel_instrumented` is recursion unfolding:
  fuel is the lever.
- A quantifier with exactly `eager_threshold` instances (default 10) was cut off, not satisfied (see section 6).

## 3. Quantifier cascades (matching loops)

One instantiation produces a term that matches another pattern, which produces another term, and so on. Typical shape:
two lemmas patterned on the same term, one concluding about `f (n + 1)`, the other about `f (n - 1)`:

```fstar
let f_succ (n: nat) : Lemma (f (n + 1) == f n + n + 1) [SMTPat (f n)] = ()
let f_pred (n: pos) : Lemma (f n == f (n - 1) + n)     [SMTPat (f n)] = ()
```

Each `f` term Z3 sees spawns its neighbours forever; a proof that needs a few seconds of arithmetic now takes a minute
and fails on a slower machine. Fixes, cheapest first:

1. **Drop the pattern and call the lemma where it's needed.** If many proofs need it, keep a scoped switch:
   ```fstar
   let f_succ (n: nat) : Lemma (f (n + 1) == f n + n + 1) = ()          (* no SMTPat *)
   let bring_f_succ () : Lemma (forall (n: nat). {:pattern (f n)} f (n + 1) == f n + n + 1) =
     Classical.forall_intro f_succ
   ```
   and call `bring_f_succ ()` only in the proofs that use it.
2. **Prune per definition** to test the theory before editing the lemma:
   `#push-options "--using_facts_from '* -Module.f_pred'"`. Check the `.smt2` really lost it.
3. **Narrow the trigger**: a multi-pattern `[SMTPat (f x y); SMTPat (g x)]` fires only when both terms are present.
4. **Avoid wrapper functions inside quantifier bodies**: patterns match syntax, so write the raw `Seq.index s i` a
   caller will have, not a helper that wraps it.

## 4. Nonlinear arithmetic

`a * b` with both sides variables sends Z3 into nonlinear reasoning, which is slow and erratic. Turn it off for the
definition and give the steps yourself:

```fstar
#push-options "--z3smtopt '(set-option :smt.arith.nl false)'"
let index_bound (u v n: nat) : Lemma (requires u < n /\ v < n) (ensures u * n + v < n * n) =
  FStar.Math.Lemmas.lemma_mult_le_right n u (n - 1)
#pop-options
```

Or wrap the nonlinear expression in a function with a refined result and prove its bound once. `calc` chains make
multi-step arithmetic explicit. Turning nonlinear arithmetic off is for finding the steps; after the lemma calls are
there, check the proof without the option (this one verifies without it). A pdd-kit proof must drop it before it ships
(see section 6).

## 5. Fuel, ifuel and context

- Recursive definitions unfold up to `fuel` times, inductives invert up to `ifuel`; F\* retries a failing goal with more
  of both, which shows up as failed-then-succeeded lines. Set the module low (`--fuel 0 --ifuel 0` or `1 0`) and raise
  per lemma with `#push-options "--fuel 2"` where a lemma really unfolds; replace deep unfolding with explicit lemma calls.
- Every earlier definition rides along in later queries. Split big modules (lemmas in their own module), put
  `#restart-solver` before an expensive definition, make predicates `[@@"opaque_to_smt"]` with explicit `reveal_opaque`
  or instantiation lemmas (`inv_init`, `inv_step`), and use `assert_spinoff P` to prove a fact in its own query.
- In Pulse, a long `fn` carries its whole context to each obligation: hoist sub-tasks (an inner loop, a search) into their
  own `fn`s with small contracts.
- Prefer `introduce forall x. P x with ...` and explicit case splits to tricky patterns.

The FStarLang/AlgoStar history is a good source of worked stabilizations of each kind.

## 6. Tighten and confirm

- Once fast, set `--z3rlimit` to about 2–4 times the `used rlimit` `--query_stats` reports, or remove the option if the
  default suffices.
- Confirm with `--quake 5/5` (or several `--z3seed` values) that it passes every time.
- If a long chain of instantiations is genuinely needed and the profile shows no loop, `--z3smtopt '(set-option
  :smt.qi.eager_threshold 100)'` lets Z3 go further; use it per definition and only after ruling out a cascade.
- Don't ship `--retry`, `--quake`, raised `--z3rlimit_factor` or `--admit_smt_queries`: the first two hide instability,
  the last proves nothing.
- In a pdd-kit proof through PAL (C) or palcs (C#), the trust gate reads every option in the generated F\*, the text
  of an `_include_pulse` or `[IncludePulse]` helper included. It accepts only options that set solver limits and
  unfolding, such as `--z3rlimit`, `--z3rlimit_factor`, `--z3seed`, `--fuel`, `--ifuel` and `--z3refresh`. It fails on
  `--z3smtopt` and `--z3cliopt`, which can hand Z3 an `(assert false)`, and on `--using_facts_from`, `--quake` and
  `--retry`. Use those options to find the cause, then ship a fix that needs none of them: an explicit lemma call, a
  narrower pattern, an opaque definition with a reveal where it is needed.

Report what you found with the evidence: which goal, how long, which quantifier dominated the profile and by how much,
what you changed, and the time and used rlimit after.
