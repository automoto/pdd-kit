--------------------------- MODULE SpecQualityJobs ---------------------------
(***************************************************************************)
(* How `pdd-kit tool <backend> mutate` runs a run's mutants: the parallel  *)
(* phase in spec-quality-tools.ts, its alone-reruns, its last look for the *)
(* caller's cancel, and its report, step by step. Workers 1..W share one   *)
(* cursor (`next++`). Worker w checks each mutant it takes in its own      *)
(* tree, tree-w: it refreshes the tree and writes the mutant (Take),       *)
(* starts the check (Spawn), and the check settles with an outcome (End)   *)
(* or, once a signal for it fired, with none (Killed). A killed, survived  *)
(* or unviable outcome is written to the cache before an iteration run's   *)
(* survivor stops the later mutants (Publish). An iteration run's first    *)
(* survivor stops every later mutant, the budget's timer stops every       *)
(* running one, and the caller's cancel fails the run. The decisions are   *)
(* the proved rules of mutate-job-rules.ts, restated here: CheckTakes is   *)
(* takesNext, Reruns is rerunsAlone and ReportedLength is reportedLength.  *)
(*                                                                         *)
(* What the model takes from the code without modelling it:                *)
(* - worker w's tree is a folder only w uses (treeOf: tree-w, or a new     *)
(*   tree-w-k once a check of w's left processes running), and the         *)
(*   alone-reruns use worker 1's only once every worker's loop has         *)
(*   returned;                                                             *)
(* - a check runs as one process group (a job object on Windows), and      *)
(*   runProcess settles only once its leader has exited, after ending the  *)
(*   group when a signal fired; a check that left processes running in it  *)
(*   ends as an error, and its worker goes on in new folders; a process    *)
(*   that left both is outside the model;                                  *)
(* - each step here is code between two awaits, which Node runs whole: it  *)
(*   runs one callback at a time, and a signal's handler between them. A   *)
(*   rerun alone is two steps: RerunBegin marks the start of its           *)
(*   preparation, once the loop's look for a cancel has passed; RerunRun,  *)
(*   RerunCut or RerunCancelled settles it. Its tree's refresh, mutant     *)
(*   write and environment setup yield between them, and the budget's      *)
(*   timer or the caller's cancel can come during that preparation or its  *)
(*   check: the model takes them as coming between RerunBegin and the step *)
(*   that settles the rerun, whose runProcess then refuses to start the    *)
(*   check or kills it. No worker runs then;                               *)
(* - every tree copy, cache write and report write succeeds: one that      *)
(*   fails rejects the run, which the model leaves out, so its runs fail   *)
(*   only when cancelled.                                                  *)
(* The report here is which mutants the written report lists, in the order *)
(* tried, with their outcomes. The written report then lists them by their *)
(* place in the files, which the model doesn't cover.                      *)
(***************************************************************************)
EXTENDS Naturals, Sequences, FiniteSets

CONSTANTS
    W,          \* how many workers run (workerCount's answer)
    N,          \* how many mutants the run tries
    Cached,     \* the positions whose outcome an iteration run reuses from the cache
    CachedOutcome, \* their outcomes, each killed, survived or unviable
    Iterating,  \* --sample or --budget: the run stops at its first survivor
    Budgeted,   \* --budget: a timer stops the run
    Fixed       \* FALSE: the run before a worker or a rerun stopped at the caller's cancel, and before its last look

Workers == 1..W
Positions == 0..(N - 1)
Outcomes == {"killed", "survived", "unviable", "timeout", "error"}
Settled == {"killed", "survived", "unviable"}
None == "none"
Infinity == N + W + 1   \* stopAt before any survivor: past every position the cursor reaches

VARIABLES
    next,       \* the shared cursor: the position the next worker to ask takes
    wst,        \* each worker: "idle" (asking), "prep" (refreshing its tree, writing the mutant), "running" (its check runs),
                \* "keeping" (writing a settled outcome to the cache), "done" (its loop returned)
    wpos,       \* the position each worker works on
    stop,       \* each worker's own stop signal: an iteration run's published survivor before its mutant
    results,    \* each position's outcome, or None
    stopAt,     \* an iteration run's first published survivor, or Infinity
    timeUp,     \* the budget ran out
    cancelled,  \* the caller cancelled
    phase,      \* "parallel"; "rerun" (the alone-reruns, then the last look for a cancel); "report" (writing it);
                \* "done" (report written) or "failed" (the run rejected)
    rerunList,  \* the reported positions, as the alone-rerun loop took them
    rerunI,     \* where that loop is
    started,    \* every position a worker began to prepare, in the parallel phase
    treeWork,   \* each tree: whether a refresh or a check is working in it
    report,     \* the report's outcomes, in the order tried, once written
    rerunning   \* a rerun alone is under way in tree 1: from its tree's refresh until its check settles

vars == <<next, wst, wpos, stop, results, stopAt, timeUp, cancelled, phase, rerunList, rerunI, started, treeWork, report, rerunning>>

\* takesNext: a worker takes a mutant only while one is left, before an iteration run's first published survivor,
\* within the budget and before the run is cancelled.
CheckTakes(p) == p < N /\ p < stopAt /\ ~timeUp /\ (Fixed => ~cancelled)

\* rerunsAlone
Reruns(o) == W > 1 /\ o \notin Settled

\* reportedLength: the longest prefix of positions with outcomes, ending at an iteration run's first survivor.
RECURSIVE Prefix(_, _)
Prefix(r, k) ==
    IF k >= N \/ r[k] = None THEN k
    ELSE IF Iterating /\ r[k] = "survived" THEN k + 1
    ELSE Prefix(r, k + 1)
ReportedLength(r) == Prefix(r, 0)

\* record's last part, once its outcome is in the cache: an iteration run's survivor before stopAt moves stopAt there
\* and stops every worker preparing or checking a later mutant.
Publication(p, o) ==
    IF Iterating /\ o = "survived" /\ p < stopAt
       THEN /\ stopAt' = p
            /\ stop' = [w \in Workers |-> stop[w] \/ (wst[w] \in {"prep", "running"} /\ wpos[w] > p)]
       ELSE UNCHANGED <<stopAt, stop>>

Init ==
    /\ next = 0
    /\ wst = [w \in Workers |-> "idle"]
    /\ wpos = [w \in Workers |-> 0]
    /\ stop = [w \in Workers |-> FALSE]
    /\ results = [p \in Positions |-> None]
    /\ stopAt = Infinity
    /\ timeUp = FALSE
    /\ cancelled = FALSE
    /\ phase = "parallel"
    /\ rerunList = <<>>
    /\ rerunI = 1
    /\ started = {}
    /\ treeWork = [w \in Workers |-> FALSE]
    /\ report = <<>>
    /\ rerunning = FALSE

\* A worker asks for a mutant: it takes the cursor's position and moves the cursor on. One it can't take ends its loop;
\* a cached one is recorded and published at once, with no cache write; any other it starts to prepare in its tree.
Take(w) ==
    /\ wst[w] = "idle" /\ phase \in {"parallel", "failed"}
    /\ next' = next + 1
    /\ IF ~CheckTakes(next)
          THEN /\ wst' = [wst EXCEPT ![w] = "done"]
               /\ UNCHANGED <<wpos, stop, results, stopAt, started, treeWork>>
          ELSE IF next \in Cached
               THEN /\ results' = [results EXCEPT ![next] = CachedOutcome[next]]
                    /\ Publication(next, CachedOutcome[next])
                    /\ UNCHANGED <<wst, wpos, started, treeWork>>
               ELSE /\ wst' = [wst EXCEPT ![w] = "prep"]
                    /\ wpos' = [wpos EXCEPT ![w] = next]
                    /\ stop' = [stop EXCEPT ![w] = FALSE]
                    /\ started' = started \cup {next}
                    /\ treeWork' = [treeWork EXCEPT ![w] = TRUE]
                    /\ UNCHANGED <<results, stopAt>>
    /\ UNCHANGED <<timeUp, cancelled, phase, rerunList, rerunI, report, rerunning>>

\* The tree is fresh and the mutant written; runProcess starts the check unless a signal already fired: the caller's
\* cancel makes it throw and the run reject, a stop or the budget ends the mutant with no outcome.
Spawn(w) ==
    /\ wst[w] = "prep"
    /\ IF cancelled
          THEN /\ wst' = [wst EXCEPT ![w] = "done"]
               /\ treeWork' = [treeWork EXCEPT ![w] = FALSE]
               /\ phase' = IF phase = "done" THEN "done" ELSE "failed"
          ELSE IF stop[w] \/ timeUp
               THEN /\ wst' = [wst EXCEPT ![w] = "idle"]
                    /\ treeWork' = [treeWork EXCEPT ![w] = FALSE]
                    /\ UNCHANGED phase
               ELSE /\ wst' = [wst EXCEPT ![w] = "running"]
                    /\ UNCHANGED <<treeWork, phase>>
    /\ UNCHANGED <<next, wpos, stop, results, stopAt, timeUp, cancelled, rerunList, rerunI, started, report, rerunning>>

\* The check settles on its own, no signal for it having fired: its outcome is recorded. A killed, survived or unviable
\* one is then written to the cache, before it is published; any other has nothing to publish.
End(w, o) ==
    /\ wst[w] = "running" /\ ~stop[w] /\ ~timeUp /\ ~cancelled
    /\ results' = [results EXCEPT ![wpos[w]] = o]
    /\ wst' = [wst EXCEPT ![w] = IF o \in Settled THEN "keeping" ELSE "idle"]
    /\ treeWork' = [treeWork EXCEPT ![w] = FALSE]
    /\ UNCHANGED <<next, wpos, stop, stopAt, timeUp, cancelled, phase, rerunList, rerunI, started, report, rerunning>>

\* The cache write is done: the outcome is published, and the worker asks again.
Publish(w) ==
    /\ wst[w] = "keeping"
    /\ Publication(wpos[w], results[wpos[w]])
    /\ wst' = [wst EXCEPT ![w] = "idle"]
    /\ UNCHANGED <<next, wpos, results, timeUp, cancelled, phase, rerunList, rerunI, started, treeWork, report, rerunning>>

\* A signal fired before the check settled: runProcess kills the check's process group and settles once its leader has
\* exited. A stop or the budget ends the mutant with no outcome; the caller's cancel rejects, and the run with it.
Killed(w) ==
    /\ wst[w] = "running" /\ (stop[w] \/ timeUp \/ cancelled)
    /\ treeWork' = [treeWork EXCEPT ![w] = FALSE]
    /\ IF cancelled
          THEN /\ wst' = [wst EXCEPT ![w] = "done"]
               /\ phase' = IF phase = "done" THEN "done" ELSE "failed"
          ELSE /\ wst' = [wst EXCEPT ![w] = "idle"]
               /\ UNCHANGED phase
    /\ UNCHANGED <<next, wpos, stop, results, stopAt, timeUp, cancelled, rerunList, rerunI, started, report, rerunning>>

\* The budget's timer, which the run clears once its reruns and its last look for a cancel are over.
Budget ==
    /\ Budgeted /\ ~timeUp /\ phase \in {"parallel", "rerun"}
    /\ timeUp' = TRUE
    /\ UNCHANGED <<next, wst, wpos, stop, results, stopAt, cancelled, phase, rerunList, rerunI, started, treeWork, report, rerunning>>

Cancel ==
    /\ ~cancelled /\ phase \notin {"done", "failed"}
    /\ cancelled' = TRUE
    /\ UNCHANGED <<next, wst, wpos, stop, results, stopAt, timeUp, phase, rerunList, rerunI, started, treeWork, report, rerunning>>

\* Every worker's loop returned: Promise.all resolves, and the alone-rerun loop takes the reported positions. With one
\* worker it reruns none (rerunsAlone), and the run goes straight to its last look for a cancel.
AllDone ==
    /\ phase = "parallel" /\ \A w \in Workers : wst[w] = "done"
    /\ phase' = "rerun"
    /\ rerunList' = [i \in 1..ReportedLength(results) |-> i - 1]
    /\ rerunI' = 1
    /\ UNCHANGED <<next, wst, wpos, stop, results, stopAt, timeUp, cancelled, started, treeWork, report, rerunning>>

\* One step of the alone-rerun loop, while no rerun is under way and before the caller cancels. Past its list or stopAt
\* the loop ends, and the run's last look finds no cancel: it writes its report. A settled outcome is skipped. With the
\* budget spent, the next mutant to rerun loses its outcome, and the loop ends.
RerunStep ==
    /\ phase = "rerun" /\ ~rerunning /\ (Fixed => ~cancelled)
    /\ IF rerunI > Len(rerunList) \/ rerunList[rerunI] > stopAt
          THEN /\ phase' = "report" /\ UNCHANGED <<results, rerunI>>
          ELSE LET p == rerunList[rerunI] IN
               IF ~Reruns(results[p])
                  THEN /\ rerunI' = rerunI + 1 /\ UNCHANGED <<results, phase>>
               ELSE /\ timeUp
                    /\ results' = [results EXCEPT ![p] = None] /\ phase' = "report" /\ UNCHANGED rerunI
    /\ UNCHANGED <<next, wst, wpos, stop, stopAt, timeUp, cancelled, rerunList, started, treeWork, report, rerunning>>

\* A rerun begins, within the budget and before the caller cancels: runMutant starts to refresh tree 1, write the mutant
\* and start its check, which can yield. Before the fix, a rerun began after the caller's cancel too.
RerunBegin ==
    /\ phase = "rerun" /\ ~rerunning /\ (Fixed => ~cancelled) /\ ~timeUp
    /\ rerunI <= Len(rerunList)
    /\ LET p == rerunList[rerunI] IN p <= stopAt /\ Reruns(results[p])
    /\ rerunning' = TRUE
    /\ UNCHANGED <<next, wst, wpos, stop, results, stopAt, timeUp, cancelled, phase, rerunList, rerunI, started, treeWork, report>>

\* The rerun's check settles on its own, no signal for it having fired: its new outcome is recorded, cached and published.
RerunRun(o) ==
    /\ phase = "rerun" /\ rerunning /\ ~cancelled /\ ~timeUp
    /\ LET p == rerunList[rerunI] IN
       /\ results' = [results EXCEPT ![p] = o]
       /\ Publication(p, o)
    /\ rerunI' = rerunI + 1
    /\ rerunning' = FALSE
    /\ UNCHANGED <<next, wst, wpos, timeUp, cancelled, phase, rerunList, started, treeWork, report>>

\* The budget stops the rerun under way: its mutant has no outcome, and the loop ends.
RerunCut ==
    /\ phase = "rerun" /\ rerunning /\ ~cancelled /\ timeUp
    /\ results' = [results EXCEPT ![rerunList[rerunI]] = None]
    /\ phase' = "report"
    /\ rerunning' = FALSE
    /\ UNCHANGED <<next, wst, wpos, stop, stopAt, timeUp, cancelled, rerunList, rerunI, started, treeWork, report>>

\* The caller cancelled before the run's last look: the next rerun's check for a cancel, the rerun under way's
\* runProcess, or the last look itself throws, and the run rejects with no report, once the rerun's check has ended.
\* Before the fix, only a rerun under way did.
RerunCancelled ==
    /\ phase = "rerun" /\ cancelled /\ (Fixed \/ rerunning)
    /\ phase' = "failed"
    /\ rerunning' = FALSE
    /\ UNCHANGED <<next, wst, wpos, stop, results, stopAt, timeUp, cancelled, rerunList, rerunI, started, treeWork, report>>

\* The report: the reported prefix's outcomes, in the order tried. A cancel from here on doesn't stop it.
Report ==
    /\ phase = "report"
    /\ report' = [i \in 1..ReportedLength(results) |-> results[i - 1]]
    /\ phase' = "done"
    /\ UNCHANGED <<next, wst, wpos, stop, results, stopAt, timeUp, cancelled, rerunList, rerunI, started, treeWork, rerunning>>

WorkerStep(w) == Take(w) \/ Spawn(w) \/ Killed(w) \/ Publish(w) \/ \E o \in Outcomes : End(w, o)

Next ==
    \/ \E w \in Workers : WorkerStep(w)
    \/ Budget \/ Cancel \/ AllDone \/ RerunStep \/ RerunBegin \/ (\E o \in Outcomes : RerunRun(o)) \/ RerunCut \/ RerunCancelled \/ Report

Fairness ==
    /\ \A w \in Workers : WF_vars(Take(w)) /\ WF_vars(Spawn(w)) /\ WF_vars(Killed(w)) /\ WF_vars(Publish(w))
                          /\ WF_vars(\E o \in Outcomes : End(w, o))
    /\ WF_vars(AllDone) /\ WF_vars(RerunStep) /\ WF_vars(RerunBegin) /\ WF_vars(\E o \in Outcomes : RerunRun(o))
    /\ WF_vars(RerunCut) /\ WF_vars(RerunCancelled) /\ WF_vars(Report)

Spec == Init /\ [][Next]_vars /\ Fairness
=============================================================================
