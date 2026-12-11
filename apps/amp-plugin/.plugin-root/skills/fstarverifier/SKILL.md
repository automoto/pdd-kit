---
description: >
  Run fstar.exe on F* and Pulse modules and read its output: include paths, the checked-file cache,
  interfaces first, what each common F*/Pulse error means, and what a green run hides (a Pulse
  admit(), assume_ or assume val passes silently). Use when checking an F* module by hand, explaining
  an F* error, or double-checking that 'Verified module' really proved everything.
license: Apache-2.0
metadata:
    upstream-repo: https://github.com/FStarLang/proof-copilot
    upstream-path: plugins/proof-copilot/skills/fstarverifier
    upstream-commit: c833a8cccf76fbffeaea0db18c65b4edd2ade0af
    pdd-kit-changes: Rewritten for the F* pdd-kit installs (options checked against it, escapes --report_assumes misses, Pulse errors), description made pushier.
name: fstarverifier
---

# Checking F* and Pulse modules

The installed `fstar.exe` is the authority on its own options and syntax. `fstar.exe --help` lists every option it
accepts. An option you remember, or one older instructions name (`--split_queries`, `--detail_errors`,
`--codegen krml` and `--extract_module` are such names), may not be one it has, so ask `--help` before reaching for it.
`fstar.exe --locate_lib` prints the library root: `ulib/` holds F\*'s standard library and `pulse/` the Pulse library
sources, the best examples of the installed syntax.

## The command

Check one module, or an interface and then its implementation:

```bash
fstar.exe Module.fst                                   # one module, dependencies found on the include path

fstar.exe --cache_checked_modules --cache_dir _cache \
  --already_cached Prims,FStar,Pulse.Nolib,Pulse.Lib,Pulse.Class,PulseCore \
  --include spec --include impl \
  impl/Module.fsti                                     # the interface first...
fstar.exe <same flags> impl/Module.fst                 # ...then its implementation, as a separate run
```

- Check dependencies before dependents, each interface before its implementation, one file per run. `.checked` files in
  the cache let later runs (and extraction) reuse earlier ones; `--already_cached` stops F\* rechecking the libraries.
- `Module X could not be resolved` / `Identifier not found`: the file isn't on an `--include` path, the module isn't
  opened (`open`, `module X = ...`), or the definition comes later in the file (F\* is order-sensitive).
