# The `//@` annotations and the `lsc` commands

Part of the [lemmascript-typescript](../SKILL.md) skill. Read it when you write or read a `//@` line, when you need to
know what `lsc` read from a file, or when `lsc` stops on a construct.

LemmaScript's own specification is the reference for its annotation language: `SPEC.md`, and `SPEC_LEAN.md` for the
Lean backend, in the source checkout `pdd-kit tool lemmascript source` makes at the version `lsc version` prints.
The parser that reads `//@` lines is `tools/src/extract.ts` there. This page is a map of that language for pdd-kit's
Lean workflow. What the installed `lsc` does with a given line is what a probe shows: the smallest TypeScript file
with the line, run through `lsc extract` and `lsc gen --backend=lean`.

## Where a `//@` line goes

An annotation is a whole-line comment, `//@` followed by a keyword and its argument. Where it sits decides what it
belongs to:

- **At the top of the file**, before its first statement: `//@ lean-module <name>`, `//@ backend <name>` and
  `//@ option <key> <value>`.
- **Directly before a declaration**: `//@ pure`, `//@ extern`, `//@ skip`, and `//@ type <ty>` on a type alias.
- **As the first lines of a function's body**: `//@ verify`, `//@ requires`, `//@ ensures`, `//@ contract`,
  `//@ decreases` and `//@ type <variable> nat`. This skill's examples also put the contract lines immediately before
  the function; `lsc extract` shows whether the installed `lsc` read them there.
- **As the first lines of a loop's body**: `//@ invariant`, `//@ decreases` and `//@ done_with`.
- **Before any statement**: `//@ ghost let x = e`, `//@ ghost x = e`, `//@ assert e` and
  `//@ declare-type Name { field: type, … }`.
- **At the end of an interface field's line**: `//@ type nat`, to give that field a non-negative integer type.

Several `requires`, `ensures` or `contract` lines on one function are read in order, each a clause of its own.

## What each annotation does

| Annotation | What it says |
|---|---|
| `requires P` | A precondition: callers must establish `P`, and the proof may assume it. |
| `ensures P` | A postcondition: the function's result and effects satisfy `P`. `\result` is the return value. |
| `contract text` | The function's intent in plain English. The provers never see it; `lsc extract` carries it, and [claimcheck.md](claimcheck.md) checks it against the clauses. |
| `invariant P` | A loop invariant: true before the loop and kept by every iteration. |
| `decreases e` | A termination measure for a loop or a recursive function: a value that shrinks on each step and can't shrink forever. |
| `done_with P` | What is true when a loop is left by a `break` (an early `return` inside a loop may become one). |
| `type x nat` | Gives the `number` variable `x` a non-negative integer type instead of an integer type. |
| `ghost let x = e`, `ghost x = e` | Proof-only state: a variable the proof tracks and the program doesn't have. |
| `assert P` | A fact the proof must establish at this point, and may use after it. |
| `pure` | Treats a function as pure in the call graph, so a contract can call it. |
| `extern`, `extern NS.name` | Takes a function's signature and its `requires` and `ensures` and skips its body: callers reason against the contract, which is assumed, not proved. The dotted form gives a body-less `declare function` the name of a library call, so the real call uses that contract. |
| `skip` | Leaves a statement or a top-level declaration out of the model entirely. |
| `verify` | Selective mode: once one function in a file has it, `lsc` reads only the functions that do. |
| `declare-type N { … }`, `declare-type N = T` | Declares a record type, or an alias, that `lsc` can't resolve from the imports itself. |
| `lean-module <name>` | Names the file's Lean modules `<name>.types`, `<name>.def`, `<name>.spec` and `<name>.proof` instead of the file's basename, so two files with one basename don't collide in Lake's global module names. Their files are `<name>.<part>.lean` beside the TypeScript file, and check, prove, CI and the trust gate read them there. lsc takes the first `//@ lean-module` anywhere in the text, so write it once, on a line of its own. |
| `backend <name>` | Restricts the file to one backend; a run with the other backend leaves the file out. |
| `option <key> <value>` | Overrides one `lemmascript.json` setting for this file. |

