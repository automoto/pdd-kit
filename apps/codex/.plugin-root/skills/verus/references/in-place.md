# Proofs in place: the crate, its spec module, TRUSTED comments and proof-oriented tests

Part of the [verus](../SKILL.md) skill. Read it when you set a crate up for Verus, write a plan's contracts and SPOTs,
gate a build, share a crate with other plans built in parallel, or move an older project's verified code back into its crate.

## Where everything goes

The user's crate is the verified crate. The function people run is the function Verus proves, so each contract sits on
it, in its own file, and plain `cargo build` erases the ghost code. Nothing goes in a folder of its own: no `verified/`,
no trust file, no copied code.

| What | Where | Why there |
|---|---|---|
| A function's `requires`, `ensures`, invariants, `decreases` and proof hints | On the function, inside `verus! { … }` where it already is | The proof is about the code that ships, and a reader finds the promise beside the code |
| A plan's stub before the proof | The same function with its contract and `#[verifier::external_body]`, real body kept (`unimplemented!()` for code not written yet), with its `// TRUSTED:` comment | `check` accepts it; the prover removes `external_body` and its comment and proves the body |
| Specs of outside types and functions (`external_type_specification`, `assume_specification`, `external_fn_specification`, `external_trait_specification`), spec functions and lemmas several files share | The crate's one spec module, `src/verus_specs.rs` (or `src/verus_specs/mod.rs`) beside the crate root, declared `#[cfg(verus_only)] mod verus_specs;` | A second spec of one type anywhere in the crate is a duplicate, which the verifier refuses where its source has that check (`git grep -n 'duplicate specification'` in the checkout `pdd-kit tool verus source` makes), so there is one place for them, and only the verifier compiles it |
| Why each assumption is safe | A `// TRUSTED: <why>` comment directly above it, where it is written | The reason sits with the assumption, as Rust's `// SAFETY:` comment sits with an `unsafe` block, and no shared file collects them |
| SPOTs and their refuted variants | The crate's own tests: its inline `#[cfg(test)]` module or `tests/`, each a `#[test]` inside `verus!` marked `pdd_spot` | One test is both proved by Verus and run by `cargo test`, and the project keeps its own structure |
| The trust gate CI runs | `.github/pdd-kit/trust-gate.mjs`, run as `node .github/pdd-kit/trust-gate.mjs verus` | Under `.github/`, beside the CI workflows, never in a crate; one file serves every in-place backend the project uses |

