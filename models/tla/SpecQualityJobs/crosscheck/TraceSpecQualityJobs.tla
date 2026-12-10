--------------------------- MODULE TraceSpecQualityJobs ---------------------------
(***************************************************************************)
(* Trace replay: Log is what one real `pdd-kit tool <backend> mutate` run  *)
(* showed, in order. Its checks log each start, with the tree, the         *)
(* mutant's position and whether it is a rerun alone; the replay logs when *)
(* it sent the run SIGINT, and how the run ended: its report (the outcomes *)
(* of the positions it lists, why it stopped, how many workers ran), or no *)
(* report and the exit status of a run SIGINT stopped. TraceSpec keeps the *)
(* behaviors of SpecQualityJobs that start the same checks in the same     *)
(* order and end the same way, with the run's unobserved steps (taking a   *)
(* mutant, a check settling, a cache write, the budget's timer, the        *)
(* cancel's arrival after SIGINT was sent) anywhere between them. Each     *)
(* entry's `late` says it was logged once the budget could have run out:   *)
(* the timer fires after every entry that isn't. TLC violating             *)
(* TraceUnfinished means some behavior of the model matches the whole log; *)
(* finishing without a violation means none does, a disagreement between   *)
(* the model and the code.                                                 *)
(***************************************************************************)
EXTENDS SpecQualityJobs

CONSTANTS Log, Planned   \* Planned: the run's --max mutants, which its report's stopped reason compares with

VARIABLES i, sent, pending   \* sent: SIGINT was sent; pending: a rerun's check started and hasn't ended in the model
traceVars == <<vars, i, sent, pending>>

\* stoppedReason, the proved rule the report's `stopped` comes from.
Survivors(r) == Cardinality({j \in 1..Len(r) : r[j] = "survived"})
StoppedReason(reported, survivors, budgetOut) ==
    IF reported >= Planned THEN "none" ELSE IF survivors > 0 THEN "survivor" ELSE IF budgetOut THEN "budget" ELSE "sample"

Observe(e) ==
    CASE e.k = "start" -> \E w \in Workers : w = e.w /\ wpos[w] = e.p /\ Spawn(w) /\ wst'[w] = "running" /\ UNCHANGED <<sent, pending>>
      [] e.k = "rerun" -> /\ e.w = 1 /\ phase = "rerun" /\ rerunning /\ ~cancelled /\ ~timeUp /\ ~pending
                          /\ rerunList[rerunI] = e.p
                          /\ pending' = TRUE /\ UNCHANGED <<vars, sent>>
      [] e.k = "cancel" -> sent' = TRUE /\ UNCHANGED <<vars, pending>>
      [] e.k = "report" -> /\ Report
                           /\ e.positions = [j \in 1..Len(report') |-> j - 1] /\ e.outcomes = report'
                           /\ e.jobs = W
                           /\ e.stopped = StoppedReason(Len(report'), Survivors(report'), timeUp)
                           /\ UNCHANGED <<sent, pending>>
      [] e.k = "failed" -> phase = "failed" /\ sent /\ UNCHANGED <<vars, sent, pending>>

\* The budget's timer fires only once every entry logged before the budget could have run out is read.
BudgetMayFire == i = Len(Log) \/ Log[i + 1].late

\* The run's steps no log line shows. A rerun's check settles with an outcome only once its start is logged; the budget
\* or a cancel can end a rerun before its check starts.
Unobserved ==
    \/ /\ \/ \E w \in Workers : Take(w) \/ Publish(w) \/ Killed(w) \/ (\E o \in Outcomes : End(w, o)) \/ (Spawn(w) /\ wst'[w] # "running")
          \/ AllDone \/ RerunStep \/ RerunBegin \/ (sent /\ Cancel) \/ (BudgetMayFire /\ Budget)
       /\ UNCHANGED pending
    \/ (RerunCancelled \/ RerunCut) /\ pending' = FALSE
    \/ pending /\ (\E o \in Outcomes : RerunRun(o)) /\ pending' = FALSE

TraceInit == Init /\ i = 0 /\ sent = FALSE /\ pending = FALSE

TraceNext ==
    \/ i < Len(Log) /\ Observe(Log[i + 1]) /\ i' = i + 1
    \/ Unobserved /\ UNCHANGED <<i, sent>>

TraceSpec == TraceInit /\ [][TraceNext]_traceVars

TraceUnfinished == i < Len(Log)
=============================================================================
