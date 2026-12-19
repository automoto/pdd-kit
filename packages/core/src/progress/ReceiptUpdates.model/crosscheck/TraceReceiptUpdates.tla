----------------------- MODULE TraceReceiptUpdates --------------------------
EXTENDS ReceiptUpdates, Recorded
VARIABLES trace, n

\* For overlapping calls, try a witness with each writer's private continuations
\* and critical section together, in observed promise settlement order. The
\* lock and internal I/O are not observed. A missing transition deadlocks.
Start == Init /\ trace \in DOMAIN Traces /\ n = 0
Advance ==
    IF n = Len(Traces[trace].turns) THEN UNCHANGED <<vars, trace, n>>
    ELSE LET i == Traces[trace].turns[n + 1] IN
        /\ Step(i) /\ Next
        /\ jobs'[i].call = Traces[trace].calls[i]
        /\ jobs'[i].result # "error"
        /\ n' = n + 1 /\ UNCHANGED trace

TraceAgrees ==
    /\ (n = 0 => disk = InitialDisk)
    /\ \A i \in Writers : jobs[i].pc = "done" =>
        jobs[i].reply = Traces[trace].replies[i]
    /\ (n = Len(Traces[trace].turns) => Done /\ disk = Traces[trace].disk)
=============================================================================
