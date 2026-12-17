----------------------------- MODULE TraceEligibility -----------------------------
EXTENDS StatusLineEligibility, Calls
VARIABLES trace, steps
Event == Runs[trace]
TraceInit == trace \in DOMAIN Runs /\ steps = 0 /\ Start(Event.req, Event.entry)
TraceNext == Next /\ UNCHANGED trace /\ steps' = IF phase = "done" THEN steps ELSE steps + 1
TraceSpec == TraceInit /\ [][TraceNext]_<<vars, trace, steps>>

\* An absent file has an observation. Dropping the observation entirely must
\* fail even when both snapshots agree on the truncated list of paths.
Truncated == SubSeq(Event.entry, 1, Len(Event.entry) - 1)
Incomplete == INSTANCE StatusLineEligibility WITH entry <- Truncated, disk <- Truncated

Matches ==
    /\ steps = 0 => Init /\ ~Incomplete!Init
    /\ steps <= 8
    /\ phase = "done" =>
        /\ result = Event.result /\ disk = Event.disk
        /\ asked = Event.asked /\ rec = Event.rec
        /\ Event.failedAt # 0 => fault = Event.failedAt
===================================================================================
