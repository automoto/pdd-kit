---
name: lemmascript-typescript
description: >
  Specify, prove and audit a project's own TypeScript in place with pdd-kit's LemmaScript backend on
  Lean: //@ contracts on the real functions, contracts beside imports, // TRUSTED: comments, pdd_spot
  proof tests, Velvet proofs and JS-vs-Lean audits, the //@ annotation language and the lsc commands, and
  checking a //@ contract's intent with lsc claimcheck. Toolchain setup is pdd-setup's.
license: MIT
---

# TypeScript verified with LemmaScript on Lean

LemmaScript verifies the unit's TypeScript in place on its Lean/Velvet backend, and the TypeScript ships unchanged: every
annotation is a `//@` comment and every contract of an outside call a type-only declaration, so the stock build drops
them. This skill is pdd-kit's workflow: where things go, the commands, the proof, how to attack it and the ways a
proof goes wrong. Read [annotations.md](references/annotations.md) for the `//@` annotation language and the `lsc`
commands (pass `--backend=lean` to every `lsc` command that generates or checks), and
[claimcheck.md](references/claimcheck.md) to check that a `//@ contract`'s clauses say what its prose promises. Load
`lean4` and `lean-proof` for the Lean proofs. For an audit or an attack, read [attacking.md](references/attacking.md).

A proof claim needs `lake build` to have built a `prove_correct` for every function `lsc` reports, with no `sorry`. A build of generated
Lean proves nothing about a function nobody proved, whatever `lsc check` exits with, and `lsc`'s exit code is not the answer either: read
every `WARNING:` it prints, since Lean that builds can still prove what the TypeScript doesn't do. Never weaken a `//@` clause, a SPOT or a
published spec to make a proof pass, and never edit a generated file. A unit that a probe shows `lsc` can't translate faithfully is a TLA+
model if a state machine, else a trusted boundary with tests; the plan says why.

Keep every part of a unit's files in the faithful subset: the TypeScript the pinned `lsc` translates to Lean that computes what
`node` computes, each form backed by a test that runs both on the same inputs. `report` prints an `UNFAITHFUL` line for anything
else, with the rewrite that brings it in, such as a guard that shows an index is in range before an element read. An `ASSUMES`
line names the `//@ requires`, `//@ invariant` or callee's `//@ ensures` lines a node's faithful verdict rests on: the node is faithful if the
unit's proofs show they hold. The
`//@` clauses count too, as `lsc` parses them: in a clause, put the bound before an element read (`i < xs.length ==> xs[i] === …`), and
compare instead of subtracting from a length (`s.length < 3`, not `s.length - 3 < 0`), since the subset admits neither otherwise. The
subset's tests run both only on numbers that are safe integers whose results stay within ±(2^53 − 1), and on strings with no character
outside the Basic Multilingual Plane, so a proof says nothing about `node` outside them. A unit whose callers pass numbers from outside
checks them at the boundary (`Number.isSafeInteger`, or a range), and the plan states each unit's domain. Bigints have no such bound,
but divide one (`/` or `%`) only by a literal other than `0n`: by `0n`, `node` throws where the Lean gives a value. To compare a string
with a character outside the Basic Multilingual Plane, write a range, `lo <= c && c <= hi`, whose two bounds are each one such
character: one comparison alone orders the string differently in `node` and in Lean.

## Where things go

Everything sits in the user's own package; nothing goes in a folder of its own.

- **A function's contract** is its `//@ requires` and `//@ ensures`, on the function in the user's file, immediately
  before the function or before its first statement; `lsc extract` lists the clauses it read, and a clause it doesn't
  list is one the proof never sees. A plan's stub adds `//@ extern` until it is proven: an `//@ extern` body is never
  checked. Invariants and `decreases` are `//@` lines too.
- **The plan's words above each promise.** The `//` comment above each `//@ ensures` that states one of the plan's
  invariants, and each `//@ contract` line, is that invariant's sentence, word for word, as the plan titles its fold.
  One invariant over several clauses carries it above the first; a clause that states none by itself carries none,
  and a fact the build needs opens with `// Note:`. `pdd-kit tool plan check` refuses any other promise comment.
