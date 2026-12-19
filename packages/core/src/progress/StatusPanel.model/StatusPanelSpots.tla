--------------------------- MODULE StatusPanelSpots --------------------------
EXTENDS MCStatusPanel
VARIABLES story, n

First == <<"load", <<"first">>>>
Second == <<"load", <<"second">>>>
Enter == <<"enter", 0>>
Back == <<"esc", 0>>
Paste == <<"p", 0>>
Down == <<"down", 0>>
Up == <<"up", 0>>
G == <<"g", 0>>
Tab == <<"tab", 0>>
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
    legacy |-> <<<<"load", <<"plan">>>>, Enter, Paste, Back, Back>>,
    view |-> <<<<"load", <<"plan", "answer">>>>, Down, G, G, Enter, G, Back>>,
    fold |-> <<<<"load", Folded4>>, Down, Enter, <<"load", Folded4>>, Down, Up, Enter, <<"load", Folded4>>>>,
    drop |-> <<<<"load", Folded4>>, Down, Down, <<"load", Folded5>>>>,
    stale |-> <<<<"load", Folded4>>, Down, Enter, <<"load", Folded4>>, <<"stale", Folded4, {}, "a">>>>,
    tabs |-> <<<<"load", <<"plan">>>>, Tab, Tab, <<"load", <<"plan">>>>, <<"stale", <<"plan">>, {}, "b">>, Tab, <<"load", <<"plan">>>>>>,
    answers |-> <<<<"load", <<"plan">>>>, <<"load", <<"answer", "answer2">>>>, Down>>,
    closed |-> <<<<"load", <<"plan">>>>, Back, <<"load", <<"old", "plan">>>>>>,
    two |-> <<<<"load", Two>>, Down, Enter, <<"load", Two>>, Up, Up, Up, Up, Up, Up, Enter, <<"load", Two>>>>,
    linked |-> <<<<"load", Folded5>>, Down, Down, Down, Down, Enter, <<"import", 1>>, <<"root", 1>>, <<"found", 1>>, Paste>>]
Opens == [view |-> "graph", fold |-> "checklist", drop |-> "checklist", stale |-> "checklist", linked |-> "graph", two |-> "checklist"]

Start == Init /\ story \in DOMAIN Stories /\ n = 0 /\ (story \in DOMAIN Opens => s.view = Opens[story])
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
SpotPanelView == story = "view" =>
    /\ s.selected = <<"", "plan", "answer", "answer", "answer", "answer", "answer", "answer">>[n + 1]
    /\ s.view = (IF n = 3 THEN "checklist" ELSE "graph")
    /\ (s.target = "answer" <=> n \in {5, 6})
SpotPanelFold == story = "fold" =>
    /\ s.selected = <<"", "review", "fold", "fold", "fold", "jump1", "fold", "fold", "fold">>[n + 1]
    /\ s.expanded = (IF n \in 3..6 THEN {"fold"} ELSE {})
    /\ (n \in 4..7 => s.rows = Open4) /\ (n \in {1, 2, 3, 8} => s.rows = Folded4)
    /\ s.target = "" /\ s.jobs = <<>>
SpotPanelStaleLoad == story = "stale" =>
    /\ (n \in 3..5 => s.expanded = {"fold"} /\ s.selected = "fold")
    /\ (n = 3 => s.rows = Folded4)
    /\ (n \in 4..5 => s.rows = Open4)
SpotPanelTabs == story = "tabs" =>
    /\ s.plan = <<"", "a", "a", "a", "c", "c", "c", "a">>[n + 1]
    /\ s.chosen = <<"", "", "b", "c", "c", "c", "a", "a">>[n + 1]
SpotPanelTwoFolds == story = "two" =>
    /\ (n \in 1..2 => s.rows = Two)
    /\ (n = 2 => s.selected = "fold2")
    /\ (n \in 3..10 => s.expanded = {"fold2"}) /\ (n = 11 => s.expanded = {"fold", "fold2"})
    /\ (n \in 4..11 => "back1" \in Intent!Range(s.rows) /\ "jump1" \notin Intent!Range(s.rows))
    /\ (n \in 10..12 => s.selected = "fold")
    /\ (n = 12 => s.expanded = {"fold", "fold2"} /\ {"jump1", "back1", "back2"} \subseteq Intent!Range(s.rows))
    /\ s.target = "" /\ s.jobs = <<>>
