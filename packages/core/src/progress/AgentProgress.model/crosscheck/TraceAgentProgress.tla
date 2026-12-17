----------------------- MODULE TraceAgentProgress --------------------------
EXTENDS AgentProgress, Naturals, RecordedCalls
VARIABLES trace, pos, ticks

TraceInit == Init /\ trace \in DOMAIN Calls /\ pos = 0 /\ ticks = 0

\* Feed only inputs. Require Next itself to dispatch and process them.
TraceNext ==
    /\ UNCHANGED trace
    /\ IF jobs[1].pc \in {"idle", "done"}
       THEN IF pos = Len(Calls[trace])
            THEN UNCHANGED <<jobs, shown, pos, ticks>>
            ELSE /\ Next /\ pos' = pos + 1 /\ ticks' = 1
                 /\ jobs'[1].call = Calls[trace][pos'].call
       ELSE /\ Next /\ UNCHANGED pos /\ ticks' = ticks + 1
            /\ jobs'[1].record = Calls[trace][pos].record

\* Every trace starts separately. A missing transition deadlocks. A loop
\* before returning fails the five-step bound (begin, load, read, write, emit).
Matches ==
    /\ ticks <= 5
    /\ jobs[1].pc = "done" =>
        LET observed == Calls[trace][pos] IN
        /\ jobs[1].out = observed.out
        /\ <<shown[<<"gemini", "s">>], shown[<<"gemini", "t">>],
             shown[<<"copilot", "s">>], shown[<<"copilot", "t">>]>> = observed.files
=============================================================================