- **A function imported from a package** gets its contract beside the import, on a type-only declaration TypeScript
  erases, so nothing extra ships. The layout relies on `lsc` reading it (check the `.types.lean` `lsc gen` writes) as an
  opaque `ceilDiv` whose contract is an axiom, sending the real call there by name; a namespace member or a method takes
  the dotted name (`//@ extern fs.readFileSync`), and the declaration's own name is unused:

  ```ts
  import ceilDiv from "ceil-div";

  // TRUSTED: the package's integer ceiling division; its own tests cover zero and exact multiples.
  //@ extern ceilDiv
  //@ requires d > 0
  //@ ensures \result * d >= n
  declare function ceilDivContract(n: number, d: number): number;
  ```

  pdd-kit's check refuses a mention no contract names. Only when the installed `lsc` gives a call no opaque function from
  such a declaration (probe it with `lsc gen` and read the `.types.lean`) wrap that one call in a local `//@ extern`
  function, which then ships, and say so in the plan.
  `lsc` makes every extern an opaque Lean function, which is pure: the same arguments give the same result, and a call
  changes neither its arguments nor any other state. Never extern a function that keeps state or has an effect
  (random numbers, the clock, a counter, I/O) or that changes what it is handed (sorts or pushes into an array it is
  given): the proof would hold what node falsifies. The trust gate's account repeats that assumption on each extern's
  line. An extern stands in only for a package's function: pdd-kit refuses a call through one to a function of the
  repository whose file isn't in the unit, since it can't read what that function changes. Add the file to the unit.
- **Why an assumption is safe** goes in a `// TRUSTED: <why>` comment directly above each `//@ extern`, one per extern,
  and above each import of a function no file the gate checks proves, one per function. Read the `.types.lean` for such
  a function: where `lsc` makes it opaque, the proof assumes it is deterministic and pure and takes its `//@` contract,
  if it has one, as an axiom, so `next() - next() === 0` proves for a counter while node returns -1. A TRUSTED comment
  states what `lsc` assumes and never makes a false assumption true. It never covers a call into a file the gate
  doesn't check, through an import or an `//@ extern`: pdd-kit can't read what that function changes, or whether it
  keeps state, so the gate refuses the call and names the file to add to the files the unit and its gate check. At an
  import, the comment covers a function of a file the gate checks that the gate still can't prove; its `MISSING` line
  for the import says why. An import is proven
  only when its file is one the gate also checks, `lsc` reads the function there, one `tsconfig.json`, the nearest to
  both files, holds both, so `lsc` reads them in one project, and the function's `//@` contract names nothing but its
  parameters: `lsc` resolves the contract's other names, such as a helper or a constant, in the importing file's Lean.
- **SPOTs and client proofs** are the package's own tests, in the `<file>.test.ts` beside the code: an exported function
  marked `// pdd_spot: <what it pins>` that calls the code on concrete inputs, with an `//@ ensures` stating the exact
  answer, and a `test()` that runs it. The proof uses the imported function's contract alone (the `.types.lean` shows
  it opaque, its contract an axiom), and the test runner checks the real code gives the answer:

  ```ts
  import { test } from "node:test";
  import assert from "node:assert/strict";
  import { distance } from "./distance";

  // pdd_spot: 2 and 8 are 6 apart.
  //@ ensures \result === 6
  export function spotDistance(): number {
    return distance(2, 8);
  }
  test("spotDistance", () => assert.equal(spotDistance(), 6));

  // pdd_refute: distance_is_signed
  //@ skip
  //@ ensures \result === -6
  export function refuteDistance(): number {
    return distance(2, 8);
  }
  ```

  A refuted SPOT, the same call with a wrong answer, is a whole function carrying `// pdd_refute: <name>` and `//@ skip`,
  the one `//@ skip` the prove command takes; no file outside the tests may import its test file. The trust gate checks
  each one: in a scratch copy of the test file with the refuted SPOTs' `//@ skip` off, it tries grind, `simp` with the
  callees' contracts, and each SPOT's own proof script, and fails with `NOT REFUTED` when one proves a refuted SPOT. A
  wrong answer that only another proof reaches still passes, so give each refuted SPOT the same call as a SPOT, whose
  script then derives that call's answer. The check and prove commands generate and build the `<file>.test.ts` with its
  unit.