SpotPanelFirstAnswer == story = "answers" =>
    s.selected = <<"", "plan", "answer", "answer2">>[n + 1]
SpotPanelLoadAfterClose == story = "closed" =>
    /\ (n >= 1 => s.rows = <<"plan">> /\ s.selected = "plan")
    /\ (s.closed <=> n >= 2)
SpotPanelLinkedJump == story = "linked" =>
    /\ (n = 5 => s.selected = "jump5")
    /\ (n = 6 => s.visible = Card("jump5", "loading", 1))
    /\ (n = 9 => s.visible = Card("jump5", "found", 0) /\ s.cache["jump5"] = Card("jump5", "found", 0))
    /\ (s.closed <=> n = 10) /\ (n = 10 => s.pasted = "jump5")
SpotPanelDroppedJump == story = "drop" =>
    s.selected = <<"", "review", "fold", "jump2", "review">>[n + 1]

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
    /\ (story = "view" /\ n = 2 => ~Intent!View(s, G, [s EXCEPT !.view = "checklist", !.selected = "plan"]))
    /\ (story = "view" /\ n = 2 => ~Intent!View(s, G, s))
    /\ (story = "view" /\ n = 5 => ~Intent!View(s, G, [s EXCEPT !.view = "checklist"]))
    /\ (story = "fold" /\ n = 2 =>
        ~Intent!Preview(s, Enter, [s EXCEPT !.target = "fold", !.visible = Card("fold", "unreachable", 0), !.expanded = {"fold"}]))
    /\ (story = "fold" /\ n = 2 => ~Intent!Fold(s, Enter, s))
    /\ (story = "fold" /\ n = 6 => ~Intent!Fold(s, Enter, [s EXCEPT !.selected = "review", !.expanded = {}]))
    /\ (story = "fold" /\ n = 3 =>
        ~Intent!Selection(s, <<"load", Folded4>>, [s EXCEPT !.rows = Folded4]))
    /\ (story = "fold" /\ n = 2 => ~Intent!Reload(s, Enter, [Toggle(s) EXCEPT !.opened = s.opened]))
    /\ (story = "stale" /\ n = 4 => ~Intent!Selection(s, <<"stale", Folded4, {}, "a">>, [s EXCEPT !.rows = Folded4]))
    /\ (story = "tabs" /\ n = 4 => ~Intent!Reload(s, Stories[story][5], [s EXCEPT !.chosen = "b"]))
    /\ (story = "tabs" /\ n = 4 => ~Intent!Tabs(s, <<"stale", <<"plan">>, {}, "b">>, [s EXCEPT !.plan = "b"]))
    /\ (story = "tabs" /\ n = 5 => ~Intent!Tabs(s, Tab, [s EXCEPT !.chosen = "c"]))
    /\ (story = "two" /\ n = 10 => ~Intent!OtherFolds(s, Enter, [Toggle(s) EXCEPT !.expanded = {"fold"}]))
    /\ (story = "linked" /\ n = 9 => ~Intent!Exit(s, Paste, [s EXCEPT !.closed = TRUE]))
    /\ (story = "answers" /\ n = 1 =>
        ~Intent!Selection(s, <<"load", <<"answer", "answer2">>>>, [s EXCEPT !.rows = <<"answer", "answer2">>, !.selected = "answer2"]))
    /\ (story = "closed" /\ n = 2 =>
        ~Intent!Selection(s, <<"load", <<"old", "plan">>>>, [s EXCEPT !.rows = <<"old", "plan">>]))
    /\ (story = "legacy" /\ n = 1 => ~Intent!Preview(s, Enter, [Show(s, "plan") EXCEPT !.visible.ticket = 1]))
    /\ (story = "reopen" /\ n = 6 => ~Intent!Cache(s, <<"root", 2>>, [s EXCEPT !.jobs[2].stage = "done"]))
    /\ (story = "drop" /\ n = 3 =>
        ~Intent!Selection(s, Stories[story][4], [s EXCEPT !.rows = Folded5, !.selected = "jump5"]))
=============================================================================
