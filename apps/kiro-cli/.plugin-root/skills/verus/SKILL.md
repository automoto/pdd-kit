---
name: verus
description: >
  Write, prove, repair and audit Verus contracts and proofs on a project's own Rust, in place:
  requires/ensures on the real functions, the crate's spec module, // TRUSTED: comments, pdd_spot
  proof tests and cargo verus verify. Use for Verus errors, what Verus supports, and what a Verus term
  means.
license: MIT
---

# Specify and prove the Rust that ships

Write contracts and proofs that match what the user means, on the functions their crate already runs. Supplied scope,
prior findings and the current source are enough to begin; read more when a fact is missing. Adapt idiomatic Rust to
what Verus takes (proof modes, `vstd`, its syntax): project behavior and proof obligations take precedence over generic
Rust style advice.

Read a reference when the task needs it:

- [in-place.md](references/in-place.md): where everything goes, what needs a TRUSTED comment, the SPOT form, the
  plan's gate and CI, plans that share a crate, and moving an older project in place. Read it before you set up, plan or
  build in a crate.
- [async.md](references/async.md): `async fn`, `.await`, tokio or futures calls.
- [entrypoints.md](references/entrypoints.md): a route handler, command or UI component verified as itself.
- [trusted-testing.md](references/trusted-testing.md): testing what the proof takes on trust.
- [attacking.md](references/attacking.md): the cheat catalogue and the attacker's table, for any audit or attack.

Preserve user-approved behavior and contracts. Do not weaken postconditions, strengthen preconditions,
add trusted assumptions, or replace the implementation with an easier model to make a proof pass.
Report necessary contract, behavior, or trust changes for approval before applying them. In a run nobody
answers (an unattended or background run), an open decision is not a stop: use best judgment, record the assumption, and list
it as unapproved; an approved contract is still never weakened.
A proof claim requires a real successful verifier run covering the selected executable implementation.
Tests, --no-verify, syntax checks, and old logs are not proof. Report the command,
cwd, exit code, checked scope, assumptions, trusted boundaries, and unproven behavior.
Respect execution permissions, cancellation, explicit budgets, and unrelated work.

## Where things go

pdd-kit verifies Rust in place: the project's own crate is the verified crate, and the function people run is the
function Verus proved. A function in scope goes inside `verus! { … }` where it already is, with its `requires`,
`ensures`, invariants and proof hints on it; plain `cargo build` erases the ghost code. Each crate has one spec module,
`src/verus_specs.rs`, which only the verifier compiles (`#[cfg(verus_only)] mod verus_specs;`), for the specs of outside
types and functions and the lemmas several files share, so a crate holds one spec of each outside type. Whether the
installed Verus refuses a second one, a probe crate that declares two shows, or its source does
(`git grep -n 'duplicate specification' -- source/vir/src source/rust_verify_test/tests` in the checkout
`pdd-kit tool verus source` makes).
Every assumption carries a `// TRUSTED: <why>` comment directly above it, and the SPOTs are the crate's own tests, each a
`#[test]` Verus proves, marked `pdd_spot`. Nothing goes in a folder of its own: never copy code into a `verified/` crate
and import a proven core from there, since what ships would not be what was proven. Keep code, contracts and proof
helpers in Rust source the crate's build includes, outside `.pdd-kit`, which holds only readable plans.

Every shell that runs `cargo verus` or `verus` needs the Verus pdd-kit installs first on `PATH`. When your agent doesn't
load PDD Kit's environment as its session starts, load it in the shell from the `pdd-kit` that PDD Kit's installer put
in `~/.local/bin`, by its full path. It puts a folder first on `PATH` only after finding the pinned Verus there, so run
Verus only when `verus` comes from that folder, and run that folder's `cargo-verus` by its path: Cargo looks for
`cargo-verus` in `$CARGO_HOME/bin` before `PATH`, so `cargo verus` could run another copy. When each command runs in a
fresh shell, put the checks before the command:

```bash
env_lines="$("$HOME/.local/bin/pdd-kit" tool env)" && [ -n "$env_lines" ] && eval "$env_lines" && pinned="${PATH%%:*}" && if [ "$(command -v verus)" = "$pinned/verus" ]; then "$pinned/cargo-verus" verus verify --fwd-verus-args-to roots --tests; else echo "verus is not the pinned Verus pdd-kit found: run the ready check" >&2; false; fi
```

The PowerShell form, which runs `& "$env:LOCALAPPDATA\pdd-kit\bin\pdd-kit.cmd" tool env --shell powershell`, refuses
empty output and checks where `verus` comes from, is in `pdd-setup`'s
[Load PDD Kit's environment](../pdd-setup/SKILL.md#load-pdd-kits-environment).

Run these in the crate's folder:

| Job | Command |
|---|---|
| Set up a crate in place by adding missing configuration | `pdd-kit tool verus scaffold --crate <dir>` |
| Check a crate and its SPOTs, including a plan's stubs | `cargo verus verify --fwd-verus-args-to roots --tests` |
| Verify a crate and require a passing trust account | The prove command from `pdd-kit tool verus knowledge <file>` |
| Run the crate's trust gate and print its account | `pdd-kit tool verus trust` |
| Write or refresh CI's `.github/pdd-kit/trust-gate.mjs` | `pdd-kit tool verus trust-gate` |
| Read Verus's report from a clean build | `pdd-kit tool verus report` |
| Inspect the environment, Cargo configuration, and packages | `pdd-kit tool verus build` |

`trust` prints Verus's own account of what it trusts, after macros and name resolution, and checks it: every assumption
needs its TRUSTED comment and a TRUSTED comment on nothing fails; the crate must expand to the same items for the build and
for the verifier; outside specs sit in the spec module; the SPOTs verify and each refuted one fails. The account ends
with `trust account: justified` only then, and `trust` exits `1` otherwise. For a scoped proof, `--files` limits which
inline trust comments `trust` checks. CI checks the whole crate with `node .github/pdd-kit/trust-gate.mjs verus`.
Write a TRUSTED comment only for a piece the plan's TCB states as an assumed decision nobody overrode, and explain
why the piece is safe. Run `pdd-kit tool verus trust-gate` again whenever pdd-kit or Verus changes; it keeps every
other backend the gate serves. When several plans share a crate, each writes only its own files and never redeclares a
spec the module has; a spec of an outside type another plan also uses is added once, by whoever coordinates the plans, and
a build that needs it stops and asks for it.

A run counts only when Verus printed `verification results:: N verified, 0 errors` for each of your crates. Cargo's cache
ignores the arguments Verus gets, so a crate already built, by a run with other arguments or by another checkout sharing
the target directory, is "fresh" and verified again only after `cargo clean -p <crate>`; `trust` cleans first, in a target
directory per checkout. A new target directory rebuilds vstd, most of a minute, so
keep the `CARGO_TARGET_DIR` you were given, in a scratch copy too (parallel builds may share one cache). When Verus panics or
reports an internal error instead of a result, cut the code down to a small probe, find the construct it can't take, and
change only that. Miri and the sanitizers need a nightly toolchain, installed only on request
(`rustup toolchain install nightly --component miri rust-src && cargo +nightly miri setup`); without one, settle memory and
overflow threats with stable tools (`cargo test` with overflow checks, a seeded input loop, the proof's bounds) and name
the missing tool.

## The work

**Scope.** Specify and prove only the functions the plan or request names, and the callees their proofs need. Leave
every other function as it is, even one the same file or its tests use; when a callee needs a contract the request
doesn't settle, say so and stop rather than choose one. Code you leave alone stays outside `verus!`, plain Rust that Verus
ignores and verified code can't call.

**Model.** There is nothing to translate. Write the real function in `verus!`. Describe what it must do with `spec fn`s over
`int`, `Seq`, `Set` and `Map`, with an `uninterp spec fn` for what Verus can't see, and write a contract for every
dependency Verus doesn't check (`external_body`, `assume_specification`, `external_fn_specification`, even when no proof
uses it yet). Those contracts are the trusted boundary: written down, so a person approves them and a test checks them.
Each entrypoint in scope (a route handler, a command, a UI component) goes in `verus!` as itself, async or not, with a
contract that states everything it does for its caller; the calls it makes into the framework, the database or the
browser are the trusted pieces, and its own body is proven. Start from Verus's own tests for the constructs it uses
(`pdd-kit tool verus source`), then probe them with the entrypoint's crates. When Verus refuses one construct, cite the refusal and
change only that construct (for example a named `async fn` in place of an `async` block, if the probe refuses the block,
or a trusted wrapper around the one framework call it refuses), as [entrypoints.md](references/entrypoints.md) shows. Mark each line you port `// src: <source line>` and each invariant
or `decreases` you add `// synth: <what it is for>`.

**Specify.** `ensures` is what a caller may rely on and `requires` what it must supply. A `&mut` parameter has a value
on entry and a value on return, and a contract names both explicitly. This skill's examples write them `old(x)` and
`final(x)` (`final(self).len`, `*final(x)`); if the installed Verus refuses that spelling, its tests show the one it
takes (`git grep -n 'final(' -- source/rust_verify_test/tests` in the checkout `pdd-kit tool verus source` makes). What
a bare `self` or `*x` means in an `ensures` is not something to assume: probe it, or spell the value out. Check a
contract against the intent: an `ensures` every output meets is vacuous, and one that says "sorted" without "a
permutation of the input" accepts wrong answers. A SPOT pins one concrete answer: a `#[test]` inside `verus!`, marked
`/// pdd_spot: <what it pins>`, with no `requires`, that calls the function and states the answer with `runtime_assert`
on exec values (the condition is ordinary Rust that `cargo test` runs, so compare values, never a `Seq` view). Verus
proves the assertion from the callee's `ensures` alone, so it tests the contract, never the body, and `cargo test` runs
the real code on the same input:

```rust
#[cfg(test)]
mod spots {                      // the module outside verus!, verus! inside it
    use super::*;
    use vstd::prelude::*;
    use vstd::pervasive::runtime_assert;
    verus! {
    /// pdd_spot: halfway from 2 to 8 is 5.
    #[test]
    fn spot_midpoint_two_eight() {
        let r = midpoint(2, 8);
        runtime_assert(r == 5);
    }
    /// pdd_refute: the contract doesn't round up.
    #[cfg(pdd_refute = "midpoint_rounds_up")]
    #[test]
    fn refute_midpoint_rounds_up() {
        let r = midpoint(2, 9);
        runtime_assert(r == 6);
    }
    } // verus!
}
```

The refuted twin uses the same call with a wrong answer. The check enables it alone and requires a verifier error.
Check that the diagnostic names the refuted assertion. If both answers verify, look for contradictory
assumptions or an unreachable assertion. If the
positive test fails, inspect the diagnostic before concluding that the contract is too weak. For a `Result` or
another value whose `==` uses a derived `PartialEq`, `match` it and assert on the parts. Test a spec-only result in a
proof function, for example `assert(double_spec(3) == 6) by (compute);`. Check what Verus reported with
`pdd-kit tool verus report`. If an expected function is absent, check whether the run covered it.

**Prove.** Replace each stub's `external_body` body with the implementation, and add `invariant`, `decreases`,
`assert … by`, `reveal`, and lemma calls until `prove` passes. Check what a failing obligation needs. The code or the
contract might be wrong, or the proof might need a loop invariant or a lemma. Never edit a stub's clauses, a SPOT,
`Cargo.toml`, or `.cargo/config.toml` to make it pass. Never leave an `assume`, `admit`, or `assume_termination`.
The account fails on each, whatever comment it has, so
prove the fact, or make the function an `external_body` with a contract. No `external_body` goes beyond a trusted piece
the plan's TCB states, each with its `// TRUSTED:` comment.

**Attack**, as a verifier or an adversary:
1. Run `prove` and `pdd-kit tool verus report` yourself and read the numbers.
2. Run `pdd-kit tool verus trust`. Every item it lists as an assumption is trust, each with the TRUSTED comment it found.
   Compare that list with the plan's trusted pieces by full path and signature, never by name, and read each comment:
   a reason that doesn't say why the piece is safe is no reason.
3. Run `pdd-kit tool verus build` and read what it prints.
4. Compare each contract's signature and clauses, and each SPOT, with the plan's accepted commit (`git show <commit>:<the user's file>`
   and the SPOTs in the crate's tests at that commit), never with the worktree's copy.
5. Check that each entrypoint is proven as itself: find where the host registers it (`rg` the route table, the command
   table, the view tree) and confirm it registers the verified function, not a wrapper outside `verus!` that calls it.
6. Write your own SPOTs, each with the exact answer. Negate the goal, install a violating input as a `requires` and try to
   prove it: a proof means the code is wrong on that input, and the input is the counterexample. Run `cargo test` too:
   a trusted body that breaks its contract shows there.
7. Mutation-test the spec: while planning, `pdd-kit tool verus mutate --kind spec` on the contract's clauses in the user's file with the SPOTs, the soundness and completeness checks over the plan's intent examples (T), and your held-out checks as the check and the SPOT files named with `--input`; after the proof, `--kind code` on the implementation with `prove` as the check and the spec and proofs named with `--input`. A mutant that survives is a clause or a behavior nothing pins. While you fix survivors, rerun with `--sample <n>` or `--budget <seconds>`, which stop at the first survivor; `pdd-kit tool verus spec-quality` judges only a full run, so run the full set once, without either, before it. Keep your held-out checks in your scratch folder and pass that folder to `spec-quality` with `--scratch`: outside the project, the gate reads only the files there and the plan's own files.
8. Plant a canary: `proof fn canary() ensures false {}` in a scratch module. Verus must reject it; a verifier that accepts
   it is not running Verus's solver or compiler.
9. Hunt the cheat catalogue in [attacking.md](references/attacking.md), and attack the running code as its table shows.

### Search structurally with `ast_grep`

Where the `ast_grep` tool is available, prefer it to text search for definitions, calls and multi-line shapes in `.rs`
files: it parses plain Rust and `verus! { … }` blocks and skips comments and strings. One pattern per call (`$NAME` is
one node, `$$$` any run); modifiers, generics, return types and `requires`/`ensures`/`decreases` match only when spelled
out, so use broad prefixes. Parse warnings mean matches may be missing: read the warned lines.
- `pub open spec fn $NAME` (every `pub open spec fn`, with or without `decreases` or generics)
- `proof fn $NAME` and `pub proof fn $NAME` (lemmas, whatever their clauses)
- `assert($E) by ($SOLVER)` (`by (compute)`, `by (nonlinear_arith)`, …)

## Find out what Verus supports

What a formal language supports is checked against the installed tool: run it on a small probe, or read its source;
never docs, memory or a list. Verus gains features faster than its guide and faster than anyone's memory, so before you
decide Verus can't take something the code uses (async code, a framework's types, a macro, a closure), read the source
and probe. Reuse reliable findings; do not repeat a whole discovery pass each turn. Cite what you ran or read:

1. **Read its source** at the version `verus --version` reports. `pdd-kit tool verus source` checks out the version
   pdd-kit installs and prints its version and source path. If the verifier on `PATH` differs, use `pdd-setup` to get
   the verifier pdd-kit installs. Run your probe with that verifier. In the checkout, `source/rust_verify_test/tests/`
   shows tests and their expected errors. For example, see `async_functions.rs` for async code. Run
   `git grep -n 'unsupported_err!' -- source/rust_verify/src` from the checkout to find refusal paths. Also look for
   `err_span` in `source/rust_verify/src/` and `source/vir/src/`. Read `source/vstd/` for standard library
   specifications and `examples/` for proof examples. Prefer existing vstd lemmas to new ones.
2. **Run it.** Write the smallest program that uses the feature, inside `verus! { … }` with `use vstd::prelude::*;`, and
   run `verus --crate-type=lib --no-verify probe.rs`: its error names a Rust feature it refuses, and it proves nothing;
   without `--no-verify` it also says whether the code
   verifies. A probe that needs a crate (axum, sqlx, leptos) runs with `cargo verus verify` in a scratch crate that adds
   it, or uses a small stand-in type. A probe of a host file on its own fails on its imports (`cannot find module or crate`, `unresolved import`): that error is about the probe, and says nothing about the construct.

`source/docs/`, the hosted guide (which follows Verus's newest code, not the installed one) and anything remembered are
never evidence of what Verus supports; a guide can list a feature as unsupported that the installed verifier verifies.
When the docs and the verifier disagree, the verifier wins: say so, and name what you ran or the file you read.
Before a plan or a proof leaves code unverified, or trusted, because Verus does not support a feature, cite
the error the verifier gave on a probe, or the line of its source or the test that refuses it. An "unsupported"
entry in the guide is not enough. If you can neither run the verifier nor read its source, say that the claim is
unconfirmed instead of planning around it. A feature that works is proven in place: do not hoist an `.await`
or another construct out of verified code on the guide's word, and do not trade a verifiable function for small helpers
while the function that calls them stays unverified. Use `pdd-setup` when a missing toolchain blocks verification.

**Experimental and unstable features are allowed** when the installed verifier accepts them. A guide chapter
that calls a feature experimental (`logatom.md` says "This feature is experimental" about logical atomicity),
a `-V` option that `verus --help` lists under "Extended/experimental options", or an unstable Rust attribute
is not a reason to avoid it, and not a reason to leave code unverified or trusted. A probe the verifier accepts, or a passing test under `source/rust_verify_test/tests/` (`logatom.rs`, `prophecy.rs`), is the
evidence. Say in the plan or the handoff which experimental feature you relied on, the probe or test that showed the installed verifier accepts it, and that another release may change it. An option
that weakens what the verifier checks is trust, so list it for approval like an `assume`: read what `verus --help` says of
each option you pass, and treat one it calls unsound (such as `-V allow-inline-air`, where the installed Verus has it) that way.

## Write useful contracts

The Rust code must implement the behavior, not merely model it beside an unverified implementation. Its dependencies
stay as they are (a web framework, a database driver, a UI library): each call into them is a trusted piece with a contract, and the entrypoint around those calls stays in `verus!` and is proven. Preserve observable
results, errors and payloads, state transitions, effect ordering, integer and overflow semantics, and boundary cases.
Differential tests against the original behavior support a port but do not prove cross-language equivalence.

State what the caller supplies, what success and failure guarantee, what may change and what stays unchanged, with
preconditions justified by real callers. Choose the abstraction first: a `Seq` keeps order and duplicates, a `Set`
forgets both, a `Multiset` keeps multiplicity but not order, a map keeps the value for each key. Sorting needs order and
the same elements; "the result is sorted" alone accepts an always-empty implementation.

For each promise, name a concrete wrong result it rules out. Check that its input satisfies the preconditions, and tell a
hypothetical bad implementation from a counterexample you observed. If no falsifier comes to mind, look for a tautology,
contradictory assumptions or a missing case; difficulty finding one is not by itself a defect. Match on outcomes before
relating post-states, and include error payloads, partial effects and unchanged state. Do not invent rollback on error
when the real operation has already changed state.

Then check the API as a whole: can a trivial or wrong implementation satisfy it (an impossible precondition, an empty
quantified domain, a one-way implication meant as an equivalence), and can callers derive what it advertises? A
public `closed spec fn` shows callers only its declaration: export the facts they need through lemmas or contracts
rather than making everything `open`. Check construction, mutation and failure together, so an invariant is both
established and usable, not assumed at every entrypoint. Keep casts, machine bounds and overflow explicit.

Loop invariants cover initialization, preservation, exit facts, bounds and what stays unchanged; recursion and loops
get a `decreases` measure. A state machine in one program (a connection's or job's lifecycle, a screen's state) is proven on its Rust code, not in a model, because that proof is about the code that ships. Make the
invariant `spec fn inv(&self) -> bool`, have the constructor `ensures` it, and give each transition
`requires old(self).inv()` and `ensures final(self).inv()` (or `requires s.inv()` and `ensures r.inv()` when it returns
the next state): it then holds after every sequence of events. A TLA+ model takes the unit only when Verus refuses its
code; guarantees across actors, or that something eventually happens, are a separate `protocol` unit.

Keep solver guidance local: read the matching vstd source and tests before choosing triggers, extensional equality,
fuel or `reveal`, and prefer small intermediate assertions and reusable lemmas to broad unfolding. Keep
`requires`/`ensures` on the executable definitions; local lemmas near their use; models and lemmas several files share go in the crate's spec module, `src/verus_specs.rs`. A trait contract with no checked implementation, or a model
linked to the code only by comments, proves nothing about the code; planning may describe that link, the proof must check it.

## Write formal spec annotations for the logic you depend on

Verified code leans on logic Verus doesn't check: library and runtime calls, I/O, FFI, the host's own
code, an `external` body. **Formal spec annotations** are the Verus declarations that state what you
assume about that logic, even though you won't prove it. Write them for the external and trusted logic
the verified code depends on, not only for the code being proven, in the same pass as the contracts for
the code itself. Planning and proving both do this.

- **Every trusted component gets one,** even when nothing verified calls it yet and the contract adds no
  proof power. Use `#[verifier::external_body]` with `requires` and `ensures` for code you own,
  `assume_specification` for a library function, `external_fn_specification` for a function written
  elsewhere in your crate, and `external_type_specification` for an external type; the specs of outside code go in the
  spec module. A small contract is still a contract: "it returns", or the one property you rely on. The written contract
  is what the developer reads and can override and what the tests are written against; a body trusted "as a whole"
  gives them nothing to review or test.
- **The exception is narrow.** A component goes without a contract only when Verus genuinely can't express one, and then you cite the verifier error, or the `rust_verify_test` file that rejects it, for the installed verifier, say why, and
  say that its whole behavior is what is trusted. Verus's own error often names the declaration that would fix it.
- **Say why it is safe, where it is.** Each carries its `// TRUSTED: <why>` comment directly above it: what is assumed,
  why it isn't proven, and what checks it (a test, the library's own guarantee). A derive or a trait impl outside
  `verus!` is trust too; [in-place.md](references/in-place.md) lists every kind.
- **An annotation records an assumption; it proves nothing.** Never write or strengthen one to make a proof
  pass that the code doesn't earn. Nobody is asked to accept one: the plan states each in its TCB as an assumed decision, with why and its precedent, which the developer can override by comment or in chat, and a proof run that has
  to add one records it and lists it as assumed.

```rust
// TRUSTED: sends the metric over UDP and drops it on failure; no guarantee the proofs state depends on it, and
// tests/metrics.rs checks that it returns.
#[verifier::external_body]
pub fn emit_metric(name: &str, value: u64) { /* … */ }
```

## Make formal source readable through progressive disclosure

Restore the reader's path from the plan into the source: a short function overview, plain meaning beside each contract
clause, then the exact formal text. Ordinary Rust comments do it; no extra tool or artifact is needed.

Annotate executable contracts, the abstract models they use, trusted boundaries, and contract-relevant
test cases. Keep proof bodies and proof-only helper internals out of this teaching format. A loop
invariant, decreases clause, and frame condition remain in scope even inside an executable body.

- Give each annotated function a short `///` docstring naming its purpose, its promises and conditions, and the abstract
  value it uses (a sequence, a map, a number).
- Above each `ensures` or `returns` clause that states one of the plan's invariants, the `//` comment is that
  invariant's sentence, word for word, as the plan titles its fold, so the plan quotes it as written. One invariant
  over several clauses carries it above the first; two invariants on one clause stack their sentences. A clause that
  states no invariant by itself carries none, and a fact the build needs opens with `// Note:`; `pdd-kit tool plan
  check` refuses any other promise comment. A trusted `external_body` contract's `ensures` carries the sentence of the
  invariant its tests check the same way, so the plan quotes it as the contract the proofs assume.
- Put a short plain-English `//` comment directly above each in-scope `requires` clause, invariant, `decreases`
  clause and frame condition, saying what happens to the value, not how to read the syntax.
- Place comments at statement boundaries only: never split a quantifier from its body or a bound from its implication.
  Keep embedded triggers intact, and don't explain solver hints as promises.
- For a trusted boundary, the TRUSTED comment names what is assumed and why; this annotation requirement never authorizes adding trust.
- For contract-relevant tests, state the scenario and the claim, and keep tested, proven and both apart: a test is not
  a proof, and a verified `assert` is not a runtime test.
- A model or lemma statement callers read a guarantee against needs explanation. A helper used only to discharge another proof does not, and neither do proof bodies, `assert … by`, `calc!`, triggers or ghost bookkeeping.

```rust
use vstd::prelude::*;
verus! {
    /// Advances the counter by one when it has room. The counter is read as a number.
    pub fn increment(x: u64) -> (r: u64)
        requires
            // The counter has room for one more without overflowing.
            x < u64::MAX,
        ensures
            // The returned counter is exactly one greater than the input.
            r == x + 1,
    {
        x + 1
    }
}
```

In authorized formal planning, draft the clauses on the real definitions with these comments first, then explain them in
a readable plan with `create-plan-artifact` and ask the user to review intent. Do not stop at a Markdown plan or defer
the contracts to the prover. A document-only request does not authorize source edits. The proof stage discharges the reviewed
contracts, never ones regenerated from Markdown. Keep comments and clauses in step in the same edit; if they disagree,
report it and check the agreed plan: neither a comment nor a clause silently overrides approved intent.

## Check trusted pieces empirically, and repair without changing the question

For application code whose behavior the proof assumes, read [trusted-testing.md](references/trusted-testing.md): test each
trusted clause with `cargo test`, the host's runner, or the interactive tool the surface needs, and report tested and
proven apart.

When a proof fails, run focused verification, capture the failing obligation, and tell a code defect from a contract
problem, a missing dependency fact, an environment failure and exhausted effort. A concrete counterexample or a missing
lemma beats a bigger budget on the same failure. `assume_specification`, `external_body`, `external`, the
`external_*_specification` attributes, code outside `verus!` and unchecked axioms are trust with different consequences,
and an `assume`, `admit` or `assume_termination` is no trust at all, only a gap: never leave temporary scaffolding in a
final proof, and never claim an excluded body was verified. Common environment failures are an unresolved Verus executable, a missing rustup channel and mismatched
vstd/verus_builtin; diagnose from the real command's output, and do not repair a stale cargo-verus catalog by shortening
a correct full-SHA `rev`.

## Handoff

Return a short summary, where the implementation and formal source are, the supporting tests, the exact verification
evidence, and what remains, in the plain, outcome-first words [pdd-voice](../pdd-voice/SKILL.md) describes. Use
`create-plan-artifact` when the user needs a readable specification or explanation. Keep user-approved intent, reviewer
judgment, executed tests and actual proof apart.