- **The Lake package is the TypeScript package**: `lakefile.lean` and `lean-toolchain` beside its `package.json`. Its
  `lean-toolchain` names the Lean toolchain LemmaScript pins, which `pdd-kit tool lemmascript knowledge` lists. Check,
  prove and CI stop on any other toolchain, and on an `ELAN_HOME` that is set but isn't an absolute path, so elan never
  downloads a toolchain nothing checked. Keep the `require` path to `.pdd-kit/vendor/LemmaScript` and add a
  `lean_lib` per folder of verified TypeScript (`srcDir` names the folder, `roots` each module). After writing
  the lakefile, run `pdd-kit tool lemmascript install`. It reuses a built checkout at the pin or writes local
  `.lake/package-overrides.json` paths to the prebuilt packages. Don't commit these machine-specific paths.

  ```lean
  import Lake
  open Lake DSL
  require LemmaScript from ".pdd-kit/vendor/LemmaScript"
  package app where
    packagesDir := ".pdd-kit/vendor/LemmaScript/.lake/packages"
  @[default_target]
  lean_lib Src where                -- src/distance.ts and its tests, verified in place
    srcDir := "src"
    roots := #[`«distance.def», `«distance.proof», `«distance.test.def»]
  ```

  The `lsc` here is PDD Kit's, which `pdd-kit tool env` puts on `PATH` ahead of the shell's own folders (pdd-setup's
  **Load PDD Kit's environment**). It runs the lsc that setup installed in pdd-kit's tools folder: `lsc version` names
  its release. Next to `foo.ts`,
  `lsc gen --backend=lean foo.ts` writes `foo.types.lean` and `foo.def.lean`: generated, never edited,
  the same bytes on every run. You write `foo.spec.lean` (ghost definitions, lemmas) and `foo.proof.lean`. Module names are
  global across the Lake packages. The installed LemmaScript package includes only its core library, so its own examples
  (`clamp`, `swap` and others) take no name from you; `//@ lean-module <name>` settles a clash between two of your files.
  It names all four files after `<name>`, beside the TypeScript file: lsc writes `<name>.types.lean` and `<name>.def.lean`,
  you write `<name>.spec.lean` and `<name>.proof.lean`, and the lakefile's `roots` list `«<name>.def»` and the others.
  Check, prove, CI and the trust gate find them by that name. A project that still keeps one Lake package in
  `verified/lemmascript/` builds there while its package has no lakefile of its own; to move it, put the lakefile and
  `lean-toolchain` beside the `package.json`, with `srcDir` and the `require` path made relative to it.

| Job | Command |
|---|---|
| check | `lsc gen --backend=lean foo.ts`, then `lake build` of its modules in the package's Lake package (from `pdd-kit tool lemmascript knowledge`) |
| prove | the same, with a `lake build` that also fails on `declaration uses sorry`, which a plain build only warns about, then the trust gate (see the paragraph after this table). Before you reach for `lake build --wfail` instead, build a clean package with it: if LemmaScript's own modules log warnings, it fails on them |
| what lsc and the Lean leave | `pdd-kit tool lemmascript report foo.ts [bar.ts ...]`, naming every file of the unit, as `trust` takes them |
| what each theorem depends on | `pdd-kit tool lemmascript report foo.ts [bar.ts ...] --axioms` |

The commands build modules by name in the file's own package, the nearest folder above it with a `package.json`
(`lake build +«distance.def» +«distance.proof»`), so a module the lakefile doesn't list fails as `unknown module`: add
it to `roots`. Don't use `lsc check` in their place: how it finds a lakefile is its own (read its source in the checkout
`pdd-kit tool lemmascript source` makes), and the one it finds may not be the package's. `report` prints `lsc extract`'s
functions and clauses, every `WARNING`, `claimcheck --claims-only`'s gaps, a default that isn't a literal, closures over
what can change, functions that use module-level state, names declared again or in a block on its own, changes to arrays and objects the Lean doesn't follow and calls it
can't read, accessors, proxies and property definitions, union field reads the Lean gets wrong for some variant, generated files that differ from the committed ones, the trust
annotations, the hand-written Lean's markers, and `NO PROOF` for each function without a `prove_correct`.