A file that uses a spec function from the spec module imports it with `#[cfg(verus_only)] use crate::verus_specs::…;`.
A `#[cfg(verus_only)] use` may also import spec and proof functions by name from any module or verified crate, since the
build erases them, and traits whose every method is one (vstd's `FutureAdditionalSpecFns`); the check reads each name's
full path in Verus's log. A `use` brings in everything at its path, so nothing else may sit there: the check fails a
path that also holds a function that runs, a type, a type alias, a const, a module or a macro, asking the plain build
what it finds there. It may not import a type, a trait with a method that runs, or a function that runs, rename with
`as`, or use a glob other than `::vstd::prelude::*`, written with its leading `::` (a bare `vstd` is whatever the
module names so first): import those for the build too. Verus's log names another crate's items by its library's name,
so `::vstd`, and the first name of a path to another crate's trait, must be that crate itself: the vstd dependency
`cargo verus new` writes, and a dependency the manifest doesn't rename, with no `extern crate … as <name>;` rebinding
the name. Code outside `verus!` stays plain Rust that Verus ignores, and verified code can't call it until it has a
contract.

`pdd-kit tool verus scaffold --crate <dir>` sets a crate up: the `vstd` dependency the installed `cargo verus new` writes,
`verify = true` under `[package.metadata.verus]` and the lint that allows the cfgs Verus and the proof-oriented tests use,
in `Cargo.toml`; the spec module and its declaration after the doc comments and inner attributes the crate root opens with.
It writes nothing else and nothing outside the crate, and changes nothing that is already there. No toolchain file goes in
the crate: Verus runs on the Rust channel its release names, which setup installs beside the crate's own.

## Every assumption carries its reason

The trust account is every assumption the proofs of this crate rest on, wherever in the crate it is written: in the spec
module or any other file, test code included. A verified crate it depends on has its own account. Each assumption needs
its own `// TRUSTED: <why>` line at the place Verus or rustc reports it, in the run of comment lines and attribute-only
lines directly above it (a blank line or a line of code ends the run), saying why it is safe to take on trust. Each
TRUSTED line is one item's: two trusted items written on one line need a line each, and a line no item takes is stray
and fails. A place outside the project, in build output, or that can't be read, fails. These need one:

- every `external_body`: on a function, on a type (which makes the type opaque), and on a const or a static whatever
  mode Verus gives it, since code that runs reads its value; an `external_body` spec function, like an `uninterp` one,
  states nothing and needs none;
- every `assume_specification`, `external_fn_specification`, `external_type_specification` and `external_trait_specification`,
  your own specs of standard-library types and functions among them, since Verus takes them on trust like any other;
- every `exec_allows_no_decreases_clause`;
- every trait impl Verus doesn't verify, of a trait Verus knows (one declared in `verus!` or given a spec by vstd or
  the project, such as `Clone`, `PartialEq`, `From` or `Future`) or of a trait rustc uses on its own (each trait with a
  `#[lang = …]` item, or an auto trait, in the standard library's own source of the toolchain Verus runs on, read when
  the account runs; setup installs that source, rust-src), whatever type it is for and whether or not verified code
  calls it: code reaches such an impl in ways no call graph shows (an operator, a `for`, a `?`, an `.await`, a drop,
  `main`'s `Termination`, a thread's `Send`, a generic function's trait bound);
- every `unsafe impl`, whatever its trait and wherever it is written, inside `verus!` too: it is an axiom no checker
  can make good, such as `unsafe impl Send for T {}`.

  Each of these impls is read from what the build compiles, wherever it is written: in a module, a function's body or
  a const block, under a `use … as` that renames its trait. Whether Verus verified one comes from what the compiler
  resolved, never from where the impl sits or a line number: each impl path in Verus's log whose methods all start
  inside the impl's exact span (and in no impl written inside it) belongs to that impl alone, and the impl is verified
  when each of its copies (one per call of the `macro_rules!` it is written in) takes one such path of its trait and its
  Self type, with a method of any mode (a spec one counts, as a `View` impl's) and every function of the copy the build
  compiles. So an impl inside `verus!` that Verus's log shows it didn't verify (one a `macro_rules!` there writes, or one
  under `cfg_attr(…, verifier::external)`, can be one), one written on the line of an impl Verus verified, and one with no
  method in the log (a marker impl, one of associated types alone, or one that only inherits default methods) are trust. An impl of
  any other trait needs none, since verified code can't call it. A verified generic function that unverified code calls with a type whose impls break the trait's contract is
  the ordinary call boundary, like a `requires` no one checks.

  An impl rustc's built-in derive writes needs no comment: the proofs trust the compiler anyway, so the account counts
  it as the compiler's and lists it as compiler-trusted, naming the derive and the built-in macro. That takes all of:
  no source writes its text (it comes from the expansion alone); it is marked `#[automatically_derived]`; the struct,
  enum or union it is for is defined in the same enclosing brace (its module's body, never a function's body, a const
  block or another module), right before it, with a `#[derive(…)]` in its source; its tokens equal what rustc's
  built-in derive writes for that definition, run on it alone with nothing imported; the edition isn't 2015; and
  rustc's own record of the expansion that holds the impl shows that the derive written there wrote it, that this
  derive is the macro rustc means by that name where nothing is imported, run under rustc's built-in `derive`
  attribute, and that no other attribute macro ran from that place. That covers every trait rustc derives (`Clone`,
  `Copy`, `PartialEq`, `Eq`, `PartialOrd`, `Ord`, `Hash`, `Debug`, `Default`, and the `StructuralPartialEq` and
  `unsafe impl TrivialClone` they add), on any type, inside `verus!` or not. A derive that only shares a built-in's
  name is never the compiler's, even when it writes the built-in's exact tokens: a proc macro's (`use other::Clone;`,
  or a re-export of one), a built-in renamed (`use core::clone::Clone as Dup;`), one under an attribute macro imported
  as `derive`, and one a `macro_rules!` body writes. When such a derive writes the built-in's trait, the account names
  the macro rustc ran for it, or the attribute that ran it. On a type declared in `verus!`, an impl such a derive
  marks `#[automatically_derived]` (a renamed built-in always does, and most derive macros do) is forged and fails
  whatever its comment: derive the built-in under its own name, or write the impl by hand inside `verus!`. Anywhere
  else its impls need a comment like any macro's. These checks read two expansions of the crate and take its macros to
  write the same code each time: a proc macro that writes the built-in's exact tokens in one and lets the built-in run
  in the other passes for it, with the built-in's code. To see what the installed rustc records for a derive, expand
  one target with `cargo rustc --lib -- -Zunpretty=expanded,hygiene -Zverbose-internals` (or `--bin NAME`), with
  `RUSTC_BOOTSTRAP=1` and the toolchain `verus --version` names, and read each `Derive` entry's `macro_def_id` and
  `call_site`. An impl marked `#[automatically_derived]` whose text a source writes (a `#[$a]` in a `macro_rules!`
  body or the crate's own `macro_rules!` derive among them) is forged and fails whatever its comment, and so is one
  that isn't the compiler's on a type declared in `verus!`, where the verifier reads the mark as a derive's: read
  where it does, and for which types, at the installed version
  (`git grep -n automatically_derived -- source/rust_verify/src`). On any other type, one an
  `external_type_specification` gives a spec among them, it is a macro's impl like the rest (typed-builder marks the
  `Clone` of the builder a UI framework's component gets, and thiserror its `Display`).

  The comment sits where the impl is written: on a hand-written impl, on the impl in the `macro_rules!` body that
  writes it, or, for an impl a macro writes beside an item (a derive, an attribute such as a component's, a macro call),
  above that item: the impl sits in what the build expands that item to, between its place and the next item's. Where
  several trusted impls are written at one place, each needs a line of its own naming its trait with its type
  arguments, `// TRUSTED(From<u8>): <why>`, by its last segment or its path; two impls of one trait take a line each. A
  line for an impl another item's expansion holds covers nothing here and is stray. An impl no item's expansion holds,
  or one between items whose places a macro dropped or moved, fails: write it by hand.
- an attribute the build alone applies, `#[cfg_attr(not(verus_keep_ghost), <attr>)]` on an item inside `verus!`, such as
  a UI framework's `component` macro or serde's `derive(Deserialize)` when a probe shows the installed Verus refuses it: its comment must name the
  attribute (for a derive, each trait it derives), and the account lists "the build applies #[<attr>] to <item>, which
  Verus doesn't see". One on a statement or an expression, one naming several attributes, and rustc's own (`cfg`,
  `cfg_attr`, `path`, `test`, `no_mangle`, `repr` and the like) are refused, and the crate as it ships must still build.
  A raw identifier is read as rustc reads it, by its plain name: `r#path` is `path`, and is refused like it;
- a module only the build compiles, `#[cfg(not(verus_keep_ghost))] mod <name>;`, for glue the installed Verus refuses,
  as a probe shows: the account lists it as unverified build-only code.
  Verified code can't reach it only as long as it holds no trait impl at all (a derive's or a macro's included, for any
  type, its own too), carries no linking attribute, is never glob-imported or renamed by a `use`, and shares its name
  with nothing the verifier compiles in its place; the check holds it to that on the build's expansion. Glue that needs
  a trait impl goes in a normal module, where the rules above apply to it;
- every `#[no_mangle]`, `#[export_name]`, `#[link_section]`, `#[global_allocator]`, `#[panic_handler]` and `#[used]`,
  which can change what verified code does at link or run time, however it is written: raw (`#[r#no_mangle]`), inside
  `unsafe(…)`, applied through `cfg_attr`, or inside its item (`#![no_mangle]` in a function's body). An attribute
  whose name the check can't read, such as a macro's `#[$attr]`, which may stand for any of them, needs its comment
  too;
- the crate's build script, `build.rs`, which runs before every build and can change what it compiles: its comment sits
  at the top of the file, and every plan's gate checks it.

A binary whose crate holds nothing Verus verifies (its log, read whole, shows no function or type of its own beside its
library's), such as a `main.rs` that starts the server, is unverified glue: the account lists it as trusted as a whole
and doesn't compare what the build and the verifier compile there. The moment it holds one verified item, the
comparison applies. A library is never glue, and a crate in which no target holds anything Verus verifies fails: an
account with nothing to check proves nothing.

A `#[automatically_derived]` written by hand, raw or through `cfg_attr` too, fails whatever comment it has: nothing
written by hand may pass for a derive's own impl.

A `Drop` impl Verus doesn't verify on a type of the crate that Verus knows is one of the impls above; the account also
checks that the build compiles one for that type, by the type's full path, since verified code runs it wherever it
lets such a value go.

An `assume`, an `admit` or an `assume_termination` is never trust: it fails the account whatever comment it has, in code
and in tests alike, however a macro wrote it. Prove the fact instead, or, when it truly can't be proved, make the
function it is in an `external_body` with a contract, which is trust with a reason. Verus adds an
`assume(has_resolved(…))` of its own where a `&mut` value goes out of use, which needs nothing; since a macro can write
one that looks the same, the account then runs Verus with `--no-cheating` to find any the crate wrote, and fails a
function marked `#[verus::trusted]` that holds one, as that attribute lets `--no-cheating` accept it. Where the crate has
an opaque spec of an outside type (`external_type_specification` with `external_body`), that run marks the spec, and the
crate's own type it is of, `#[verus::trusted]` in a copy, so keep the spec a plain `struct ExT(T);` and that type free of
blocks, `=`, macro calls, `where` and generic bounds, naming none of the crate's other types outside `verus!`, and
neither carrying a derive or attribute macro but rustc's own derives.

```rust
// TRUSTED: reads the system clock, which no proof can model; tested against the clock in tests/clock.rs.
#[verifier::external_body]
pub fn now_ms() -> (r: u64) { /* … */ }
```

A `// TRUSTED:` comment that sits on none of these is a mistake too. Plain functions and types outside `verus!` need no
comment: verified code can't call them until they have a contract, and that contract needs one. An `uninterp spec fn`
(or a spec fn marked `external_body`) needs none either: it states nothing, so it assumes nothing, and what the proofs
assume of it is in the contracts that mention it, which carry the comments. vstd's own specs are the
toolchain's, and need none.

`pdd-kit tool verus trust` prints the account and checks it, and exits `1` unless it is justified. It also expands the crate twice with rustc's own
`-Zunpretty=expanded`, once as the plain build compiles it and once as Verus does, both with the Rust Verus runs on, and
compares the expanded items, excluding the spec module, ghost items, and their `use` lines. In both expansions,
`rustc` applies `cfg`, expands macros, and follows `#[path]` and `include!`. The account also checks Cargo and linker
settings and refuses a build script that looks for the verifier. These checks don't replace verification of the code. The one difference it takes is an attribute the build alone applies that a TRUSTED comment
names: it removes exactly those attributes in a copy of the project, and the build's expansion of the copy must hold
the verifier's items, so they are the only difference. One attribute per `cfg_attr`, on an item inside `verus!`; a
list of them, the inverse `cfg_attr(verus_keep_ghost, …)`, or a comment that names another attribute fails. It refuses a spec of outside code written outside the spec module, and a macro defined in
the spec module. It ends with `trust account: justified` only when all of that holds. `--files <file,...>` limits the
TRUSTED comments it checks to the files one plan owns; every other check covers the whole crate every time.

The compiler is part of what the proofs trust. When the crate's own build uses another Rust than Verus's (its
`rust-toolchain.toml`, or the machine's default), the account notes that the shipped binary is built by that rustc while
the proofs were checked with Verus's, and to pin Verus's in `rust-toolchain.toml` to make them the same.

Verified code can't use a `const` or a `const fn` written outside `verus!`, even where it needs a constant (an array
length): Verus refuses it as code it ignores. Declare it inside `verus!`, where it is checked like the rest.

## Proof-oriented tests: SPOTs

A SPOT is a test that Verus proves and `cargo test` runs, as Dafny's `{:test}` methods are. It calls the code on concrete
inputs and states the answer with `vstd::pervasive::runtime_assert(cond)`, whose `requires cond` Verus must prove from the
callee's `ensures` alone, so the proof shows the contract is strong enough to pin the answer, and the run shows the real
code gives it. Put them in the crate's own tests, with the test module outside `verus!` and `verus!` inside it. That
shape works whatever the installed Verus makes of a `#[cfg(test)]` module written inside `verus!`; probe that one
before you use it:

```rust
#[cfg(test)]
mod spots {
    use super::*;
    use vstd::prelude::*;
    use vstd::pervasive::runtime_assert;

    verus! {

    /// pdd_spot: three goes to four.
    #[test]
    fn spot_inc_three() {
        let r = inc(3);
        runtime_assert(r == 4);
    }

    /// pdd_refute: the contract doesn't allow five.
    #[cfg(pdd_refute = "inc_three_is_five")]
    #[test]
    fn refute_inc_three_is_five() {
        let r = inc(3);
        runtime_assert(r == 5);
    }

    } // verus!
}
```

Mark each with a doc line, `/// pdd_spot: <what it pins>`. A refuted SPOT, one Verus must reject, carries
`/// pdd_refute: <why it must fail>` and `#[cfg(pdd_refute = "<name>")]`, which is off by default, so neither the build nor
`cargo test` sees it. The check verifies the crate with its tests (`cargo verus verify --lib --tests`), then turns each
refuted one on alone (`-- --cfg 'pdd_refute="<name>"'`) and requires Verus to reject it: a refuted SPOT that verifies means
the contract allows the answer it was written to rule out. For a value whose `==` Verus reads through a derived
`PartialEq` (a `Result` of a type that derives it), match on it and assert on its parts:
`match r { Ok(v) => runtime_assert(v == 6), Err(_) => runtime_assert(false) }`. Client proofs, which show a caller can use
a contract, are proof-oriented tests too, in the same place.

## The plan's gate and CI

The prove command `pdd-kit tool verus knowledge <file>` prints is a plan's gate: Verus verifies the crate, then `trust`
checks the whole account with `--files` naming the plan's own files and the spec module. CI runs the same checks for
every crate with `[package.metadata.verus]`, over every file, with `node .github/pdd-kit/trust-gate.mjs verus`, which
runs the code of `trust` with Node.js, cargo and Verus alone; write it with `pdd-kit tool verus trust-gate` and again
whenever pdd-kit or the Verus release changes. `trust`, the prove command and the CI gate all exit `1` on an unjustified
account.

## Several plans in one crate

Plans that share a crate may build in parallel, each on its own branch, merged without the checks running again on the merge.
Two builds that each create the spec module, or each declare a spec for the same outside type, each pass alone; once both
merge, the crate holds the duplicate spec the verifier refuses (above). So the spec module, with the spec of every outside type two plans use and its
TRUSTED comment, is made once, before any build starts: whoever coordinates the plans writes every outside type's spec
every plan needs, used by one plan or by several. `trust` lists the outside specs the crate declares; that list is
what a build checks. A build then:

- writes contracts on its own functions, and the TRUSTED comments of its own assumptions where they are;
- never writes into the spec module, and never redeclares a spec it has;
- stops on a blocker naming the coordinating plan when it needs a spec the module lacks: that spec is the coordinator's
  to add, never the build's;
- never compiles another unit's code out, and never edits another plan's files.

No shared trust file exists, and no build writes the spec module, so parallel builds never write one file.

## Moving an older project in place

An older project may prove a copy of its code in a crate under `verified/verus/` and have the host call that copy, with a
`trusted.txt` beside it. Its check still runs: `trust --expect trusted.txt` compares that crate's account with its list,
and CI does the same for a crate with a `trusted.txt`, with the project's `node .github/pdd-kit/trust-gate.mjs verus`:
write it with `pdd-kit tool verus trust-gate`. To move it, put each function's contract and proof on the function in
the user's crate, the outside specs and shared lemmas in the crate's spec module, a TRUSTED comment above each assumption,
and the SPOTs in the crate's tests. Keep the copy until the in-place version proves, then remove the crate under
`verified/verus/`, its `trusted.txt` and the host's dependency on it, so the code people run is the code that was proved.
