--------------------------- MODULE SpecQualityJobsSpec ---------------------------
(***************************************************************************)
(* What mutate's parallel run must guarantee, stated over the variables of *)
(* SpecQualityJobs. Its words:                                             *)
(* - a tree "works" while its worker refreshes it, writes a mutant in it,  *)
(*   or runs a check in it (treeWork);                                     *)
(* - a mutant "starts" when a worker takes it to prepare (wst becomes      *)
(*   "prep"), and its check "starts" when runProcess spawns it (wst        *)
(*   becomes "running"); a cached mutant never starts;                     *)
(* - a rerun "begins" when the alone-rerun loop refreshes tree 1 to run a  *)
(*   mutant again (rerunning becomes TRUE);                                *)
(* - a survivor's stop is "published" once its outcome is in the cache     *)
(*   (stopAt moves to it);                                                 *)
(* - the run's "last look" for the caller's cancel comes once its checks   *)
(*   and alone-reruns have ended, before it writes its report (phase       *)
(*   "rerun" ends there);                                                  *)
(* - the run "fails" when its promise rejects (phase "failed"), and        *)
(*   "reports" when it writes its report (phase "done"); the model takes   *)
(*   every copy, cache and report write as succeeding, so a run that fails *)
(*   for a failed write is outside it;                                     *)
(* - the report is which mutants it lists, in the order tried, with their  *)
(*   outcomes; the written report then orders them by place in the files.  *)
(***************************************************************************)
EXTENDS Naturals, Sequences

CONSTANTS W, N, Cached, CachedOutcome, Iterating, Budgeted, Fixed

VARIABLES next, wst, wpos, stop, results, stopAt, timeUp, cancelled, phase, rerunList, rerunI, started, treeWork, report, rerunning

vars == <<next, wst, wpos, stop, results, stopAt, timeUp, cancelled, phase, rerunList, rerunI, started, treeWork, report, rerunning>>

Workers == 1..W
Positions == 0..(N - 1)
Settled == {"killed", "survived", "unviable"}

Starts(w) == wst[w] # "prep" /\ wst'[w] = "prep"
ChecksStart(w) == wst[w] # "running" /\ wst'[w] = "running"

\* A worker refreshes its tree only while no check of its runs there, and the reruns wait for every worker to stop
RefreshesOnlyFree == \A w \in Workers : Starts(w) => ~treeWork[w]
RerunsAfterWorkers == phase \in {"rerun", "report", "done"} => \A w \in Workers : wst[w] = "done" /\ ~treeWork[w]
TreeWorksWhileUsed == \A w \in Workers : treeWork[w] <=> wst[w] \in {"prep", "running"}
\* A tree works exactly while its worker prepares or checks a mutant in it, and the reruns use tree 1 only once every worker has stopped, so no two checks ever share a tree
TreeFreeBeforeRefresh == [][RefreshesOnlyFree]_vars /\ []RerunsAfterWorkers /\ []TreeWorksWhileUsed

\* In each step, a worker starts only a mutant not yet started, before the stop, the budget and a cancel; a check, only before its stop, the budget and a cancel; a rerun, before the last two
StartsWithinLimits ==
    /\ \A w \in Workers :
        /\ Starts(w) => (wpos'[w] \notin started /\ wpos'[w] < stopAt /\ ~timeUp /\ ~cancelled)
        /\ ChecksStart(w) => (~stop[w] /\ ~timeUp /\ ~cancelled)
    /\ (~rerunning /\ rerunning') => (~timeUp /\ ~cancelled)
\* Each mutant starts at most once, none after a published survivor before it, the budget or a cancel; no check starts once a signal for it fired; no rerun begins after either
StartsOnceWithinLimits == [][StartsWithinLimits]_vars

\* A survivor's published stop reaches every worker then preparing or checking a later mutant
StopReachesLater == stopAt' # stopAt => \A w \in Workers : (wst'[w] \in {"prep", "running"} /\ wpos'[w] > stopAt') => stop'[w]
SurvivorStopsLaterMutants == [][StopReachesLater]_vars

\* In each step, an outcome changes only in a rerun of a run of more than one worker, at the loop's mutant, from one not settled, and to none only once the budget ran out
OnlyRerunChanges ==
    \A p \in Positions : (results[p] # "none" /\ results'[p] # results[p]) =>
        /\ phase = "rerun" /\ W > 1 /\ results[p] \notin Settled
        /\ rerunI <= Len(rerunList) /\ p = rerunList[rerunI]
        /\ results'[p] = "none" => timeUp
\* A recorded outcome changes only in the alone-rerun loop, for the mutant it is at, and only from a timeout or an abnormal end: to its rerun's outcome, or to none once the budget ran out
OutcomesKeptButUnsettled == [][OnlyRerunChanges]_vars

\* The report lists the first mutants tried, each with its outcome, up to the first with none, the last mutant, or an iteration run's first survivor
ReportListsTheOrderedPrefix ==
    phase = "done" =>
        /\ Len(report) <= N
        /\ \A i \in 1..Len(report) : report[i] # "none" /\ report[i] = results[i - 1]
        /\ Iterating => \A i \in 1..(Len(report) - 1) : report[i] # "survived"
        /\ \/ Len(report) = N
           \/ results[Len(report)] = "none"
           \/ Iterating /\ Len(report) > 0 /\ report[Len(report)] = "survived"

\* A run fails only when the caller cancelled it, and then writes no report
FailsOnlyWhenCancelled == phase = "failed" => cancelled /\ report = <<>>

\* A run the caller cancels before its last look fails and writes no report, even when no check was running to reject
CancelledRunWritesNoReport == [](cancelled /\ phase \in {"parallel", "rerun"} => [](phase # "done"))

\* Every run ends, by writing its report or failing, and a failed one leaves no worker working in a tree and no rerun under way
RunEnds ==
    /\ <>(phase \in {"done", "failed"})
    /\ phase = "failed" ~> (\A w \in Workers : wst[w] = "done" /\ ~treeWork[w]) /\ ~rerunning
=============================================================================