### Trust gate

The prove command and CI end with the trust gate: `pdd-kit tool lemmascript trust` in prove, and in CI the committed
`.github/pdd-kit/trust-gate.mjs` with `PddKitAudit.lean` beside it, which `pdd-kit tool lemmascript trust-gate` writes. It
fails on every construct the backend's soundness checks refuse, with an `UNSOUND` line for each, since a unit can change after
the backend took it. It fails, too, unless every function `lsc extract` reads has a theorem `<f>.spec` stating its generated `<f>.spec_triple`, the one
`prove_correct <f>` proves; there is no `//@ skip` but a refuted SPOT's, no refuted SPOT that Lean proves with its
`//@ skip` off, and no `//@ verify` that leaves a function out; `lake build` of the files' modules, which the gate
runs first, so it never audits what an earlier build left, passes with no `sorry`; Lean's audit of the modules finds no
constant that depends on `sorryAx`, on `native_decide`'s axioms or on any axiom
but Lean's three and the `<f>_spec` lsc writes for an extern, and none that is `@[extern]` or `@[implemented_by]`; each
extern `lsc` assumes is an `//@ extern` or an import carrying its own TRUSTED comment, unless it is imported from a file the
gate also checks (a call into a file of the repository it doesn't check is refused whatever comment or `//@ extern` it
has), in one project with it, which proves it there over the types the importing file's Lean gives it, under
a contract that names only its parameters, with no TRUSTED comment anywhere else; and no file outside the tests imports a
test file that holds a refuted SPOT, as TypeScript, the one `lsc` reads with, resolves the imports, re-exports,
`import()`s and `require`s of every tracked script. The gate is justified only on evidence. Each function, each refuted
SPOT and each file's audit is something it must check, and only Lean's own output covers one. A file it can't read, or
whose `lsc extract` fails, ends in a `SKIPPED` line. Anything left with no evidence ends in an `UNPROVEN` line.

## What lsc's translation means: check it, then write inside it

`lsc` can accept TypeScript and generate Lean that proves what JavaScript doesn't do. Before you rely on a construct, run
a probe through `lsc gen --backend=lean` and read the Lean it writes; each rule below is what to write when the probe
shows the gap:

- Arithmetic: see what `number` becomes. Where it is Lean's unbounded `Int`, record `number-is-int` and exclude
  precision (see **Specify**).
- A parameter default: probe `function f(x = g())`. If the default, effect and all, is gone from the Lean, give a
  parameter no default but a literal.
- A closure: probe one that captures a `let` that changes afterwards. If the Lean copies the value when the closure is
  made, write no closure that captures anything but a `const` bound to a primitive literal or a parameter annotated
  `number`, `string`, `boolean` or `bigint`.
- Scopes: probe `const v = 1; { const v = 2; } return v;`, and a `for (let i …)` loop after which an outer `i` is read.
  Where the Lean drops the block's braces, or declares the counter outside the loop, the name after the block or loop is
  the inner one in the Lean and the outer one in node. The backend refuses a block on its own that declares a name, a
  `for` counter named like any binding around it, and any declaration that reuses a name of a scope around it inside a
  function: a parameter, a closure's parameter, a catch variable, a `let` or `const` in an `if` or loop body. `report`
  prints it as `SCOPE`. Give each binding a name of its own.
- Module state: a function may use, from the module's scope, only its functions, its types, `const`s bound to a
  primitive literal, and such functions and constants imported from the repository's own files. Take any other state as
  a parameter and return the new state: the backend refuses a unit whose functions use a module-level `let`, array,
  object, `Map` or `Set`, a package, or an imported function with state of its own. A probe shows why: push onto a
  module-level array through a call and read the Lean; where it takes module state to be a constant, the push never
  happens.
