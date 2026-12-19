------------------------ MODULE ReceiptUpdatesSpots -------------------------
EXTENDS MCReceiptUpdates
VARIABLES story, n

Pass == [key |-> 1, exitCode |-> 0, at |-> 1, before |-> "current", now |-> "current"]
Fail == [key |-> 1, exitCode |-> 1, at |-> 2, before |-> "current", now |-> ""]
Overtake == <<1, 2, 2, 2, 2, 2, 2, 1, 1, 1, 1, 1>>
Contend == <<1, 1, 1, 1, 2, 2, 1, 1, 2, 2, 2, 2>>
Stories == [
    delayed |-> [calls |-> <<Pass, Fail>>, turns |-> Overtake],
    separate |-> [calls |-> <<Fail, [Fail EXCEPT !.key = 2]>>, turns |-> Contend],
    tied |-> [calls |-> <<Fail, [Pass EXCEPT !.at = 2]>>, turns |-> Contend],
    retry |-> [calls |-> <<[Fail EXCEPT !.at = 1], [Pass EXCEPT !.at = 2]>>, turns |-> Contend],
    unstable |-> [calls |-> <<[Pass EXCEPT !.before = "other"],
                               [Pass EXCEPT !.key = 2, !.before = "", !.now = ""]>>, turns |-> Contend],
    omitted |-> [calls |-> <<[Fail EXCEPT !.before = "omitted"],
                              [Pass EXCEPT !.key = 2, !.before = "omitted", !.now = ""]>>, turns |-> Contend],
    io |-> [calls |-> <<Fail, [Fail EXCEPT !.key = 2]>>, turns |-> Contend]]

Start == Init /\ story \in DOMAIN Stories /\ n = 0
Advance ==
    IF n = Len(Stories[story].turns) THEN UNCHANGED <<vars, story, n>>
    ELSE LET i == Stories[story].turns[n + 1] IN
        /\ Step(i) /\ jobs'[i].call = Stories[story].calls[i]
        /\ (jobs[i].pc = "write" => (jobs'[i].result = "error" <=> story = "io" /\ i = 1))
        /\ n' = n + 1 /\ UNCHANGED story

SpotDelayed == story = "delayed" /\ n = 12 =>
    /\ Done /\ jobs[1].result = "skipped" /\ jobs[2].result = "written"
    /\ ~jobs[1].reply /\ ~jobs[2].reply
    /\ disk[1] = [exitCode |-> 1, at |-> 2, proof |-> FALSE]
SpotSeparate == story = "separate" /\ n = 12 =>
    /\ Done /\ published = <<1, 2>>
    /\ disk[1].exitCode = 1 /\ disk[2].exitCode = 1
    /\ disk[3] = [exitCode |-> 0, at |-> 0, proof |-> TRUE]
SpotTieOrRetry == story \in {"tied", "retry"} /\ n = 12 =>
    /\ Done /\ published = <<1, 2>>
    /\ disk[1] = [exitCode |-> 0, at |-> 2, proof |-> TRUE]
    /\ ~jobs[1].reply /\ jobs[2].reply
SpotFingerprints == story \in {"unstable", "omitted"} /\ n = 12 =>
    /\ Done /\ published = <<1, 2>> /\ ~disk[1].proof /\ ~disk[2].proof
    /\ \A i \in Writers : jobs[i].reply = (story = "omitted")
SpotIO == story = "io" /\ n = 12 =>
    /\ Done /\ jobs[1].result = "error" /\ jobs[2].result = "written"
    /\ disk[1].proof /\ ~disk[2].proof
=============================================================================
