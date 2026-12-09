# Overlapping calls and shared state

Part of the [create-plan-artifact](../SKILL.md) skill. Read it before stating any guarantee about calls that
overlap, threads or async tasks that share state, or a protocol between processes. It helps you get the claim
right; the plan explains what the reader needs to judge this code.

## Start with what two callers can see

Introduce the shared object and each operation's sequential behavior first ("`dequeue` removes the oldest
item"). Then show why overlapping calls need more: another caller can act before this call returns. Say
which the formal text describes: the events of overlapping calls, only abstract state changes, or a
sequential core only. A model covers interleavings when it represents them explicitly (steps from several
callers, and a property over every interleaving), as a model checker that explores every interleaving of a
protocol does; a model of one call at a time covers that one call.

## Linearizability, when the spec states it

**Linearizability** means each operation behaves as if it took effect at one instant between its call and
its return, so the results fit a legal one-at-a-time history that keeps real-time order: a call that returned
before another began comes first. Teach it with a small history over the real API, and a contrasting one it
forbids:

```text
Thread A   [ enqueue(7) ---------------------- returns ]
Thread B            [ dequeue() ----- returns Some(7) ]     allowed: enqueue takes effect first

Thread A   [ enqueue(7) returns ]
Thread B                            [ dequeue() returns None ]   forbidden: enqueue already returned
```

It makes each call atomic, one call at a time: checking a length and then removing an item are two calls, and
another caller can remove the item in between. Linearizability needs its own proof; a mutex or a
compare-and-swap in the code is where to look for one. A call that started and never returned may already have
taken effect, so read "no response" as "effect unknown".

## Say exactly what the formal text connects

Separate, with links: what the engineer intends for overlapping calls; what history, ordering and state the
formal statements specify; and what connection to the real code is checked, through which model and with
what trust. Linearizability of a concurrent implementation needs a model of overlapping calls, and which
caller got which item needs a statement beyond "the shared state stays valid". When the spec stops short of a concurrent
guarantee, say "this spec does not establish <it>" and state the narrower claim it does make. Concurrency is
covered when the formal text represents overlapping calls; otherwise the hand-off says it is left out, with
the reason, or it stays open.

## Correct effects and eventual completion are two promises

Linearizability constrains results and order; that a call returns is a promise of its own. Name the progress property
the code needs and whether the spec states it: deadlock freedom (no permanent mutual wait), starvation
freedom (every waiting call eventually completes, under stated scheduler assumptions), lock-free progress
(some call always completes, though one caller may retry forever), wait-free progress (each call finishes in
a bounded number of its own steps), and fairness (an assumption about what eventually runs, and who supplies
it). Each needs its own proof or stated assumption, beyond a retry loop, a design without locks, a termination
measure or a passing stress test. A differential run of one call at a time is evidence about that call alone.
