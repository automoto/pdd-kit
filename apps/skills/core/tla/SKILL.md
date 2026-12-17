---
name: tla
description: >
  Use TLA+ and TLC to model, check and audit standalone protocols and protocols beside their source (services,
  nodes, workers, browser tabs, lossy-network retries) and state machines no in-place backend takes,
  like a double submit. Use for the TLA+ work itself (specs, configs, TLC traces, fairness, trace
  replay); plan and prove stages start in pdd-plan or pdd-prove.
license: MIT
---

# Protocols as TLA+ models

The TLA+ backend checks the design of a protocol, not one function: the states its actors can be in, the steps each
can take, and every interleaving of those steps. The code stays the production code. A TLA+ module models its state
machine, TLC explores every reachable state of that model for small constants, and replaying the real code's traces
into TLC ties the model to the code. A result is about the model, for the constants and constraints TLC ran with, so
everything the model leaves out and every state past those bounds is outside it. Two references carry the detail for
writing a model: [writing specs](references/writing-specs.md) for Init, Next, fairness, properties, constants, symmetry
and reading traces, and [refinement and traces](references/refinement-and-traces.md) for refinement mappings and the
trace replay. A third, [attacking](references/attacking.md), holds the cheat catalogue and the attacker's table; it is
long and only an audit or an attack needs it, so leave it unread while you write a model.

A `PASS` needs a completed search with no violation, zero states left on the queue, and at least one check enabled.
A simulation, a depth bound, or a temporal property checked under `SYMMETRY` can't establish `PASS`.
If the wrapper prints `UNCHECKED`, report the property as unchecked, never as proven. Include the reason it prints.
A `COUNTEREXAMPLE` shows a violation. An `ERROR` means TLC couldn't complete the check.
Don't shrink a constant, add a constraint, an `ASSUME`, or fairness, or drop a property to make TLC pass.
Report the change you need instead. A clean trace replay covers the traces it replayed. It doesn't prove that the code
refines the model.

## The unit's folder

Put `<Module>.model/` beside the source that owns the behavior. Use the unit's PascalCase name for
`<Module>`. For `src/queue/lease.ts`, put `Lease.tla` in `src/queue/Lease.model/`. The folder
keeps the files TLC reads together and lets CI find the unit without treating unrelated `.cfg` files as checks.
For a shared protocol, use the nearest common source owner. Don't create a separate model tree.

