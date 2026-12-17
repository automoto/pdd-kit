--------------------------- MODULE StatusPanelSpots --------------------------
EXTENDS MCStatusPanel
VARIABLES story, n

First == <<"load", <<"first">>>>
Second == <<"load", <<"second">>>>
Enter == <<"enter", 0>>
Back == <<"esc", 0>>
Paste == <<"p", 0>>
Reading == <<First, Enter, <<"import", 1>>, <<"root", 1>>>>
Twice == Reading \o <<Back, Enter, <<"import", 2>>, <<"root", 2>>>>
Stories == [
    pointer |-> <<<<"load", <<"plan", "answer">>>>, <<"down", 0>>,
                  <<"load", <<"old", "plan", "answer">>>>, <<"down", 0>>,
                  <<"load", <<"old", "plan">>>>, <<"up", 0>>, <<"up", 0>>, <<"load", <<>>>>>>,
    early |-> <<First, Enter, Back, <<"import", 1>>, Back>>,
    reopen |-> <<First, Enter, Back, Enter, <<"import", 1>>, <<"import", 2>>, <<"root", 2>>, <<"found", 2>>>>,
    replace |-> Reading \o <<<<"found", 1>>, Back, Second, Enter, Paste>>,
    change |-> Reading \o <<Second, Paste, <<"found", 1>>>>,
    late |-> Reading \o <<Back, Second, Enter, <<"found", 1>>, Back, First, Enter>>,
    same |-> Twice \o <<<<"unreachable", 1>>, <<"found", 2>>>>,
    cache |-> Twice \o <<<<"found", 2>>, <<"unreachable", 1>>, Back, Enter>>,
    legacy |-> <<<<"load", <<"plan">>>>, Enter, Paste, Back, Back>>]

Start == Init /\ story \in DOMAIN Stories /\ n = 0
Advance == IF n = Len(Stories[story]) THEN UNCHANGED <<s, story, n>>
           ELSE LET e == Stories[story][n + 1]
                IN /\ e \in Events(s)
                   /\ s' = Step(s, e)
                   /\ n' = n + 1 /\ UNCHANGED story
Examples == Start /\ [][Advance]_<<s, story, n>>

SpotPanelPointer == story = "pointer" =>
    s.selected = <<"", "plan", "answer", "answer", "answer", "plan", "old", "old", "">>[n + 1]
SpotPanelEarlyBack == story = "early" =>
    /\ (n = 2 => s.visible.chat = "loading")
    /\ (n >= 3 => s.target = "" /\ s.selected = "quick" /\ s.pasted = "")
    /\ (n >= 4 => s.jobs[1].stage = "done" /\ s.cache["first"].chat = "loading")
    /\ (s.closed <=> n = 5)
SpotPanelReopen == story = "reopen" =>
    /\ (n >= 5 => s.jobs[1].stage = "done")
    /\ (n = 7 => s.jobs[2].stage = "read")
    /\ (n = 8 => s.visible = Card("first", "found", 0))
SpotPanelReplacement == story = "replace" =>
    /\ (n = 8 => s.visible = Card("second", "loading", 2))
    /\ (n = 9 => s.closed /\ s.pasted = "second")
SpotPanelPinnedLink == story = "change" =>
    /\ (n = 5 => s.visible.card = "first" /\ s.rows = <<"second">>)
    /\ (n >= 6 => s.closed /\ s.pasted = "first" /\ s.cache["first"].chat = "loading")
SpotPanelLate == story = "late" =>
    /\ (n = 8 => s.visible = Card("second", "loading", 2))
    /\ (n = 11 => s.visible = Card("first", "found", 0) /\ Len(s.jobs) = 2)
SpotPanelSame == story = "same" =>
    /\ (n = 9 => s.visible = Card("first", "loading", 2))
    /\ (n = 10 => s.visible = Card("first", "found", 0))
SpotPanelCache == story = "cache" =>
    /\ (n \in {9, 10} => s.visible.chat = "found")
    /\ (n = 12 => s.visible = Card("first", "found", 0))
SpotPanelLegacy == story = "legacy" =>
    /\ (n = 3 => s.visible.chat = "unreachable" /\ ~s.closed /\ s.pasted = "" /\ s.jobs = <<>>)
    /\ (s.closed <=> n = 5)

RejectWrongSteps ==
    /\ (story = "pointer" /\ n = 0 => ~Intent!Selection(s, Stories[story][1], s))
    /\ (story = "pointer" /\ n = 4 =>
        ~Intent!Selection(s, Stories[story][5], [s EXCEPT !.rows = <<"old", "plan">>, !.selected = "old"]))
    /\ (story = "pointer" /\ n = 2 =>
        ~Intent!Selection(s, Stories[story][3], [s EXCEPT !.rows = <<"old", "plan", "answer">>, !.selected = "plan"]))
    /\ (story = "same" /\ n = 8 =>
        ~Intent!Preview(s, <<"unreachable", 1>>, [s EXCEPT !.visible = Card("first", "unreachable", 0)]))
    /\ (story = "replace" /\ n = 7 =>
        ~Intent!Preview(s, Enter, [s EXCEPT !.target = "first", !.visible = Card("first", "found", 0)]))
    /\ (story = "change" /\ n = 4 =>
        ~Intent!Preview(s, Second, [s EXCEPT !.target = "second", !.visible = Card("second", "loading", 1)]))
    /\ (story = "cache" /\ n = 9 =>
        ~Intent!Cache(s, <<"unreachable", 1>>, [s EXCEPT !.cache["first"] = Card("first", "unreachable", 0)]))
    /\ (story = "replace" /\ n = 8 =>
        ~Intent!Exit(s, Paste, [s EXCEPT !.pasted = "first", !.closed = TRUE]))
=============================================================================
