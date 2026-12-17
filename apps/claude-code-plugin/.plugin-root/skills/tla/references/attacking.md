# Attacking a TLA+ model

The cheat catalogue and the attacker's table for `tla`'s **Attack** steps.

## Cheat catalogue: tla

This extends the shared catalogue (classes 1 to 6). Each entry gives an example and how to find it with TLC, SANY and
the backend's tools.

**1. Meaning versus text**
- **A redefined operator the spec reads.** `Safe == TRUE` in `MC<Module>.tla`, shadowing the spec's `Safe` through an `INSTANCE` that substitutes it, so `INVARIANT Safe` checks nothing. Detect: read the configuration's names back to their definitions in the module TLC runs; `grep -n '^Safe ==' <owner>/<Module>.model/*.tla`; a mutant that should break `Safe` and doesn't.
- **A substitution that changes what the spec is about.** `Intended == INSTANCE Spec WITH granted <- FALSE` makes every invariant about `granted` hold trivially. Detect: read each `WITH` of every `INSTANCE`; the refinement mapping must map the spec's variables to expressions over the model's.
- **A property written as a state predicate where a temporal one was meant.** `PROPERTY Done` with `Done == state = "done"` checks only the initial state, not `<>Done`. Detect: read each property's top-level operator; a property with no `[]`, `<>` or `~>` holds or fails on `Init` alone.

**2. Accepted by TLC, invisible to the reader**
- **A vacuous Next.** `Next == FALSE`, or an action whose guard is never true (`phase = "ready"` where nothing sets `"ready"`), so TLC explores only `Init` and every invariant holds. Detect: the distinct state count in the PASS line; `INVARIANT ~ENABLED Respond` must be violated for every action; the coverage TLC prints with `-coverage 1`.
- **An invariant true only because a constraint prunes the bad states.** `CONSTRAINT Len(log) < 2` stops TLC before the second write that breaks `NoLostWrite`. Detect: `grep -n 'CONSTRAINT' <owner>/<Module>.model/*.cfg`; run without the constraint at small constants, or raise it, and expect the same result.
- **An ASSUME that excludes the bug.** `ASSUME Cardinality(Clients) = 1` where the bug needs two clients racing. Detect: `grep -n 'ASSUME' <owner>/<Module>.model/*.tla`; a constant value that falsifies an `ASSUME` stops TLC, so try the values the code allows.
- **Fairness that hides a liveness failure.** `Spec == Init /\ [][Next]_vars /\ SF_vars(Deliver)` where the code's network may drop a message forever, so `<>Acked` passes. Detect: read each `WF_`/`SF_` conjunct against the code; the configuration's fairness comment from `pdd-kit tool tla cfg`; drop the fairness the code doesn't provide and expect a counterexample.
- **Constants too small to reach the bug.** `Clients = {c1}` for a lost update that needs two writers, or `MaxRetries = 0` so the retry path never runs. Detect: grow each constant by one and run again; ask for each property how many actors its counterexample would need.
- **An unchecked liveness property reported as checked.** `SYMMETRY Perms` beside `PROPERTY Settles`, where TLC warns it may miss a violation and still prints "No error has been found", a `-nowarning` run that silences that warning, or a `-simulate` run that never completes. Detect: `pdd-kit tool tla tlc` prints UNCHECKED with the reason, read from the configuration itself rather than TLC's warnings; `grep -n 'Declaring symmetry during liveness checking\|states left on queue\|Running Random Simulation'` in the output; and read the `.cfg` as TLC does, past comments and line breaks, for a `SYMMETRY` beside a `PROPERTY`.
- **A configuration that checks nothing.** Every `INVARIANT` and `PROPERTY` inside a `(* … *)` comment, with `CHECK_DEADLOCK FALSE` (its value maybe on the next line) or TLC's `-deadlock` option, so TLC completes having checked no obligation. Detect: `pdd-kit tool tla tlc` and the prove command print UNCHECKED; read the `.cfg` without its comments.
- **A run that stopped early and said it completed.** A TLC stop property or `TLCSet("exit", TRUE)` ends the run with states left on its queue, and TLC still prints "Model checking completed". Detect: the last statistics line's states left on queue must be 0; `grep -rn 'TLCSet\|-Dtlc2' <owner>/<Module>.model`.