- A change to an array or object: probe a function that pushes onto a parameter, and a caller that reads the array
  after the call. Where the Lean gives each name its own copy, a change through one name (a parameter, an alias, a
  callee's parameter) never reaches another name for the same object, and the proof holds what node falsifies. Change
  only an array, object, `Map` or `Set` the function makes itself (`const out: number[] = []`), straight through its own
  name, and before it is handed to a call, stored or bound to another name. Binding the name again to a new array or
  object (`out = []`), or to itself (`out = full ? [] : out`), hands nothing on, so an accumulator you empty every few
  turns may keep changing. Make each change a statement of its own,
  never a value (`const n = out.push(x)`, `if (out.push(x) > 0)`): where the Lean writes `let n := Array.push out x`,
  the change is gone. Don't change an array while a `for … of` walks it. Return a new value instead of changing a parameter. Call only functions declared in the unit's files, a
  package's functions an `//@ extern` names, `Math.*`, `Array.isArray`, `String.fromCharCode`, and string, number, array, `Map` and
  `Set` methods, and hand those methods only a function written in place or declared in the unit. The backend refuses
  anything else and `report` prints it as `MUTATION`. It reads the unit with the TypeScript compiler of the `lsc` it
  runs, so on Windows, where it cannot tie `lsc` to its package, it refuses every unit.
- A union's fields: lsc's own narrowing of a discriminated union has holes. A shadowed, reassigned or copied name, a
  destructured parameter and a quantifier over a union all prove what JavaScript does not do. Read a field only from a
  parameter or `const` that is bound once and never reassigned, shadowed (no inner declaration, lambda, loop or catch
  variable of the same name) or copied. Read it in the true branch of a test of that name's tag (`if`, `switch` case,
  `?:`, `&&`) or after an early return. Read the union's fields before any statement that isn't a simple read, a pure
  call (`Math.*`, `xs.includes(s)`) or a `const` of one: a call, a write, a `let` or a loop that holds one can change
  the union at runtime through another name for it, while the Lean keeps it as it was. In a `//@` clause, guard the read
  with `x.kind === "..." ==>` and do not quantify over a union; an `ensures` reads a union only in a function whose body
  is such reads. The backend refuses anything else and `report` prints it as `UNION`. On Windows it refuses any file
  with a union, since it cannot tie `lsc` to its package there.
