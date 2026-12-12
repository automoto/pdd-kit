-------------------------- MODULE ChatLinksSpots --------------------------
EXTENDS ChatLinksClients
INSTANCE ChatLinksSpec

Ordered == [kind |-> "round", args |-> << <<"codex", "c:1", "y">>, <<"pi", "", "">> >>]
Misplaced == [kind |-> "parse", args |-> << <<"codex", "", "s">>, <<"pi", "", "">>, <<"codex", "call", "y">> >>]
Repeated == [kind |-> "parse", args |-> << <<"pi", "", "s">>, <<"pi", "call", "c:1">>, <<"pi", "call", "y">> >>]
LabelEdge == [kind |-> "links", args |-> [tokens |-> <<"[", "63", "A", ")", "[", "64", "B", ")">>, answer |-> FALSE]]
TrailingBad == [kind |-> "links", args |-> [tokens |-> <<"[", "x", "A", ")", "[", "x", "B", ")", "[", "X", ")">>, answer |-> TRUE]]
Broken == [kind |-> "links", args |-> [tokens |-> <<"[", "B", " ", ")", "[", "A">>, answer |-> FALSE]]
Replace == [kind |-> "record", args |-> << <<"setup", "A">>, <<"setup", "-">>, <<"quick", "X">>, <<"done", "-">> >>]
History == [kind |-> "record", args |-> << <<"plan", "A">>, <<"plan", "X">>, <<"plan", "B">> >>]
Begin == Init({Ordered}) \/ Init({Misplaced, Repeated}) \/ Init({LabelEdge, TrailingBad, Broken}) \/ Init({Replace, History})

SpotClaimOrder == job = Ordered /\ Len(log) = 2 =>
    /\ log[1] = << <<"codex", "", "c:1">>, <<"codex", "call", "y">>, <<"pi", "", "">> >>
    /\ log[2] = [accepted |-> TRUE, sessions |-> Ordered.args]
SpotWrongAgent == job = Misplaced /\ Len(log) = 1 => log[1] = [accepted |-> FALSE, sessions |-> <<>>]
SpotLastCall == job = Repeated /\ Len(log) = 1 => log[1] = [accepted |-> TRUE, sessions |-> << <<"pi", "s", "y">> >>]
SpotLabelLimit == job = LabelEdge /\ Len(log) = 2 =>
    log[1] = <<[start |-> 0, end |-> 118, reference |-> "A"], [start |-> 183, end |-> 237, reference |-> "B"]>>
SpotLastValid == job = TrailingBad /\ Len(log) = 2 => Len(log[1]) = 3 /\ log[2] = "B"
SpotBroken == job = Broken /\ Len(log) = 2 => log = << <<>>, "omit" >>
SpotReplaced == job = Replace /\ Len(log) = 4 =>
    /\ log[2].rows.setup = "-" /\ log[2].readable
    /\ ~log[3].readable /\ log[4].readable /\ log[4].rows.quick = "none"
SpotBadHistory == job = History /\ Len(log) = 3 =>
    /\ log[3].rows.plan = <<"A", "X", "B">> /\ ~log[3].readable
=============================================================================