- A Pulse file starts with `#lang-pulse` and `open Pulse.Lib.Pervasives`; `fstar.exe` checks it directly.
- In pdd-kit, PAL (C) and palcs (C#) write the modules; run the check command `pdd-kit tool pulse-c knowledge` or
  `pdd-kit tool pulse-csharp knowledge` prints, never a hand-made variant.

## What a green run proves, and what it hides

`Verified module: M` and `All verification conditions discharged successfully` mean every query F\* sent for `M` was
proven. They say nothing about what was assumed. Ask the installed F\* which escapes it reports, and scan for the rest:

| Escape | `--report_assumes warn` |
|---|---|
| top-level `assume P: ...`, pure `admit ()` / `assume p`, `--admit_smt_queries`, `--lax` | Warning 335 |
| a tactic's `tadmit` | Warning 296 |
| Pulse `admit ()`, Pulse `assume_`, `assume val` | **nothing** |

So a module with `admit ()` at the end of a Pulse `fn`, or an `assume val` lemma that is false, still prints `Verified
module`. Before you call something proven:

```bash
rg -n '\badmit\b|assume_|\bassume\b|assume val|tadmit|admit_smt_queries|--lax|admit_except|\[@@\s*admitted|check_with|z3smtopt' <files>
```

and read every hit: which definition rests on it, and is it true? Also check the build itself: a Makefile that passes
`OTHERFLAGS=--admit_smt_queries true`, a skipped file, or a stale `.checked` reused from a different source proves
nothing about the current text. In pdd-kit the proof gate and `pdd-kit tool pulse-c report` (or `pulse-csharp report`)
run this scan for you; read their output, not just the exit code.

## Read the errors

F\* often stops a Pulse module at its first failing `fn`, so fix, rerun, and expect the next error to appear. The
`Failed to prove:` line and the `In context:` hypotheses under an error are the useful part.

| Message | Usually means | Do |
|---|---|---|
| Error 19 `Assertion failed` / `Could not prove post-condition` / `Failed to prove: P` | SMT can't derive P from what's in scope | Assert intermediate facts, call the lemma that gives P, check bounds; see `proofdebugging` |
| `Failed to prove: k < Seq.length s` inside an `ensures` | The postcondition isn't well-formed: `pure` facts from `requires` don't scope over `ensures` | Restate the bound in the `ensures`, or index with a value it already bounds |
| `Subtyping check failed` / `expected type (x: t{P x})` | A refinement P isn't established | Assert P immediately before, call a lemma, or annotate `(e <: t)` |
| Error 228 `Cannot prove: <slprop>` (Pulse) | The context lacks a resource the next step needs | Assert each conjunct; check fold/unfold, `rewrite`, a resource consumed earlier |
| Error 228 `Cannot compose computations in this divergent block` | A `while` loop with no `decreases` inside a total `fn` | Add `decreases <measure>` after the invariants |
| Error 76 `Expected a Total computation, but got Ghost` | Control flow, a computation, or a read or write depends on a ghost value (a `with x.` binder, an `erased`), for example a branch on `reveal v` | Branch on and compute from concrete values (lengths, reads); do stateful work outside such a branch |
| Error 228 `Expected a term with a non-informative (e.g., erased) type.` | Binding a concrete value from a ghost expression (`let w = reveal v;`) | Keep it `erased`, or assert facts instead of binding |
| `Ill-typed term` at `fold` / `unfold` | Arguments don't match the predicate | Pass every argument, annotate implicits |
| Error 317 `Cross-module inlining expects all modules to be checked first` | A dependency (often the `.fsti`) has no `.checked` yet | Check it with `--cache_checked_modules` first |
| `rlimit exhausted` / `canceled` | A query ran out of budget | Find the slow goal before touching the limit; see `smtprofiling` |
| `Patterns are incomplete` | A `match` misses cases | Add them; don't silence the warning blindly |

## Look closer

| Option | What it gives |
|---|---|
| `--query_stats` | One line per goal, as the installed F\* splits each obligation into goals: `goal N succeeded in 0.02 seconds with fuel 2 and ifuel 1 and rlimit 5 (used rlimit 0.04)`. A `failed {reason-unknown=...canceled}` line followed by a success at higher fuel or ifuel means F\* retried: the proof passes, but fragilely |
| `--print_full_names --print_implicits` | Which definition a name resolved to and what the implicits are: catches a symbol from the wrong module |
| `--log_queries`, `--log_failing_queries` | The `.smt2` sent to Z3 (`queries-<Module>.smt2`, `failedQueries-<Module>-<n>.smt2`), for `smtprofiling` |
| `--z3refresh` | A fresh Z3 per query, to rule out state carried between queries |
| `--quake N/M` | Reruns each query M times and needs N successes: measures stability |
| `#push-options "--z3rlimit 10"` ... `#pop-options` | A scoped budget; the default is in `--help` |

Keep raised rlimits, `--retry`, `--quake` and `--z3seed` out of what ships: they hide fragile proofs.

## Pulse resources

- Every `unfold` needs its `fold` back before the resource is handed on.
- `drop_` only what is empty or ghost; dropping a live array, box or list is a leak.
- `B.alloc`/`Vec.alloc` need `B.free`/`Vec.free`; `let mut` locals and `[| v; n |]` arrays live on the stack and go at
  scope exit.
- `x |-> v` is full permission; `pts_to x #p v` with a fraction is read-only.

## Done means

- Every module of the change, interfaces first, prints `Verified`, from a clean cache.
- The escape scan in **What a green run proves** finds nothing, or each hit is a recorded, true assumption (`// TRUSTED: <why>` in pdd-kit).
- No raised rlimit or retry option was needed; `--query_stats` shows no failed-then-retried goal.
