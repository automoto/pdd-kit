--------------------------- MODULE SpecQualityJobsBad ---------------------------
(***************************************************************************)
(* BadSpec: fixed behaviors over SpecQualityJobs' variables, each a few    *)
(* states that then stay as they are. Each broken one (BadCases) breaks    *)
(* one property of SpecQualityJobsSpec, which must reject it: TLC gives a  *)
(* counterexample for each RefutedSpec* property. Every property accepts   *)
(* each good one (GoodCases): SpotSpecAcceptsGood holds. The cases depend  *)
(* on the constants: spec-check.sh checks a RefutedSpec* property under    *)
(* the Spots configuration its third word names (RefutedSpecFull* under   *)
(* SpecQualityJobsSpotsFull.cfg), and SpotSpecAcceptsGood under the Full   *)
(* and Iterating ones. The states are for N = 3.                           *)
(***************************************************************************)
EXTENDS Naturals, Sequences

CONSTANTS W, N, Cached, CachedOutcome, Iterating, Budgeted, Fixed

VARIABLES next, wst, wpos, stop, results, stopAt, timeUp, cancelled, phase, rerunList, rerunI, started, treeWork, report,
          rerunning, story, spc

vars == <<next, wst, wpos, stop, results, stopAt, timeUp, cancelled, phase, rerunList, rerunI, started, treeWork, report, rerunning>>
badVars == <<vars, story, spc>>

Intended == INSTANCE SpecQualityJobsSpec

NoCache == [p \in {} |-> "killed"]

R(a, b, c) == [p \in 0..(N - 1) |-> IF p = 0 THEN a ELSE IF p = 1 THEN b ELSE c]
K == "killed"
S == "survived"
T == "timeout"
X == "none"
Ended == [w \in 1..W |-> "done"]

Start == [next |-> 0, wst |-> [w \in 1..W |-> "idle"], wpos |-> [w \in 1..W |-> 0], stop |-> [w \in 1..W |-> FALSE],
          results |-> R(X, X, X), stopAt |-> N + W + 1, timeUp |-> FALSE, cancelled |-> FALSE, phase |-> "parallel",
          rerunList |-> <<>>, rerunI |-> 1, started |-> {}, treeWork |-> [w \in 1..W |-> FALSE], report |-> <<>>, rerunning |-> FALSE]
\* Every worker done, in the alone-rerun loop at its first position.
Rerun(r) == [Start EXCEPT !.next = N + W, !.wst = Ended, !.results = r, !.phase = "rerun", !.rerunList = <<0, 1, 2>>, !.started = 0..(N - 1)]
Done(r, rep) == [Rerun(r) EXCEPT !.phase = "done", !.report = rep]
\* Worker 1 prepares position 0.
Preparing(st) == [st EXCEPT !.next = 1, !.wst = [Start.wst EXCEPT ![1] = "prep"], !.started = {0}, !.treeWork = [Start.treeWork EXCEPT ![1] = TRUE]]

BadTrace(s) ==
    CASE s = "lastOutcomeChanged" -> <<[Start EXCEPT !.results = R(K, K, K)], [Start EXCEPT !.results = R(K, K, S)]>>
      [] s = "settledRerun" -> <<Rerun(R(K, K, K)), Rerun(R(S, K, K))>>
      [] s = "otherThanCurrent" -> <<Rerun(R(K, T, K)), Rerun(R(K, K, K))>>
      [] s = "droppedWithBudgetLeft" -> <<Rerun(R(T, K, K)), Rerun(R(X, K, K))>>
      [] s = "oneWorkerReruns" -> <<Rerun(R(T, K, K)), Rerun(R(K, K, K))>>
      [] s = "reportDiffers" -> <<Done(R(S, K, K), <<K, K, K>>)>>
      [] s = "reportListsNone" -> <<Done(R(X, X, X), <<X>>)>>
      [] s = "reportShort" -> <<Done(R(K, K, K), <<K, K>>)>>
      [] s = "reportPastSurvivor" -> <<Done(R(S, K, X), <<S, K>>)>>
      [] s = "failedWithReport" -> <<[Rerun(R(K, K, K)) EXCEPT !.phase = "failed", !.cancelled = TRUE, !.report = <<K>>]>>
      [] s = "failedUncancelled" -> <<[Rerun(R(K, K, K)) EXCEPT !.phase = "failed"]>>
      [] s = "cancelledReports" -> <<[Rerun(R(K, K, K)) EXCEPT !.cancelled = TRUE], [Rerun(R(K, K, K)) EXCEPT !.cancelled = TRUE, !.phase = "report"],
                                     [Done(R(K, K, K), <<K, K, K>>) EXCEPT !.cancelled = TRUE]>>
      [] s = "failedWorkerStays" -> <<[Rerun(R(K, K, K)) EXCEPT !.phase = "failed", !.cancelled = TRUE, !.wst = [Ended EXCEPT ![2] = "idle"]]>>
      [] s = "neverEnds" -> <<Start>>
      [] s = "startsTwice" -> <<[Start EXCEPT !.next = 1, !.started = {0}], [Preparing(Start) EXCEPT !.next = 2]>>
      [] s = "startAfterCancel" -> <<[Start EXCEPT !.cancelled = TRUE], [Preparing(Start) EXCEPT !.cancelled = TRUE]>>
      [] s = "checkAfterStop" -> <<[Preparing(Start) EXCEPT !.stop = [Start.stop EXCEPT ![1] = TRUE]],
                                   [Preparing(Start) EXCEPT !.stop = [Start.stop EXCEPT ![1] = TRUE], !.wst = [Start.wst EXCEPT ![1] = "running"]]>>
      [] s = "refreshWhileChecking" -> <<[Start EXCEPT !.treeWork = [Start.treeWork EXCEPT ![1] = TRUE]], Preparing(Start)>>
      [] s = "rerunBeforeWorkersEnd" -> <<[Rerun(R(K, K, K)) EXCEPT !.wst = [Ended EXCEPT ![1] = "running"], !.treeWork = [Start.treeWork EXCEPT ![1] = TRUE]]>>
      [] s = "survivorMissesLater" -> <<[Start EXCEPT !.next = 2, !.wst = <<"keeping", "running">>, !.wpos = <<0, 1>>, !.results = R(S, X, X),
                                         !.started = {0, 1}, !.treeWork = <<FALSE, TRUE>>],
                                        [Start EXCEPT !.next = 2, !.wst = <<"idle", "running">>, !.wpos = <<0, 1>>, !.results = R(S, X, X),
                                         !.started = {0, 1}, !.treeWork = <<FALSE, TRUE>>, !.stopAt = 0]>>
      [] s = "rerunAfterCancel" -> <<[Rerun(R(T, K, K)) EXCEPT !.cancelled = TRUE], [Rerun(R(T, K, K)) EXCEPT !.cancelled = TRUE, !.rerunning = TRUE]>>
      [] s = "rerunAfterBudget" -> <<[Rerun(R(T, K, K)) EXCEPT !.timeUp = TRUE], [Rerun(R(T, K, K)) EXCEPT !.timeUp = TRUE, !.rerunning = TRUE]>>
      [] s = "failedRerunStays" -> <<[Rerun(R(T, K, K)) EXCEPT !.phase = "failed", !.cancelled = TRUE, !.rerunning = TRUE]>>
      [] s = "startsAtSurvivor" -> <<[Start EXCEPT !.next = 1, !.started = {0}, !.results = R(K, S, X), !.stopAt = 1],
                                     [Start EXCEPT !.next = 2, !.started = {0}, !.results = R(K, S, X), !.stopAt = 1, !.wst = [Start.wst EXCEPT ![2] = "prep"],
                                      !.wpos = [Start.wpos EXCEPT ![2] = 1], !.treeWork = [Start.treeWork EXCEPT ![2] = TRUE]]>>
      [] s = "treeIdleWhilePreparing" -> <<[Preparing(Start) EXCEPT !.treeWork = Start.treeWork]>>
      [] s = "iterationReportEmpty" -> <<Done(R(K, S, X), <<>>)>>
      [] s = "fullRun" -> <<Start, Rerun(R(K, S, K)), [Rerun(R(K, S, K)) EXCEPT !.phase = "report"], Done(R(K, S, K), <<K, S, K>>)>>
      [] s = "rerunFixed" -> <<Rerun(R(T, K, K)), [Rerun(R(T, K, K)) EXCEPT !.rerunning = TRUE], [Rerun(R(K, K, K)) EXCEPT !.rerunI = 2], [Rerun(R(K, K, K)) EXCEPT !.rerunI = 4, !.phase = "report"],
                               [Done(R(K, K, K), <<K, K, K>>) EXCEPT !.rerunI = 4]>>
      [] s = "budgetDropped" -> <<[Rerun(R(T, K, K)) EXCEPT !.timeUp = TRUE], [Rerun(R(X, K, K)) EXCEPT !.timeUp = TRUE, !.phase = "report"],
                                  [Done(R(X, K, K), <<>>) EXCEPT !.timeUp = TRUE]>>
      [] s = "cancelledFailed" -> <<[Rerun(R(K, K, K)) EXCEPT !.cancelled = TRUE], [Rerun(R(K, K, K)) EXCEPT !.cancelled = TRUE, !.phase = "failed"]>>
      [] s = "iterationStopped" -> <<Rerun(R(K, S, K)), [Rerun(R(K, S, K)) EXCEPT !.phase = "report", !.stopAt = 1], [Done(R(K, S, K), <<K, S>>) EXCEPT !.stopAt = 1]>>

BadCases ==
    IF W = 1 THEN {"oneWorkerReruns"}
    ELSE IF Iterating THEN {"reportPastSurvivor", "survivorMissesLater", "iterationReportEmpty"}
    ELSE {"lastOutcomeChanged", "settledRerun", "otherThanCurrent", "droppedWithBudgetLeft", "reportDiffers", "reportListsNone",
          "reportShort", "failedWithReport", "failedUncancelled", "cancelledReports", "failedWorkerStays", "neverEnds", "startsTwice",
          "startAfterCancel", "checkAfterStop", "refreshWhileChecking", "rerunBeforeWorkersEnd", "rerunAfterCancel", "rerunAfterBudget",
          "failedRerunStays", "startsAtSurvivor", "treeIdleWhilePreparing"}
GoodCases ==
    IF W = 1 THEN {}
    ELSE IF Iterating THEN {"iterationStopped"}
    ELSE {"fullRun", "rerunFixed", "budgetDropped", "cancelledFailed"}

Is(st) ==
    /\ next = st.next /\ wst = st.wst /\ wpos = st.wpos /\ stop = st.stop /\ results = st.results /\ stopAt = st.stopAt
    /\ timeUp = st.timeUp /\ cancelled = st.cancelled /\ phase = st.phase /\ rerunList = st.rerunList /\ rerunI = st.rerunI
    /\ started = st.started /\ treeWork = st.treeWork /\ report = st.report /\ rerunning = st.rerunning
Becomes(st) ==
    /\ next' = st.next /\ wst' = st.wst /\ wpos' = st.wpos /\ stop' = st.stop /\ results' = st.results /\ stopAt' = st.stopAt
    /\ timeUp' = st.timeUp /\ cancelled' = st.cancelled /\ phase' = st.phase /\ rerunList' = st.rerunList /\ rerunI' = st.rerunI
    /\ started' = st.started /\ treeWork' = st.treeWork /\ report' = st.report /\ rerunning' = st.rerunning

BadStep == spc < Len(BadTrace(story)) /\ Becomes(BadTrace(story)[spc + 1]) /\ spc' = spc + 1 /\ UNCHANGED story
BadSpec == story \in BadCases \cup GoodCases /\ spc = 1 /\ Is(BadTrace(story)[1]) /\ [][BadStep]_badVars /\ WF_badVars(BadStep)

\* Each RefutedSpec* property is the property its case breaks, for that case only: an action property's step holds in
\* every step of that case, and an invariant in each of its states.

\* A full run on two workers.
RefutedSpecFullLastOutcomeChanged == [][story = "lastOutcomeChanged" => Intended!OnlyRerunChanges]_badVars
RefutedSpecFullSettledRerun == [][story = "settledRerun" => Intended!OnlyRerunChanges]_badVars
RefutedSpecFullOtherThanCurrent == [][story = "otherThanCurrent" => Intended!OnlyRerunChanges]_badVars
RefutedSpecFullDroppedWithBudgetLeft == [][story = "droppedWithBudgetLeft" => Intended!OnlyRerunChanges]_badVars
RefutedSpecFullReportDiffers == [](story = "reportDiffers" => Intended!ReportListsTheOrderedPrefix)
RefutedSpecFullReportListsNone == [](story = "reportListsNone" => Intended!ReportListsTheOrderedPrefix)
RefutedSpecFullReportShort == [](story = "reportShort" => Intended!ReportListsTheOrderedPrefix)
RefutedSpecFullFailedWithReport == [](story = "failedWithReport" => Intended!FailsOnlyWhenCancelled)
RefutedSpecFullFailedUncancelled == [](story = "failedUncancelled" => Intended!FailsOnlyWhenCancelled)
RefutedSpecFullCancelledReports == story = "cancelledReports" => Intended!CancelledRunWritesNoReport
RefutedSpecFullFailedWorkerStays == story = "failedWorkerStays" => Intended!RunEnds
RefutedSpecFullNeverEnds == story = "neverEnds" => Intended!RunEnds
RefutedSpecFullStartsTwice == [][story = "startsTwice" => Intended!StartsWithinLimits]_badVars
RefutedSpecFullStartAfterCancel == [][story = "startAfterCancel" => Intended!StartsWithinLimits]_badVars
RefutedSpecFullCheckAfterStop == [][story = "checkAfterStop" => Intended!StartsWithinLimits]_badVars
RefutedSpecFullRefreshWhileChecking == [][story = "refreshWhileChecking" => Intended!RefreshesOnlyFree]_badVars
RefutedSpecFullStartsAtSurvivor == [][story = "startsAtSurvivor" => Intended!StartsWithinLimits]_badVars
RefutedSpecFullRerunAfterCancel == [][story = "rerunAfterCancel" => Intended!StartsWithinLimits]_badVars
RefutedSpecFullRerunAfterBudget == [][story = "rerunAfterBudget" => Intended!StartsWithinLimits]_badVars
RefutedSpecFullFailedRerunStays == story = "failedRerunStays" => Intended!RunEnds
RefutedSpecFullTreeIdleWhilePreparing == [](story = "treeIdleWhilePreparing" => Intended!TreeWorksWhileUsed)
RefutedSpecFullRerunBeforeWorkersEnd == [](story = "rerunBeforeWorkersEnd" => Intended!RerunsAfterWorkers)

\* An iteration run on two workers.
RefutedSpecIteratingReportPastSurvivor == [](story = "reportPastSurvivor" => Intended!ReportListsTheOrderedPrefix)
RefutedSpecIteratingReportEmpty == [](story = "iterationReportEmpty" => Intended!ReportListsTheOrderedPrefix)
RefutedSpecIteratingSurvivorMissesLater == [][story = "survivorMissesLater" => Intended!StopReachesLater]_badVars

\* One worker.
RefutedSpecOneWorkerReruns == [][story = "oneWorkerReruns" => Intended!OnlyRerunChanges]_badVars

\* Every property accepts every good case.
Good == story \in GoodCases
SpotSpecAcceptsGood ==
    /\ [][Good => Intended!RefreshesOnlyFree /\ Intended!StartsWithinLimits /\ Intended!StopReachesLater /\ Intended!OnlyRerunChanges]_badVars
    /\ [](Good => Intended!RerunsAfterWorkers /\ Intended!TreeWorksWhileUsed /\ Intended!ReportListsTheOrderedPrefix /\ Intended!FailsOnlyWhenCancelled)
    /\ Good => Intended!CancelledRunWritesNoReport /\ Intended!RunEnds
=============================================================================
