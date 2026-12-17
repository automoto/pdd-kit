-------------------------- MODULE TraceStatusPanel --------------------------
EXTENDS StatusPanel, Recorded
VARIABLES run, n

Observe(p) ==
    IF p.closed THEN <<"", "", "", TRUE, p.pasted>>
    ELSE <<IF p.target = "" THEN p.selected ELSE "", p.visible.card, p.visible.chat, FALSE, p.pasted>>

Start == Init /\ run \in DOMAIN Traces /\ n = 0
Advance ==
    IF n = Len(Traces[run]) THEN UNCHANGED <<s, run, n>>
    ELSE LET e == Traces[run][n + 1][1]
         IN /\ e \in Events(s)
            /\ s' = Step(s, e)
            /\ Next
            /\ n' = n + 1 /\ UNCHANGED run
Replay == Start /\ [][Advance]_<<s, run, n>>
TraceAgrees == IF n = 0 THEN TRUE ELSE
    LET observation == Traces[run][n][2]
    IN observation = <<>> \/ observation = Observe(s)
=============================================================================
