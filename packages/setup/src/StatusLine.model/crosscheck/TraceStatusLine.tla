------------------------- MODULE TraceStatusLine ------------------------
EXTENDS StatusLine, StatusLineRuns, Naturals, Sequences

VARIABLES trace, call
tracked == <<vars, trace, call>>
Script == Runs[trace]
Event == Script[call]

\* Each recorded call starts with its input. The invariant checks the first
\* input against Init. Retry and ListAndRestore check all later inputs.
TraceInit ==
    /\ trace \in DOMAIN Runs /\ call = 1
    /\ Start(Event.input, Event.req)

TraceNext ==
    /\ Next /\ UNCHANGED trace
    /\ CASE phase = "offered" ->
                /\ call < Len(Script) /\ call' = call + 1
                /\ req' = Script[call'].req /\ disk' = Script[call'].input
         [] phase = "ask" -> UNCHANGED call /\ disk'[req.file].line = Event.during /\ disk'.saved = Event.duringSaved
         [] OTHER -> UNCHANGED call

\* Never filter a step on the expected result. Deadlock catches a missing
\* successor. Only the completed restore has a terminal self-loop.
Matches ==
    /\ (phase = "offer" /\ call = 1) => Init
    /\ phase \in {"offered", "restored"} =>
        /\ disk = Event.output /\ asked = Event.asked /\ result = Event.reply
        /\ (phase = "restored" <=> call = Len(Script))
TraceSpec == TraceInit /\ [][TraceNext]_tracked
=============================================================================
