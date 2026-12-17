---------------------------- MODULE MCChatLinks ----------------------------
EXTENDS ChatLinksClients
INSTANCE ChatLinksSpec
CONSTANTS MaxClaims, MaxPairs, MaxParts, MaxEvents

Words(alphabet, n) == UNION {[1..k -> alphabet] : k \in 0..n}
Claims == {"codex", "pi"} \X {"", "s", "c:1"} \X {"", "y"}
Pairs == ({"codex", "pi"} \X {"", "call"} \X {"", "s", "y", ".."})
         \cup {<<"other", "", "s">>, <<"pi", "other", "s">>}
Parts == {<<"[", "x", "A", ")">>, <<"[", "x", "B", ")">>, <<"[", "X", ")">>,
          <<"[", "63", "A", ")">>, <<"[", "64", "B", ")">>, <<"A", ")">>,
          <<"[", "B", " ", ")">>, <<"[">>, <<" ">>}
RECURSIVE Join(_)
Join(parts) == IF parts = <<>> THEN <<>> ELSE Head(parts) \o Join(Tail(parts))
Rows == {Join(p) : p \in Words(Parts, MaxParts)} \cup {<<"[", "A">>}
Events == ({"plan", "setup", "quick"} \X {"A", "B", "X", "-"}) \cup {<<"done", "-">>}

Start ==
    \/ Init([kind : {"round"}, args : Words(Claims, MaxClaims)])
    \/ Init([kind : {"parse"}, args : Words(Pairs, MaxPairs)])
    \/ Init([kind : {"links"}, args : [tokens : Rows, answer : BOOLEAN]])
    \/ Init([kind : {"record"}, args : Words(Events, MaxEvents)])
=============================================================================