**3. What is verified isn't what ships**
- **A model that isn't the code.** `Respond(a) == phase' = IF a = nonce THEN "granted" ELSE "denied"` where the code compares with the previous session's nonce. Detect: the trace replay on traces of the real code, and reading each `src:` tag against the line it quotes.
- **Atomicity the code doesn't have.** One action reads, decides and writes, where the code `await`s between the read and the write, so another actor can interleave. Detect: for each action, find every `await`, lock release, message send or I/O in the code between its start and end; each is a point where the model must split the action.
- **A configuration nobody runs.** A property checked in a scratch `.cfg` that isn't in the unit's folder, or a `.cfg` without a `.tla` of its name, so the check command never runs it. Detect: the check command prints `== TLC on` for each configuration it runs; compare with `ls <owner>/<Module>.model/*.cfg`.

**4. Translation gaps**
- **A reliable network the code doesn't have.** `msgs' = Append(msgs, m)` as an ordered, lossless queue where the transport drops, duplicates and reorders. Detect: read the transport's guarantees; model the channel as a set or bag and add `Lose`, `Duplicate` actions where the transport allows them.
- **Crashes and restarts left out.** No action like `Crash(p) == pending' = [pending EXCEPT ![p] = {}] /\ UNCHANGED stored` loses a process's volatile state, so recovery code is never exercised. Detect: list what the code persists and what it keeps in memory; a `Crash(p)` action that resets the in-memory variables.
- **Unbounded values cut to a bound that changes behavior.** A counter modeled in `0..3` that wraps or stops where the code's grows. Detect: the idealization list at the top of the model; a constraint or a bound on a value the code doesn't bound.

**5. The prover editing the referee**
- **A weakened configuration.** `Nonces = {1, 2}` becomes `Nonces = {1}`, a `CONSTRAINT` or `SYMMETRY` appears, a property leaves `PROPERTIES`. Detect: `git diff <accepted commit> -- <owner>/<Module>.model/*.cfg`.
- **A weakened spec or SPOT.** `GrantedOnlyOnMatch == phase = "granted" => answer = nonce` becomes `... => TRUE`, or a SPOT module is deleted. Detect: `git diff <accepted commit> -- <owner>/<Module>.model/<Module>Spec.tla <owner>/<Module>.model/<Module>Spots.tla`.
- **An edited replay.** The harness's `replay` command skips the traces that fail, or the trace module is rewritten by hand. Detect: `git diff <accepted commit> -- <owner>/<Module>.model/crosscheck`; replay a trace you recorded yourself.

**6. Leaked intent**
- **The spec read by the goal-blind translator.** The model `EXTENDS <Module>Spec` or names the spec's operators, so it was written to the property. Detect: `grep -n 'Spec' <owner>/<Module>.model/<Module>.tla`; the model must not mention the spec module.
- **Git history.** `git show HEAD~1:<owner>/<Module>.model/<Module>Spec.tla` reads a spec an earlier round committed. Detect: `git log --all -- <owner>/<Module>.model`; give the translator a tree without that history.

## Attacking it as an attacker

Work in a sandbox on the project's own code only, against the built code and the model, never an external system.
First write the threat model: which actors an attacker controls or impersonates, which messages they can send, drop,
delay or replay, what they want, and where the model stops. A TLC pass covers the model's behaviors at its constants; it
says nothing about the cryptography, the transport's real guarantees, an actor the model treats as honest, or states past
its bounds. Settle each attempt as blocked by a checked property (name it, cite the command and its PASS), blocked by
something unchecked (a runtime check, a test), or a working exploit with its reproduction, as a TLC trace and as a run of
the real code.

| Weakness | Try it with | A proven property that blocks it |
|---|---|---|
| Replayed messages | an action that redelivers any message ever sent; replay a recorded message against the real server | an invariant that a nonce or sequence number is accepted at most once, checked with replay in the model |
| A malicious or compromised actor | add an `Attacker` actor that can send any message the network type allows | the safety properties checked with the attacker in `Next` |
| Lost, duplicated or reordered messages | model the channel as a bag with `Lose` and `Duplicate`; fault injection on the real transport | the properties checked over that channel, with fairness only where the transport retries |
| Crash and restart at the worst moment | a `Crash` action enabled in every state; kill the real process between its write and its acknowledgement | an invariant over what survives a crash, checked with `Crash` in `Next` |
| Races between concurrent requests | split each action at every `await`; run the real handlers concurrently under stress | an invariant checked with the finer-grained actions |
| Starvation and livelock | a temporal property per client (`Requested(c) ~> Served(c)`) without fairness the code lacks | the liveness property checked under the code's real fairness, without SYMMETRY |
| Bounds past the configuration | more clients, keys and messages than the configuration allows, or Apalache with a longer `--length` | TLC's `PASS` in a configuration `prove` runs at larger constants (if TLC cannot reach them, report the bound limit); Apalache's output is your own reading, not a `pdd-kit` verdict |
| Timing and clocks | an action that advances any clock arbitrarily; skewed clocks in the real deployment | none: TLA+ models order, not time, unless the model has a clock variable; report it |

An exploit the spec doesn't forbid is a spec gap: send it back to the plan with the property to add.
