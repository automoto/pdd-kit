# Refinement mappings and checking the model against the code

## Refinement mappings

When the intended behavior is a state machine of its own (a high-level spec with fewer, more abstract variables), the
model refines it when every behavior of the model, seen through a mapping from the model's variables to the spec's, is
a behavior of the spec. The spec module is written from the intent alone, with its own variables:

```tla
---- MODULE KVSpec ----
CONSTANTS Keys, Values
VARIABLE store
Init == store = [k \in Keys |-> "none"]
Put(k, v) == store' = [store EXCEPT ![k] = v]
Spec == Init /\ [][\E k \in Keys, v \in Values : Put(k, v)]_store
====
```

The model-checking module maps the model's state onto the spec's variables and checks the spec as a property:

```tla
---- MODULE MCKV ----
EXTENDS KV
StoreAsSpecSees == [k \in Keys |-> IF committed[k] = <<>> THEN "none" ELSE Head(committed[k])]
Intended == INSTANCE KVSpec WITH store <- StoreAsSpecSees
Refines == Intended!Spec
====
```

with `PROPERTY Refines` in its configuration. The mapping is part of the claim: a mapping that hides the state the spec
is about (`store <- [k \in Keys |-> "none"]`) makes every model refine the spec. Each `WITH` substitution must be an
expression over the model's own variables that a reader can check against the intent, and a mutant of the model that
breaks the intended behavior must break `Refines`. Where the model takes steps the spec has no counterpart for (a
message sent but not yet applied), those steps must leave the mapped state unchanged, which TLC checks as stuttering of
the spec.

Liveness refines only when the model's fairness implies the spec's: check `Intended!Spec` with the spec's fairness
conjuncts, without `SYMMETRY`.

## Trace replay: is the model a model of this code?

The model is trusted only as far as it agrees with the code. The crosscheck records what the real code does and asks
TLC whether the model can do the same thing.

1. **Record.** Instrument the code's tests, or a recorded run, to log each step the model has an action for: the actor,
   the action's name, and the values of the model's variables after the step, as the model represents them. A log line
   per step, in the order the steps happened; for concurrent code, the order a single lock, a logical clock or the
   test's own sequencing gives.
2. **Write the trace as TLA+.** The harness turns each log into a module of its own:
   `Trace == << [phase |-> "idle", nonce |-> 0], [phase |-> "challenged", nonce |-> 2], … >>`.
3. **Constrain the model to the trace.** A trace spec runs the model's own actions and keeps only behaviors that match
   the log, step by step:

   ```tla
   ---- MODULE TraceHandshake ----
   EXTENDS Naturals, Sequences, HandshakeTrace
   CONSTANT Nonces
   VARIABLES phase, nonce, answer, i
   M == INSTANCE Handshake
   TraceInit == i = 1 /\ M!Init /\ phase = Trace[1].phase /\ nonce = Trace[1].nonce
   TraceNext ==
       /\ i < Len(Trace)
       /\ M!Next
       /\ i' = i + 1
       /\ phase' = Trace[i + 1].phase
       /\ nonce' = Trace[i + 1].nonce
   TraceSpec == TraceInit /\ [][TraceNext]_<<phase, nonce, answer, i>>
   TraceUnfinished == i < Len(Trace)
   ====
   ```

4. **Ask TLC whether some behavior reaches the end.** The model may be nondeterministic, so the question is whether
   there exists a behavior that matches the whole trace. Check `INVARIANT TraceUnfinished`: TLC reporting it violated
   means it found such a behavior, and the trace is accepted; TLC completing with no error means no behavior of the
   model matches it, and the step after the longest matching prefix is where model and code disagree. Where a probe
   shows the installed TLC takes a `POSTCONDITION` in a configuration, a postcondition on the final level states the
   same question without the inversion.
5. **Replay many traces.** The `replay` command in `<owner>/<Module>.model/crosscheck/manifest.json` runs the recording and every
   trace check, prints each trace's result and, last, the summary line `{"cases", "edge_cases", "disagreements", "replayed", "examples"}`,
   counting each trace the model can't take as a disagreement, and a trace TLC gave no verdict on as one too.
   `replayed` counts the traces TLC judged. `pdd-kit tool tla differential` reads that line, and credits it only when
   `replayed` equals `cases` plus `edge_cases`. A run that only records prints a line of its own, which no differential
   takes for a replay. Record traces of the paths the properties are about: the failure paths, the retries, the crash
   and restart, not only the happy path.

A trace the model can't take is a fidelity bug: the model is missing a behavior the code has, or the code does
something its design doesn't allow. Either is a finding. A clean replay is evidence over the traces replayed, never a
proof that every behavior of the code is one of the model's.

`-simulate` explores random behaviors of the model to a depth (`-simulate num=1000 -depth 50`); it finds bugs in
state spaces too big for exhaustive checking, and its silence is unchecked, never a pass.
