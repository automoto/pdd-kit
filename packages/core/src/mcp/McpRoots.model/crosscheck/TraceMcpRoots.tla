--------------------------- MODULE TraceMcpRoots ---------------------------
(***************************************************************************)
(* Trace replay: Log is what a recorded run of the real `pdd-kit mcp` read *)
(* and wrote, in order. TraceSpec keeps the behaviors of McpRoots that     *)
(* read the same messages and write the same lines in that order, with the *)
(* server's unobserved steps (timers, I/O, resumed handlers) anywhere      *)
(* between them. TLC violating TraceUnfinished means some behavior of the  *)
(* model matches the whole log; finishing without a violation means none   *)
(* does, a disagreement between the model and the code.                    *)
(* Each path check reads a call's path the way the replay made it resolve  *)
(* on disk, which the log records with the call (LoggedKinds).             *)
(***************************************************************************)
EXTENDS McpRoots

CONSTANT Log

VARIABLE i
traceVars == <<vars, i>>

Inputs == {"init", "notify", "call", "cancel", "answer", "error", "close"}

Read(e) ==
    CASE e.k = "init" -> Initialize(e.roots)
      [] e.k = "notify" -> Notify
      [] e.k = "call" -> CallArrives(e.c, e.valid, e.t)
      [] e.k = "cancel" -> Cancel(e.c)
      [] e.k = "answer" -> ClientAnswers(e.r, e.folders)
      [] e.k = "error" -> ClientAnswersError(e.r)
      [] e.k = "close" -> CloseStdin

Silent == asked' = asked /\ nresp' = nresp /\ ended' = ended

Wrote(e) ==
    CASE e.k = "request" -> asked' = asked + 1 /\ asked' = e.r /\ nresp' = nresp /\ ended' = ended
      [] e.k = "response" -> /\ nresp' = [nresp EXCEPT ![e.c] = @ + 1]
                             /\ rkind'[e.c] = e.kind
                             /\ asked' = asked /\ ended' = ended
      [] e.k = "end" -> ended' /\ ~ended /\ asked' = asked /\ nresp' = nresp
      [] OTHER -> FALSE

Written(n) == i + n <= Len(Log) /\ Log[i + n].k \notin Inputs /\ Wrote(Log[i + n])

\* How call c's path resolves on disk: the replay made it so, and logged it with the call.
LoggedKinds == [c \in Calls |-> {Log[j].pk : j \in {j \in 1..Len(Log) : Log[j].k = "call" /\ Log[j].c = c}}]

TraceInit == Init /\ i = 0

TraceNext ==
    \/ /\ i < Len(Log) /\ Log[i + 1].k \in Inputs
       /\ Read(Log[i + 1])
       /\ \/ Silent /\ i' = i + 1
          \/ Written(2) /\ i' = i + 2
    \/ /\ ServerNextFor(LoggedKinds)
       /\ \/ Silent /\ i' = i
          \/ Written(1) /\ i' = i + 1

TraceSpec == TraceInit /\ [][TraceNext]_traceVars

TraceUnfinished == i < Len(Log)
=============================================================================