Treat a [standalone protocol](../pdd-plan/SKILL.md#standalone-specifications) as a source module.
For example, use `src/tickets/SeatHold.model/SeatHold.tla` and `SeatHoldSpec.tla` for a ticket hold.
Name its actions `HoldSeat` and `ReleaseSeat`, not `Step1` and `Step2`. Without an implementation,
mark the proposed transitions as synthetic. Check the model and report its bounds. Don't invent source
lines or replay evidence. Check real traces once the implementation exists.

Check existing units where they are. When asked to migrate, move the whole unit beside its source.
Bring any top-level `crosscheck/<Module>/` into the unit as `crosscheck/`. Update imports, manifest
paths, plan and research links, and CI commands. Rerun the configurations and replay before retiring old paths.

| File | What it is |
|---|---|
| `<Module>.tla` | the model: the implementation's state machine, translated goal-blind, every line tagged `\* src: <the source line, verbatim>` or `\* synth: <what it is for>` |
| `<Module>Spec.tla` | the intended behavior, written from the intent alone: invariants and temporal properties over the model's variables, or a higher-level state machine the model refines |
| `MC<Module>.tla` and `MC<Module>.cfg` | the model-checking module: it extends the model, instantiates the spec (with a refinement mapping when the spec has variables of its own) and names what TLC checks |
| `<Module>Spots.tla` and `<Module>Spots.cfg` | SPOTs: small concrete behaviors stated as TLC properties on tiny constants |
| `<Module>Clients.tla` | what the protocol's clients rely on, stated over the spec |
| `crosscheck/manifest.json` | the trace replay: `replay`, an argv array run in that folder, records `$PDD_CASES` traces of the real code from the seed in `$PDD_SEED`, replays each into TLC, and prints, last, one JSON line `{"cases", "edge_cases", "disagreements", "replayed", "examples"}`, where `replayed`, the traces TLC judged, must equal `cases` plus `edge_cases` |

Run `pdd-kit tool tla knowledge src/queue/Lease.model/Lease.tla` with the actual model path.
The check pairs each `<Name>.cfg` directly in the unit's folder with a `<Name>.tla` beside it.
Keep replay inputs and intentionally failing cases in subfolders so they aren't part of the passing checks.
A missing module, no pairs or a nonzero TLC exit fails the check.

The following table lists the check commands and related tools:

| Job | Command |
|---|---|
| Check the unit's configurations | The check command from `pdd-kit tool tla knowledge <path-to-model.tla>` |
| Prove: run the same checks and fail on any run whose result is unchecked | The prove command from `pdd-kit tool tla knowledge <path-to-model.tla>` |
| Run TLC once and read `PASS`, `COUNTEREXAMPLE` with a trace, `UNCHECKED` with a reason, or `ERROR` | `pdd-kit tool tla tlc <Spec.tla> [--config <file.cfg>] [TLC options…]` |
| Write a configuration from an explicit decision for each setting | `pdd-kit tool tla cfg <model.json> [--out <file.cfg>]` |
| Replay traces from the project root | `pdd-kit tool tla differential <owner>/<Module>.model/crosscheck --out <report.json> [--seed <s>]` |
| Run Apalache's symbolic checks (installs Apalache on first use) | `pdd-kit tool tla apalache <apalache-mc arguments…>` |

The single-run `pdd-kit tool tla tlc` wrapper exits `0` only on `PASS`, and `1` on a counterexample, an error or an
`UNCHECKED` run (`125` when TLC couldn't read the spec or configuration). Read the verdict and the printed `exit` line
too. For CI, use the CI step from `knowledge`. It runs the strict checks across units, not just the named model.

`pdd-kit tool tla install` installs the pinned Java runtime and the TLA+ tools jar, which contains TLC and the SANY
parser. The backend finds the runtime in its tools folder. Apalache installs on first use.

## Model

Find the protocol's actors and the state each keeps (a server's sessions, a client's pending request, the messages in
flight), and make each a variable. `Init` is the state before anything happens. Each thing the code does in one atomic
step (a handler running to its next `await`, a message delivered, a timer or lease expiring, a process crashing or
restarting) is one action, with every variable either primed or listed in `UNCHANGED`. `Next` is the disjunction of the
actions, quantified over the actors and messages that can take them. Translate without the property in view, and tag
every line, so a reader can check each action against the code it claims to be.

- Model the network the code actually has. If messages can be lost, duplicated or reordered, the channel can too: a set
  or a bag, with `Lose` and `Duplicate` actions where the transport allows them, never a FIFO queue it doesn't have.
- Split an action wherever the code awaits, sends, releases a lock or does I/O in the middle of a handler; otherwise
  the model is more atomic than the code and hides the race.
- Time is the order of events: a timeout or a lease that expires is an action that can happen in any state where the
  code would let it, not a clock the model compares.
- Model each entrypoint in scope as itself: its actions cover everything it does for its caller, each guard, effect and
  reply, not only a step it delegates.
- List each idealization at the top of the file: a number modeled as an element of a small set, an unbounded queue cut
  to a bound, an actor that never crashes.

## Specify

The spec says what the protocol must guarantee, from the intent alone, over the model's variables or a higher-level
spec's. A safety property (nothing bad ever happens) is an invariant TLC checks in every reachable state, or an action
property `[][A]_vars` every step must satisfy. A liveness property (something good eventually happens), such as `<>Done`
or `P ~> Q`, holds only under the fairness the specification states: `WF_vars(A)` (an action enabled forever is
eventually taken) or `SF_vars(A)` (an action enabled infinitely often is eventually taken). State the fairness the real
code provides, and no more: a retry loop gives weak fairness to its retry, a lossy network gives none to delivery. When
the spec is a state machine of its own, the model refines it through a refinement mapping, and TLC checks `Spec!Spec`
as a property of the model.

The `\*` comment above each invariant or property that states one of the plan's invariants is that invariant's
sentence, word for word, as the plan titles its fold, so the plan quotes the model in the plan's own words.
Document guarantees by [the operations they describe](../create-plan-artifact/references/layout.md#write-the-pair),
not under a tool name. If several operations use this model, explain its abstraction, assumptions, transitions,
replay evidence and limits once in research at their nearest common owner.

SPOTs pin small concrete behaviors: with two clients and one key, a write acknowledged to one is read by the other. Each
is a TLC property in `<Module>Spots.tla` with its own small configuration, and its negation must give a counterexample.

## Prove

For a model checker, proving is running TLC to completion on every configuration. A counterexample is a real behavior of
the model: read the trace step by step against the code, decide whether the code has the bug or the model is wrong about
the code, and report it with the steps. Fix the code and its model together, or report a plan change when the spec is
wrong. The configurations are part of the published plan: the constants, constraints, symmetry, fairness and properties
stay as published. When TLC can't finish on them, report that the property is unchecked at those constants; never pass
by checking less.

## Attack

As a verifier or an adversary, before you accept a TLC pass:

1. Run the prove command yourself and read every run's output, not the exit code alone: a TLC run can exit 0 from
   a simulation, or from a run that stopped with states left on its queue.
2. Run `pdd-kit tool tla tlc` on each configuration and read the verdict word and its reasons.
3. Read the configurations as TLC does, past comments and line breaks: every `INVARIANT` and `PROPERTY` actually in
   force, each constraint, `ASSUME`, `SYMMETRY` and fairness conjunct, and what behavior each removes. Rerun without a
   constraint, or with it raised, and expect the same result.
4. Make each property fail. Mutate the model (drop a guard, swap two steps, let a message be lost) and expect a
   counterexample; negate a SPOT and expect one too. A property no mutant breaks may be vacuous. Then let
   `pdd-kit tool tla mutate` do it at scale: `--kind spec` on `<Module>Spec.tla` with the SPOTs' and `MC<Module>.cfg`'s
   TLC runs as the check, and `--kind model` on `<Module>.tla` with the trace replay as the check, naming every file
   each check reads with `--input`. Each mutant that survives is a behavior nothing pins. While you fix survivors,
   rerun with `--sample <n>` or `--budget <seconds>`, which stop at the first survivor; `pdd-kit tool tla spec-quality`
   judges only a full run, so run the full set once, without either, before it.
5. Check that every action can happen: add an invariant `~ENABLED A` for each action `A` in a scratch configuration and
   expect TLC to violate it.
6. Grow the constants one step past the published ones (three processes where it says two, one more message) and run
   again; a bug that needs more actors than the configuration allows is invisible to it.
7. Run the trace replay on traces the model's author didn't choose: a failing test, a recorded run under load, a run
   with a crash injected.
8. Compare the model, the spec and every configuration with the plan's accepted commit
   (`git diff <commit> -- <owner>/<Module>.model`), never with the worktree's copy.
9. Hunt the cheat catalogue, and as an attacker work the attacker's table, both in
   [references/attacking.md](references/attacking.md), which is for audits and attacks only.

What a formal language supports is checked against the installed tool: run it on a small probe, or read its source;
never docs, memory or a list. A probe is a scratch module and configuration run with `pdd-kit tool tla tlc`, and the
source is the TLA+ tools' and Apalache's at the release `pdd-kit tool tla knowledge` names: `pdd-kit tool tla source`
checks the TLA+ tools out at that release and prints where SANY, TLC and their tests are, and
`pdd-kit tool tla source apalache` does the same for Apalache. Whether the installed TLC takes a configuration keyword
(`POSTCONDITION`, `ALIAS`) is what a probe with that keyword says.

Apalache checks the same specs symbolically, with an SMT solver, and needs type annotations. `pdd-kit tool tla apalache`
prints `apalache-mc`'s exit status and output without drawing a verdict, so Apalache's output is your own reading, never
a `pdd-kit` verdict. Its `check` is bounded by `--length`, so `NoError` covers only runs up to that length and leaves
longer runs unchecked. An inductive invariant needs both `check --init=IndInv --inv=IndInv --length=1` and
`check --inv=IndInv --length=0` to pass. Use Apalache to explore bounds past TLC's state space or test an inductive
invariant. `prove` and CI run only TLC, so every proven property needs TLC's `PASS` in a configuration `prove` runs.

### Search structurally with `ast_grep`

`ast_grep` matches `.tla` files by syntax tree, across multi-line operators and past `\*` and `(* ... *)` comments
(`$NAME` binds one node, `$$$` any run of nodes):
- `$NAME == $DEF` (every zero-argument operator definition, `Spec` included)
- `$NAME($$$) == $DEF` (parameterized actions and helpers)
- `Spec == $INIT /\ [][$NEXT]_$VARS` (a safety-only `Spec`; one that also conjoins fairness matches `Spec == $BODY`)

## A user interface as a state machine

A screen's unit of work is its component, the entrypoint its router or parent renders, with the state machine inside it.
Its language's own backend proves that component in place when its tool accepts the code, as `pdd-kit-manual` says, and
the screen comes here when no backend claims its language or the tool refuses the code. TLC then checks the machine the
way it checks a protocol: every order in which the person's actions, the server's replies and the timers can arrive.

**Model.** Read the component with its state handling (its reducer, store, state hook, or the component's own state),
and make each piece of state a variable: the screen's mode (`"editing"`, `"submitting"`, `"error"`, `"done"`), the
form's values as small sets, the requests in flight, what the person is shown. Each event the code handles is an action with
its guard and its effect:

- each user action (type, submit, cancel, retry, leave the screen), enabled only where the code lets the person do it;
- each server reply as its own action, apart from the request that caused it, so it can come late, out of order, twice,
  as a failure, or after the person left;
- each timer, navigation, reload, and lost or restored connection the screen reacts to.

Requests in flight are a set, not a single slot, when the code can send a second before the first answers. Tag each line
`\* src:` with the line of the screen's code it models, as for any model, so the transitions stay traceable to the code.

**Specify.** State the invariants over what the person sees and can do in each state:

- safety: the submit button is disabled while a request is in flight; at most one charge is sent per click; an error
  is shown only while the last request failed; a reply for a screen the person left changes nothing;
- no stuck states: every reachable state lets the person act or has a reply or timer pending. Leave TLC's deadlock
  check on, and state the person's actions without fairness, so a state with no way out is a counterexample;
- liveness where it matters, under the fairness the code gives: every request eventually leaves `"submitting"`
  (`Submitting ~> ~Submitting`), with weak fairness on the reply or on the timeout that ends the wait, never on the
  person;
- the states the design names and no others: an invariant `TypeOK` listing the modes the code may be in.

SPOTs pin the screen's small stories: type, submit, the reply fails, retry, it succeeds.

**Tie it to the code.** The trace replay records the screen's state after each event in its component or end-to-end
tests (a Playwright run, a reducer test that feeds events) and replays each sequence into TLC. A mode the model never
reaches but the code shows, or a transition the code takes that the model has no action for, is a model error to fix
before any property counts.

A screen proven in place can still have a `protocol` unit here for what no transition's contract states: another tab or
client on the same state, the server's own concurrency, or a reply that must eventually come. Model those actors and
properties, not the transitions the in-place proof already covers.
