------------------------- MODULE AgentProgressSpec -------------------------
EXTENDS Sequences, FiniteSets
CONSTANT Workers
VARIABLES jobs, shown

Footer(r) == CASE r = "absent" -> <<>>
               [] r = "invalid" -> <<"warning">>
               [] r = "check" -> <<"checkingBar">>
               [] r \in {"quick1", "quick2"} -> <<"blue">>
               [] r = "green" -> <<"green">>
               [] OTHER -> <<"writingBar">>

StatusResult(j) ==
    LET pdd == Footer(j.record) IN
    /\ shown = j.before
    /\ j.out = CASE j.call.own = "original" -> <<"original">> \o pdd
                 [] j.call.own = "" /\ j.record = "absent" /\ j.call.agent = "droid" -> <<"idle">>
                 [] OTHER -> pdd

\* TLC checked serial calls: status shows any original before any current line without changing hook memory, and only Droid shows idle when both are absent.
StatusRefresh ==
    \A i \in Workers : LET j == jobs[i] IN
        j.pc = "done" => (j.call.kind = "status-line" => StatusResult(j))

Message(r) == CASE r = "absent" -> ""
                [] r = "invalid" -> "warning"
                [] r = "check" -> "checking"
                [] r \in {"quick1", "quick2"} -> "blue"
                [] r = "green" -> "green"
                [] OTHER -> "writing"

HookResult(j) ==
    LET key == <<j.call.agent, j.call.session>>
        text == Message(j.record)
        send == text # "" /\ j.call.io = "ok" /\ text # j.before[key]
    IN /\ j.stored = send
       /\ shown = IF send THEN [j.before EXCEPT ![key] = text] ELSE j.before
       /\ j.out = CASE j.call.agent = "gemini" -> IF send THEN <<"systemMessage", text>> ELSE <<"{}">>
                    [] j.call.agent = "copilot" -> IF send THEN <<"progress", text>> ELSE <<>>

\* TLC checked serial hooks: each agent and session gets a changed nonempty message on successful storage, but a read or save failure sends nothing.
HookChange ==
    \A i \in Workers : LET j == jobs[i] IN
        j.pc = "done" => (j.call.kind = "hook" => HookResult(j))

Peers(i) == {w \in Workers : jobs[w].call.agent = jobs[i].call.agent /\ jobs[w].call.session = jobs[i].call.session}
Green(i) == IF jobs[i].call.agent = "gemini" THEN <<"systemMessage", "green">> ELSE <<"progress", "green">>
Quiet(i) == IF jobs[i].call.agent = "gemini" THEN <<"{}">> ELSE <<>>

\* TLC checked two completing hooks on a fresh green note with working storage: exactly one reply per distinct agent and session announces green.
OneEach ==
    (\A i \in Workers : jobs[i].pc = "done") =>
        \A i \in Workers :
            /\ jobs[i].out \in {Green(i), Quiet(i)}
            /\ shown[<<jobs[i].call.agent, jobs[i].call.session>>] = "green"
            /\ Cardinality({w \in Peers(i) : jobs[w].out = Green(w)}) = 1
=============================================================================