The specification describes more forms for its Dafny backend, such as `assume`, `havoc`, `impure`, `autohavoc`,
`perm(a, b)` and class methods. pdd-kit runs the Lean backend: before you write one, probe it with
`lsc gen --backend=lean` and read whether the Lean has it.

pdd-kit's trust gate is stricter than the language. It fails a `//@ verify` that leaves a function of the file out,
any `//@ skip` except a refuted SPOT's, and a refuted SPOT that Lean proves with its `//@ skip` off, and it wants a
`// TRUSTED: <why>` comment above every `//@ extern`. An extern is pure in `lsc`'s Lean, so never extern a function that
keeps state, has an effect or changes its arguments. The skill's **Where things go** says where each piece goes.

## Writing a clause

A clause is a TypeScript expression with a few additions:

- `\result`, in an `ensures`, for the return value.
- `A ==> B` (implies) and `A <==> B` (if and only if), the loosest operators. Both group to the right.
- `forall(k, P)` and `exists(k, P)`, with an optional type, as in `forall(i: nat, P)`. Without one, `k` takes the key or
  element type of the collection it indexes or is tested against, and is an integer otherwise.
- `x in s` for membership in an array, a set or a map's keys.
- Comparison with `===` and `!==`, and calls to pure functions of the module.

A function that a clause calls must be pure: no `while` or `for…of` loop, no `let` that changes, and no calls to
functions that aren't pure. `//@ pure` asks `lsc` to treat one as pure. In Lean a pure function becomes a plain `def` in the `Pure` namespace
of `foo.types.lean`, which a proof can unfold and reason about by induction. Whether the installed `lsc` can turn a
given body into one is what `lsc gen --backend=lean` on it says.

## The commands

Pass `--backend=lean` to every `lsc` command that generates or checks; without it, `lsc` runs its default backend,
which is not the one pdd-kit uses.

| Command | What it gives |
|---|---|
| `lsc extract foo.ts` | What `lsc` read, as JSON: each function with its parameters and its `requires`, `ensures`, `decreases` and `contract` text. A clause it doesn't list is one the proof never sees. |
| `lsc gen --backend=lean foo.ts` | Writes `foo.types.lean` and `foo.def.lean` beside the file, regenerated from the TypeScript on every run, or an error that names the construct it stopped on. |
| `lsc info --typed foo.ts` | The resolved contract as JSON on stdout: types, externs, constants, each function's typed clauses, and a census of the constructs in its body. |
| `lsc config foo.ts` | The `lemmascript.json` that applies to the file and the options in effect. |
| `lsc claimcheck foo.ts` | Checks each `//@ contract` against its clauses; see [claimcheck.md](claimcheck.md). |
| `lsc version` | The installed LemmaScript version, which the source checkout follows. |

The check and prove commands that `pdd-kit tool lemmascript knowledge <file.ts>` prints run `lsc gen` and build the Lean
in the file's own Lake package: use them, not `lsc check`, for a plan's gate.

## When `lsc` stops or warns

- Read every line that starts with `ERROR:` or `WARNING:`. An error names the construct `lsc` stopped on. A
  warning can come with a run that writes Lean and exits 0; `pdd-kit tool lemmascript report` lists each one.
- Cut the code down to a probe with only the construct, in a folder whose imports resolve, so the message names the
  construct rather than a missing module.
- Find the construct in the source checkout: `tools/src/extract.ts` reads TypeScript and annotations,
  `tools/src/lean-emit.ts` writes the Lean, and `tools/tests/` with `tools/fixtures/` show constructs translated or
  refused. A refusal there, or on your probe, is the evidence a plan cites when the unit goes to a model instead.
- When `lsc gen` succeeds, read the Lean it wrote before you rely on the construct: a translation that builds can still
  mean something other than the TypeScript, as the skill's **What lsc's translation means** describes.
