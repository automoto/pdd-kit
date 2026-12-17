---
description: Create minimal working examples (MWEs) for native Lean and LemmaScript proof errors. Use when minimizing a Lean error or preparing a bug report for lean4 or mathlib4.
license: Apache-2.0
metadata:
    upstream-repo: https://github.com/leanprover/skills
    upstream-path: skills/lean-mwe
    upstream-commit: 7d3da0282e7b724b07620e45cf212f2e05e19334
    pdd-kit-changes: covers native Lean and LemmaScript proofs; adds checked guard examples, same-toolchain standalone verification, a by-hand minimization path, and triage before filing, with the final check as numbered steps
name: lean-mwe
---
# Minimize a Lean error

An MWE is the smallest file that still shows the problem, with nothing from the project in it, so a maintainer can
paste it and see the same message. Load `lean4` to fix the error instead of reporting it.

## Workflow

1. Pin the problem with a guard.
2. Cut the file down, rechecking the guard after every cut.
3. Check the result on the project's Lean, triage it, and polish.

## 1. Pin it with a guard

Copy the failing declaration into a new file outside the project's modules and wrap it so the file passes exactly
when the problem is still there. If the error depends on imports, reproduce only the necessary
[Lake package layout](../lean4/SKILL.md#package-layout) in a scratch directory. Preserve module paths and
the toolchain, not the old project's workspace structure.

For an error, put the expected diagnostic in a doc comment before the guard:

```lean
/--
error: Type mismatch
  "not a number"
has type
  String
but is expected to have type
  Nat
-/
#guard_msgs in
example : Nat := "not a number"
```

For a panic, use `#guard_panic`. The outer guard checks that no diagnostic escapes:

```lean
import Lean.Elab.Command

#guard_msgs in
#guard_panic in
run_cmd (panic! "example panic" : Lean.Elab.Command.CommandElabM Unit)
```

From the Lake project root, run `lake env lean Mwe.lean`. These examples exit `0` silently when
their guards hold. If Lean reports a mismatch, copy the diagnostic into the doc comment without
the filename and position prefix.

## 2. Cut it down

**By hand**, for a small file or when the minimizer can't be fetched (a sandbox without network): one cut at a
time, rerunning the guard after each.

- Delete declarations, `open`s, attributes, and options the failing one doesn't use.
- Replace the project's imports with the definitions actually used, then shrink those: a structure to the fields
  that matter, a function to a literal or a smaller one with the same behavior, a lemma's proof to `sorry`.
- Replace the project's types with `Nat`, `List Nat`, or `Bool` when the problem survives it.
- Keep each cut that leaves the guard passing; undo the others.

**With `lake exe minimize`**, when the guarded file is large. From a scratch directory, set up the
Lean minimizer and check the input before running it:

```bash
git clone https://github.com/kim-em/lean-minimizer.git
cd lean-minimizer
cp INPUT_LEAN Mwe.lean
lake env lean Mwe.lean
```

Replace `INPUT_LEAN` with the absolute path of the guarded file. If the check exits `0` without a
report about the guard, run `lake exe minimize Mwe.lean`. It uses the checkout's `lean-toolchain` and
writes `Mwe.out.lean`.

If the file needs Mathlib, clone `https://github.com/kim-em/mathlib-minimizer.git` instead and run
`lake exe cache get` in that checkout before checking the guarded file. If the minimizer's dependencies
or toolchain don't reproduce the issue, use the by-hand method. Use `--resume` to continue with the
existing output. If you need the minimizer to inline project imports, don't pass `--no-import-inlining`.
`lake exe minimize --help` lists the options your checkout accepts.

## 3. Check, triage, polish

1. Check that `lake env lean Mwe.lean` passes in the original Lake project. If the file needs only
   Lean's libraries, copy it outside the project and run `lean +TOOLCHAIN Mwe.lean` with elan. Replace
   `TOOLCHAIN` with the value in the original project's `lean-toolchain`. If the file needs Mathlib,
   check it in a separate Lake project with the same Lean and Mathlib dependencies.
2. Decide whether it is a bug at all. "maximum recursion depth", "deterministic timeout", and heartbeat
   errors are limits that `set_option maxRecDepth` or `maxHeartbeats` move; a `decide` that times out on
   a large instance is usually expected. Say so in the report rather than calling it a bug.
3. Before filing, try the latest stable Lean to see whether the issue is already fixed. If you use the
   [Lean web editor](https://live.lean-lang.org/), check which version you selected. Report the original
   project's `lake env lean --version` output and the version you tried separately.
4. File only with the person's consent: lean4 or mathlib4 on GitHub, or the Lean Zulip. A Velvet or
   LemmaScript problem goes to that project, not to Lean.

Checklist before filing:

- [ ] The file reproduces the expected error or panic, and the `#guard_msgs` text matches exactly
- [ ] No project imports remain; no Mathlib import remains, or only the few the problem needs
- [ ] Every remaining line is needed: removing any one makes the guard fail
