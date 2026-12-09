# Writing TLA+ specs TLC can check

## Variables, Init and Next

A module declares its `CONSTANTS` (the sizes and sets a configuration fixes) and its `VARIABLES` (the state). Keep one
tuple of every variable, `vars == <<a, b, c>>`, for stuttering steps and fairness.

```tla
---- MODULE Lease ----
EXTENDS Naturals, FiniteSets
CONSTANTS Clients, MaxEpoch
VARIABLES holder, epoch, granted
vars == <<holder, epoch, granted>>

Init == holder = "none" /\ epoch = 0 /\ granted = {}

Acquire(c) ==
    /\ holder = "none"
    /\ epoch < MaxEpoch
    /\ holder' = c
    /\ epoch' = epoch + 1
    /\ granted' = granted \cup {<<c, epoch + 1>>}

Release(c) ==
    /\ holder = c
    /\ holder' = "none"
    /\ UNCHANGED <<epoch, granted>>

Next == \E c \in Clients : Acquire(c) \/ Release(c)
Spec == Init /\ [][Next]_vars /\ \A c \in Clients : WF_vars(Release(c))
====
```

- Every action says what each variable becomes: primed, or in `UNCHANGED`. A variable an action forgets is
  unconstrained in the next state, and TLC reports it as an error only when it can't enumerate it.
- One action is one atomic step of the code. Where the code awaits, sends, releases a lock or does I/O in the middle
  of a handler, split the handler into one action per atomic piece, with a program-counter variable saying where each
  actor is.
- Quantify over actors and messages in `Next`, not inside an action's body, so TLC can tell which instance ran.
- The network is a variable: a set of messages in flight for a network that may reorder, a bag (a function from
  message to count) where duplicates matter, with `Lose` and `Duplicate` actions when the transport allows them.

## Invariants and temporal properties

| What it says | How it is written | Configuration keyword |
|---|---|---|
| a state predicate true in every reachable state (safety) | `TypeOK == holder \in Clients \cup {"none"}` | `INVARIANT` |
| a constraint on every step (safety) | `EpochGrows == [][epoch' >= epoch]_vars` | `PROPERTY` |
| something eventually happens (liveness) | `<>(holder = "none")`, `[]<>Idle` | `PROPERTY` |
| a response to a request (liveness) | `\A c \in Clients : Requested(c) ~> Served(c)` | `PROPERTY` |
| the model implements a higher-level spec (refinement) | `Abstract!Spec` | `PROPERTY` |

A liveness property holds only under fairness. Without any, every behavior may stop forever (stutter), so `<>P` fails
unless `P` holds at the start. Weak fairness `WF_vars(A)` says an action that stays enabled is eventually taken; strong
fairness `SF_vars(A)` says one enabled infinitely often is eventually taken. Give an action the fairness the code
provides: a loop that keeps retrying gives weak fairness to its retry, a scheduler that can starve a thread gives none,
a lossy network gives none to delivery. Write the fairness down where the configuration is generated
(`pdd-kit tool tla cfg` asks for it), so a reader sees what each liveness result rests on.

## Choosing constants and state constraints so TLC terminates

TLC explores every reachable state, so the model must have finitely many for the constants given.

- Use the smallest constants that still reach the interleavings the properties are about: usually two or three actors,
  one or two keys, and enough steps for every action to run more than once. Say in the configuration why the
  constants reach the bug a property is about: a lost update needs two writers, a split brain needs a partition and
  two candidates.
- Bound what grows: an epoch or sequence number below a constant (`epoch < MaxEpoch` in the action's guard), a queue to
  a maximum length. A bound in a guard is part of the model and changes behavior at the bound; say so in the
  idealization list.
- A state constraint (`CONSTRAINT`) stops TLC from exploring past states that falsify it. Use one only to cut a
  counter or a history that grows without changing anything the properties are about, and check that each property
  still fails on a mutant with the constraint in place. A pass under a constraint holds only within it.
- Model values (`Clients = {c1, c2, c3}` in a configuration, where `c1` is an undeclared name) are distinct atoms that
  compare only for equality, which is what most identifiers are.
- Check that TLC finished: its last statistics line must say 0 states left on queue. A run that ran out of time,
  memory or patience is unchecked.

## Symmetry

When actors are interchangeable, `SYMMETRY Perms` with `Perms == Permutations(Clients)` (from the `TLC` module) lets
TLC explore one state per class of states that differ only by renaming actors. It applies only to a set of model
values, and only when no part of the spec or model treats one of them differently (a `CHOOSE`, a fixed leader, an order
on them). TLC may miss a liveness violation under symmetry and warns that it does: check every temporal property in a
configuration without `SYMMETRY`, and use symmetry for invariants only.

## Reading a counterexample trace

TLC prints the violated property, then the behavior that violates it, one state per step:

```
Error: Invariant OneHolder is violated.
Error: The behavior up to this point is:
State 1: <Initial predicate>
/\ holder = "none"
/\ epoch = 0

State 2: <Acquire line 12, col 5 to line 17, col 46 of module Lease>
/\ holder = c1
/\ epoch = 1
```

- Each state names the action that produced it and where that action is in the module. Read the trace forwards and
  name, for each step, which code path it corresponds to; the step where the model and the code first disagree is a
  model bug, and the step where the property first fails is the code's bug.
- A liveness counterexample is a lasso: a prefix, then either `Stuttering` (the system stops forever, so some action
  needs fairness the spec doesn't give it, or the code really can stop) or `Back to state N` (a cycle that never
  reaches the goal).
- `pdd-kit tool tla tlc` prints the same trace as numbered steps with each variable's value, and the loop at the end.
- Turn each real counterexample into a regression: a SPOT that pins the corrected behavior at the same constants, and
  a test of the code that replays the same steps.
