------------------------- MODULE TraceInstallLock -------------------------
(***************************************************************************)
(* Trace replay: Log is what a recorded run of real installs did, in       *)
(* order: each install's command starting (run), what it started writing   *)
(* the tool's folder (write) and ending (die), each install returning the  *)
(* tool (done), and an install stopping because what its command started   *)
(* outlived its time limit (stop). TraceSpec keeps the behaviors of        *)
(* InstallLock that do the same in that order, with the installs'          *)
(* unobserved steps (opening and trying the lock, the drains, publishing,  *)
(* a command's own process exiting) anywhere between them, Killed's        *)
(* installs killed at any step, and Stopped's installs giving up           *)
(* (GiveUp, EndGrace).                                                     *)
(* TLC violating TraceUnfinished means some behavior of the model matches  *)
(* the whole log; finishing without a violation means none does, a         *)
(* disagreement between the model and the code.                            *)
(***************************************************************************)
EXTENDS InstallLock, Sequences

CONSTANTS Log, Killed, Stopped

VARIABLE i
traceVars == <<vars, i>>

Logged(e) ==
    CASE e.k = "run" -> alive[e.p] /\ Run(e.p)
      [] e.k = "write" -> Write(e.p)
      [] e.k = "die" -> Die(e.p)
      [] e.k = "done" -> alive[e.p] /\ (Release(e.p) \/ (Try(e.p) /\ pc'[e.p] = "done"))
      [] e.k = "stop" -> alive[e.p] /\ Abandon(e.p)
      [] OTHER -> FALSE

Silent ==
    \E p \in Procs :
        \/ alive[p] /\ (Open(p) \/ FindJob(p) \/ (Try(p) /\ pc'[p] = "end") \/ EndJob(p) \/ Acquired(p) \/ ChildExit(p) \/ AfterCommand(p) \/ Publish(p))
        \/ p \in Killed /\ Crash(p)
        \/ p \in Stopped /\ alive[p] /\ (GiveUp(p) \/ EndGrace(p))

TraceInit == Init /\ i = 0

TraceNext ==
    \/ i < Len(Log) /\ Logged(Log[i + 1]) /\ i' = i + 1
    \/ Silent /\ i' = i

TraceSpec == TraceInit /\ [][TraceNext]_traceVars

TraceUnfinished == i < Len(Log)
=============================================================================
