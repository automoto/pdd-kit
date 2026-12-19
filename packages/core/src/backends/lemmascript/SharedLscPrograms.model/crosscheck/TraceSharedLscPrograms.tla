--------------------- MODULE TraceSharedLscPrograms ---------------------
EXTENDS SharedLscPrograms, Recorded
VARIABLE trace

Start == Init /\ trace \in DOMAIN Traces
Advance == IF Len(reads) = Len(Traces[trace]) THEN UNCHANGED <<vars, trace>>
           ELSE Read(Traces[trace][Len(reads) + 1].call) /\ UNCHANGED trace
TraceAgrees == reads = SubSeq(Traces[trace], 1, Len(reads))
=============================================================================
