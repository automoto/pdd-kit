------------------------- MODULE TraceVerifierInstall -------------------------
EXTENDS VerifierInstall
CONSTANT Traces
VARIABLE index
TraceVars == <<vars, index>>
Log == Traces[index]
TraceInit == index \in DOMAIN Traces /\ Start(Log.world)
TraceNext == Next /\ UNCHANGED index
TraceSpec == TraceInit /\ [][TraceNext]_TraceVars /\ WF_TraceVars(TraceNext)

\* synth: Each fixed environment determines one path. Every log must reach the same terminal state, not just a matching prefix.
Numbers(files) == [i \in DOMAIN files |-> files[i][6]]
Agreement ==
    /\ input \in Worlds
    /\ Log.catalog = [i \in DOMAIN Catalog |-> LET p == Catalog[i] IN <<p.tool = "verifier", p.version = "pin", p.platform, p.part, p.parts>>]
    /\ Done =>
        /\ Log.preflight = history.preflight
        /\ history.sent = Log.requests /\ history.replies = Log.replies
        /\ Log.before = [i \in DOMAIN history.attempts |-> Numbers(history.attempts[i])]
        /\ Log.inspected = (Len(history.staged) = input.count)
        /\ Log.inspected => Log.parts = Numbers(history.staged)
        /\ Log.accepted = ("readiness" \in history.checks)
        /\ dir.kind = Log.visible /\ Numbers(dir.files) = Log.published
        /\ pc = Log.result
AllCompleted == <>Done
=============================================================================