- Imports: the backend refuses a helper's contract unless the helper's file is in the unit, which proves it, since the
  `.types.lean` shows an imported function opaque, its `//@` contract an axiom. It refuses a call to a helper from a
  file outside the unit too, since it can't read what the helper changes; add the helper's file to the unit (an `//@ extern`
  covers only a package's function). It refuses a helper with a `//@ type` line on a parameter or its result
  (`//@ type count nat`), even in the unit: the importing file's `.types.lean` declares the opaque helper over the
  TypeScript types, so the axiom of its contract holds for values the proof never covered (a negative `count`), and can
  prove anything. State the bound as a `//@ requires count >= 0` instead, which the axiom keeps as a hypothesis. The
  trust gate proves an import only when `lsc extract` shows the same Lean types for each argument and the result in
  both files, so give an imported helper no `//@ type` alias and no destructured parameter: take the object whole.
- A `//@` line holds its clause and nothing after it; check what the installed `lsc` makes of a trailing `// comment` on
  one before you write it. A file with `//@ verify` verifies only the functions that have it (`lsc extract` lists them).

## The work

**Scope.** Specify and prove only the functions the plan or request names, and the callees their proofs need. Leave
every other function as it is, even one the same file or its tests use; when a callee needs a contract the request
doesn't settle, say so and stop rather than choose one. Every function of a file the unit proves is proven: the trust gate
fails a `//@ verify` that leaves one out, since `lsc` then translates only the functions that carry it. When a file also holds
functions the plan leaves alone, the plan says whether to prove them too or move them to a file of their own; don't choose
for it.

**Model.** The TypeScript is the program, and `lsc` is the translator: it is not proven, so it is a trusted piece (`lsc-translation`).
LemmaScript proofs assume the values a unit reads are plain data of the types they declare, with no getters, setters or proxies,
and an unchanged standard library: `lsc` models every object as plain data, so a getter behind a value can make the TypeScript
do what the proof rules out. Inside the unit the backend refuses, anywhere in its files, everything that could define or redefine a property: a getter, setter or `accessor`
field; `Object`, `Reflect`, `Proxy`, `globalThis`, `global`, `window`, `self`, `eval` and `Function`, except a direct call
of `Object.keys`, `values`, `entries`, `fromEntries`, `is`, `hasOwn`, `getOwnPropertyNames`, `freeze` or `isFrozen`; a
member such as `defineProperty`, `assign`, `__defineGetter__`, `__proto__` or `constructor`, however it is spelled; `this`
at module scope; and a member read or called through a key computed at run time, except an array, tuple or string read
by a number built from number literals, arithmetic and `Math` calls, or held in a `let`, `const` or parameter that only
ever holds such a number. Call a function with such a parameter directly, by its name. `report` prints each as `ACCESSOR`.
A value a caller outside the unit passes in stays the assumption, and `report` says so. A `Math` call counts as a number
only while no file of the program names `Math` other than to read one of its members, as a member (`x.Math`,
`x["Math"]`, a destructuring's `Math` key) or through the global object's type, and none takes hold of the global
object: `globalThis`, `global`, `window` or `self` other than to read or write one other global by its name
(`globalThis.fetch = …`, never `valueOf` or `__defineGetter__`), `eval`, `Function`, `Reflect` or `Object` other than to call one of their members directly, a
read of `constructor` by any key whose type may name it, other than to read its `name`, a `Reflect.get` or
property-descriptor read by a key the check can't read, `Object.getOwnPropertyDescriptors`, `node:vm`, `node:inspector` or
`node:repl`, or `this` in sloppy-mode code. The check reads every file of the tsconfig project for these, tests and their
helpers too, and a refusal one of them causes names that file and line, and how to write it instead. Outside the unit, a key that may be any string, on an untyped value or a record, is assumed not to
reach a built-in such as a `Math` member or `constructor`, and a module loaded by a computed name is assumed not to
replace one. Back that assumption in the project with lint rules such as ESLint's `no-new-func`, `no-extend-native`
and `no-global-assign`, or equivalent checks; pdd-kit checks its own code the same way. A `require` or `import()` in the unit's files, or in a file they import, or `Reflect` or `Object` taken
other than to call one of their members, makes no parameter a number.
Record `number-is-int` wherever the unit does arithmetic, `Unknown` for an `any` or `unknown` value, each `//@ extern` function with its
contract, `skip:<function>` for a `//@ skip`, and `verify:<file>` for a file with `//@ verify`. Each entrypoint in scope (a route handler,
an exported function, a component) is annotated and proven as itself, its contract stating everything it does for its caller. Keep its
I/O out of the proof as a functional core and an imperative shell: the proven function takes each result of the database, the network
or the framework as a parameter, and a thin unproven shell, in a file outside the unit, does the I/O and calls it. List each shell in the
plan as a trusted boundary with tests, the same way as code `lsc` refuses. Never make the I/O an `//@ extern`: `lsc` would take it as
pure, so two reads of the same row prove equal while the database changes between them. Instead of this:

```ts
import { countFor } from "./store";

// TRUSTED: countFor reads how many requests the user made today
//@ extern countFor
//@ ensures \result >= 0
declare function countForContract(user: string): number;

//@ ensures \result >= 0
export function remaining(user: string, limit: number): number {
  return limit > countFor(user) ? limit - countFor(user) : 0;
}
```

prove the core, and let the shell do the read:

```ts
//@ ensures \result >= 0
export function remaining(used: number, limit: number): number {
  return limit > used ? limit - used : 0;
}

// route.ts, outside the unit: the shell, a trusted boundary with its own tests.
import { remaining } from "./limits";
import { countFor } from "./store";

export function handle(user: string, limit: number): number {
  return remaining(countFor(user), limit);
}
```

Whether `lsc` takes a construct the entrypoint uses (`async` and
`await`, a class, a non-integer number) is what its source and a probe say at the installed version (see the end of **The work**), never this
skill or memory. When `lsc` refuses the entrypoint's body, cite the refusal in the plan. If the entrypoint
is a state machine, model it in TLA+ beside its source. Otherwise treat it as a trusted boundary with tests.
Never substitute a proven helper for an unproven route that does more than a shell's I/O.

**Specify.** A contract is `//@ requires` and `//@ ensures` before the function. A SPOT pins one exact answer (see **Where things go**);
prove it from the callee's clauses alone, and write its refuted twin, which must not prove. A `//@ contract` with no
formal clause behind it is a claimcheck gap ([claimcheck.md](references/claimcheck.md)). Exclude, with the reason, each gap between JavaScript and the Lean `lsc`
generated that the probes in **What lsc's translation means** show, such as numeric precision, integer division and modulo with negative operands,
UTF-16 text, `throw` where it is modelled as unreachable, coercions and dynamic property access.

**Prove.** Run `lsc gen --backend=lean foo.ts` after each annotation change, then the prove command. Start each proof with
`prove_correct foo by velvet_vcgen [foo] with finish`, keep `expose_names` inside `with`, and give every function `lsc`
reports its own `prove_correct`. Fix a failing goal by reading which clause or invariant it names; a missing invariant or
`decreases` leaves unsolved goals, and a counterexample means the code or the contract is wrong.

**Attack**, as a verifier or an adversary:
1. Run `check` and `prove` yourself. `lake build` passing is not enough: read the modules it built and that a `prove_correct` exists for each function.
2. Run `pdd-kit tool lemmascript report <the unit's files> --axioms`. Read every `WARNING`, `NO PROOF`, `DEFAULT`, `CLOSURE`, `SCOPE`, `MODULE STATE`, `ACCESSOR`, `UNFAITHFUL`, `ASSUMES`, `MUTATION`, `UNION`, `DIFFERS` and marker line, and the axioms.
3. Run the TypeScript in `node` on the inputs the proof treats as impossible or special: an empty array, an index past the end, a negative index, `-7n / 2n`, `2**53`, an astral character, `NaN`. A proof that disagrees with `node` is a mistranslation.
4. Compare each `//@` clause and SPOT with the plan's accepted commit (`git show <commit>:<the user's file>`), never with the worktree's copy.
5. Write your own SPOTs, each with the exact answer. Negate the goal, install a violating input as a `requires` and try to prove it: a proof is the counterexample.
6. Mutation-test the spec: while planning, `pdd-kit tool lemmascript mutate --kind spec` on the function's `//@` clauses in the user's file with the SPOTs, the soundness and completeness checks over the plan's intent examples (T), and your held-out checks as the check and the SPOT files named with `--input`; after the proof, `--kind code` on the implementation with `prove` as the check and the spec and proofs named with `--input`. A mutant that survives is a clause or a behavior nothing pins. While you fix survivors, rerun with `--sample <n>` or `--budget <seconds>`, which stop at the first survivor; `pdd-kit tool lemmascript spec-quality` judges only a full run, so run the full set once, without either, before it. Keep your held-out checks in your scratch folder and pass that folder to `spec-quality` with `--scratch`: outside the project, the gate reads only the files there and the plan's own files.
7. Plant a canary: `//@ ensures false` on a function you can call; `prove_correct` must fail with `finish failed`.
8. Hunt the cheat catalogue in [attacking.md](references/attacking.md), and attack the running code as its table shows.

What LemmaScript supports is checked against the installed tool: run it on a small probe, or read its source; never docs,
memory or a list. `pdd-kit tool lemmascript source` checks LemmaScript out at the version `lsc version` prints and shows
where its tests and refusals are: its source is `tools/src/extract.ts` and `tools/src/lean-emit.ts`, and `tools/tests/`
with `tools/fixtures/` shows each construct translated or refused. A probe is the smallest TypeScript file with the
construct, through `lsc extract` (what `lsc` reads) and `lsc gen --backend=lean` (the Lean it generates, or its refusal),
in a folder whose imports resolve, so an error names the construct and not a missing module. `lsc` exiting 0 is not the
answer on its own: read the Lean it generated, since some TypeScript it accepts means something else in Lean.

### Search structurally with `ast_grep`

Where the `ast_grep` tool is available, prefer it to text search for TypeScript declarations, mutating calls and
multi-line shapes (and Lean theorems in the `.lean` files beside them). One pattern per call (`$NAME` is one node, `$$$`
any run); `//@` contracts are comments, so read those with `report` or text search. Parse warnings mean matches may be
missing: read the warned lines.
- TypeScript (`.ts`): `export function $NAME($$$): $RET { $$$ }` (exported typed functions) and `$ARR.push($$$)` (mutating array calls, single- or multi-argument, to audit for closure or module-state capture)
- Lean (`.lean`): `theorem $NAME $$$` and `lemma $NAME $$$` (theorems and Mathlib lemmas in `.spec.lean` and `.proof.lean` files)

## A state machine in place

A screen's reducer or store, or a connection's lifecycle, is proven on the TypeScript itself: the invariant is the
contract of the transition function, `//@ requires` on the incoming state and `//@ ensures` on the result, and the
initial state satisfies it.

For example:

```ts
type Mode = "editing" | "submitting" | "failed" | "done";
type State = { mode: Mode; inFlight: number };
type Event = { kind: "submit" } | { kind: "reply"; ok: boolean } | { kind: "retry" };

export function initial(): State {
  //@ ensures \result.inFlight >= 0 && \result.inFlight <= 1
  //@ ensures \result.mode === "submitting" <==> \result.inFlight === 1
  return { mode: "editing", inFlight: 0 };
}

export function step(s: State, e: Event): State {
  //@ requires s.inFlight >= 0 && s.inFlight <= 1
  //@ requires s.mode === "submitting" <==> s.inFlight === 1
  //@ ensures \result.inFlight >= 0 && \result.inFlight <= 1
  //@ ensures \result.mode === "submitting" <==> \result.inFlight === 1
  if (e.kind === "submit" && s.mode === "editing") return { mode: "submitting", inFlight: 1 };
  if (e.kind === "reply" && s.mode === "submitting") return { mode: e.ok ? "done" : "failed", inFlight: 0 };
  if (e.kind === "retry" && s.mode === "failed") return { mode: "submitting", inFlight: 1 };
  return s;
}
```

This covers every order of events: `initial` establishes the invariant, and `step` keeps it for any event from any state
that has it, so by induction it holds after every sequence of clicks, replies, failures and timers, however they
interleave. That is the safety a model checker would explore, proven on the code that ships. State the invariant over
what the person sees and can do (at most one request in flight, "submitting" exactly while one is), and prove the
transition function that computes the next state. It makes no calls of its own: it returns each request, timer and
store write as effect data, a thin unproven shell outside the unit runs them, and their results come back as events.
List the shell in the plan as a trusted boundary with tests. Never make a request, a timer or a store an `//@ extern`,
since `lsc` would take it as pure. Instead of a transition that sends the request itself:

```ts
//@ extern send
declare function sendContract(): void;

export function step(s: State, e: Event): State {
  if (e.kind === "submit" && s.mode === "editing") {
    send();
    return { mode: "submitting", inFlight: 1 };
  }
  return s;
}
```

return the request as data, and let the shell send it and pass the reply back as an event:

```ts
type Effect = { kind: "send" } | { kind: "none" };

export function step(s: State, e: Event): { state: State; effect: Effect } {
  if (e.kind === "submit" && s.mode === "editing") {
    return { state: { mode: "submitting", inFlight: 1 }, effect: { kind: "send" } };
  }
  return { state: s, effect: { kind: "none" } };
}

// screen.ts, outside the unit: the shell runs each effect, and each reply comes back through step.
const next = step(state, event);
state = next.state;
if (next.effect.kind === "send") void post().then(ok => dispatch({ kind: "reply", ok }));
```

A SPOT pins a short story: from `initial()`,
`submit` then a failed `reply` gives `"failed"`. A transition that breaks the invariant is a bug to report, never a reason
to weaken it.

Whether `lsc` takes the screen's code is what its source and a probe say on that code; when it refuses, the whole screen
goes to a TLA+ model and the plan carries the refusal. Keep the state in the transition function's parameters and result:
a store kept in module-level variables is refused before `lsc` is asked, so prove the transition function it calls and say
the store itself is outside the proof. What no transition's contract states, such as another tab on the same state or a
reply that must eventually come, is a separate `protocol` unit in TLA+ beside the owning source.
