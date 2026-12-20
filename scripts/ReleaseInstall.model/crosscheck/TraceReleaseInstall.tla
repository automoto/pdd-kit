------------------------ MODULE TraceReleaseInstall -------------------------
EXTENDS MCReleaseInstall, Recorded
VARIABLE index
TraceVars == <<vars, index>>
Observed == Traces[index]
TraceInit == index \in DOMAIN Traces /\ Start(Observed.input)
TraceNext == Next /\ UNCHANGED index
Replay == TraceInit /\ [][TraceNext]_TraceVars /\ WF_TraceVars(TraceNext)
TraceAgrees ==
    /\ input \in Inputs
    /\ Len(s.events) <= Len(Observed.events)
    /\ s.events = SubSeq(Observed.events, 1, Len(s.events))
    /\ Done => <<s.events, s.pc, s.live, s.warned>> = <<Observed.events, Observed.result, Observed.live, Observed.warned>>
=============================================================================
