---------------------------- MODULE TracePairs -----------------------------
EXTENDS AgentProgress, Naturals, RecordedCalls
VARIABLES pair, ticks

PairInit == Init /\ pair \in DOMAIN Pairs /\ ticks = 0
Finished == \A i \in Workers : jobs[i].pc = "done"
PairNext ==
    /\ UNCHANGED pair
    /\ IF Finished THEN UNCHANGED <<jobs, shown, ticks>>
       ELSE /\ ticks' = ticks + 1
            /\ \E i \in Workers : jobs[i].pc # "done" /\ Step(i) /\ jobs'[i].call = Pairs[pair].calls[i]

\* Identical simultaneous commands are interchangeable, distinct sessions are not.
Matches ==
    /\ ticks <= 10
    /\ Finished =>
        LET observed == Pairs[pair] IN
        /\ <<shown[<<"gemini", "s">>], shown[<<"gemini", "t">>],
             shown[<<"copilot", "s">>], shown[<<"copilot", "t">>]>> = observed.files
        /\ \/ observed.replies = <<jobs[1].out, jobs[2].out>>
           \/ /\ observed.calls[1] = observed.calls[2]
              /\ observed.replies = <<jobs[2].out, jobs[1].out>>
=============================================================================
