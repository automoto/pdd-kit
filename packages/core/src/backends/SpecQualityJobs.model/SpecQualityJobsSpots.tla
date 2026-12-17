--------------------------- MODULE SpecQualityJobsSpots ---------------------------
(***************************************************************************)
(* SPOTs: small stories of one mutate run, each fixing what every mutant's *)
(* check gives beside others (First) and alone (Alone), and when the       *)
(* budget runs out or the caller cancels, if ever. "hang" is a check that  *)
(* never ends on its own: only a signal ends it. The run's own steps are   *)
(* free and fair. Each Spot* property must hold; each Refuted* property is *)
(* a claim the intent rejects, and TLC must give a counterexample for it.  *)
(* A story's properties are checked under the constants its configuration  *)
(* names: SpecQualityJobsSpotsFull.cfg (a full run on two workers),        *)
(* SpecQualityJobsSpotsIterating.cfg (an iteration run with a budget) and  *)
(* SpecQualityJobsSpotsOne.cfg (one worker); a Refuted* property's second  *)
(* word names its configuration.                                           *)
(***************************************************************************)
EXTENDS SpecQualityJobs

VARIABLE story
storyVars == <<vars, story>>

NoCache == [p \in {} |-> "killed"]

Stories ==
    IF W = 1 THEN {"aloneTimeout"}
    ELSE IF Iterating THEN {"survivorStops", "budgetOut", "budgetDuringRerun"}
    ELSE {"allKilled", "survivorKept", "timeoutAlone", "errorStays", "cancelRunning", "cancelAfterChecks", "cancelBeforeRerun"}

First(s) ==
    CASE s = "allKilled" -> <<"killed", "killed", "killed">>
      [] s = "survivorKept" -> <<"killed", "survived", "killed">>
      [] s = "timeoutAlone" -> <<"timeout", "killed", "killed">>
      [] s = "errorStays" -> <<"error", "killed", "killed">>
      [] s = "cancelRunning" -> <<"hang", "killed", "killed">>
      [] s = "cancelAfterChecks" -> <<"killed", "killed", "killed">>
      [] s = "cancelBeforeRerun" -> <<"timeout", "killed", "killed">>
      [] s = "survivorStops" -> <<"killed", "survived", "hang">>
      [] s = "budgetOut" -> <<"hang", "killed", "killed">>
      [] s = "budgetDuringRerun" -> <<"timeout", "killed", "killed">>
      [] s = "aloneTimeout" -> <<"timeout", "killed", "killed">>

Alone(s) ==
    CASE s = "timeoutAlone" -> <<"killed", "killed", "killed">>
      [] s = "budgetDuringRerun" -> <<"hang", "killed", "killed">>
      [] OTHER -> <<"error", "killed", "killed">>

\* When the story's caller cancels: while the first mutant's check runs; once every check has ended and the last outcome
\* is being written to the cache, when no check runs to reject the cancel; or once every worker's loop has returned and
\* before the first rerun begins.
CancelWhen(s) ==
    CASE s = "cancelRunning" -> \E w \in Workers : wst[w] = "running" /\ wpos[w] = 0
      [] s = "cancelAfterChecks" -> (\A p \in Positions : results[p] # None) /\ \A w \in Workers : wst[w] \notin {"prep", "running"}
      [] s = "cancelBeforeRerun" -> phase \in {"parallel", "rerun"} /\ ~rerunning /\ \A w \in Workers : wst[w] = "done"
      [] OTHER -> FALSE

\* When the story's budget runs out: while the first mutant's check runs, or during the alone-reruns.
BudgetWhen(s) ==
    CASE s = "budgetOut" -> \E w \in Workers : wst[w] = "running" /\ wpos[w] = 0
      [] s = "budgetDuringRerun" -> phase = "rerun"
      [] OTHER -> FALSE

\* In "cancelAfterChecks" the last outcome's cache write lasts until the caller cancels.
StoryPublish(w) == Publish(w) /\ (story # "cancelAfterChecks" \/ cancelled \/ \E p \in Positions : results[p] = None)
\* In "cancelBeforeRerun" the first rerun waits for the caller's cancel.
StoryRerunBegin == RerunBegin /\ (story # "cancelBeforeRerun" \/ cancelled)
StoryEnd(w) == \E o \in Outcomes : End(w, o) /\ First(story)[wpos[w] + 1] = o
StoryRerun == \E o \in Outcomes : RerunRun(o) /\ Alone(story)[rerunList[rerunI] + 1] = o
StoryCancel == CancelWhen(story) /\ Cancel
StoryBudget == BudgetWhen(story) /\ Budget

SpotsInit == Init /\ story \in Stories

SpotsNext ==
    /\ \/ \E w \in Workers : Take(w) \/ Spawn(w) \/ Killed(w) \/ StoryPublish(w) \/ StoryEnd(w)
       \/ AllDone \/ RerunStep \/ StoryRerunBegin \/ StoryRerun \/ RerunCut \/ RerunCancelled \/ Report \/ StoryCancel \/ StoryBudget
    /\ UNCHANGED story

\* Each step leaves the story as it is.
Kept(A) == A /\ UNCHANGED story

SpotsSpec ==
    /\ SpotsInit /\ [][SpotsNext]_storyVars
    /\ \A w \in Workers : /\ WF_storyVars(Kept(Take(w))) /\ WF_storyVars(Kept(Spawn(w))) /\ WF_storyVars(Kept(Killed(w)))
                          /\ WF_storyVars(Kept(StoryPublish(w))) /\ WF_storyVars(Kept(StoryEnd(w)))
    /\ WF_storyVars(Kept(AllDone)) /\ WF_storyVars(Kept(RerunStep)) /\ WF_storyVars(Kept(StoryRerunBegin)) /\ WF_storyVars(Kept(StoryRerun))
    /\ WF_storyVars(Kept(RerunCut))
    /\ WF_storyVars(Kept(RerunCancelled)) /\ WF_storyVars(Kept(Report)) /\ WF_storyVars(Kept(StoryCancel))
    /\ WF_storyVars(Kept(StoryBudget))

Reports(r) == <>(phase = "done" /\ report = r)
FailsSilently == <>(phase = "failed") /\ [](report = <<>>)

\* A full run on two workers.
SpotAllKilledReported == story = "allKilled" => Reports(<<"killed", "killed", "killed">>)
SpotFullRunReportsPastSurvivor == story = "survivorKept" => Reports(<<"killed", "survived", "killed">>)
SpotTimeoutRunsAgainAlone == story = "timeoutAlone" => Reports(<<"killed", "killed", "killed">>)
SpotErrorAloneKept == story = "errorStays" => Reports(<<"error", "killed", "killed">>)
SpotCancelWhileCheckingFails == story = "cancelRunning" => FailsSilently
SpotCancelBetweenChecksFails == story = "cancelAfterChecks" => FailsSilently
SpotCancelBeforeRerunFails == story = "cancelBeforeRerun" => (FailsSilently /\ [](~rerunning))

\* An iteration run with a budget, on two workers.
SpotSurvivorStopsLaterCheck == story = "survivorStops" => Reports(<<"killed", "survived">>)
SpotBudgetLeavesNoOutcome == story = "budgetOut" => Reports(<<>>)
SpotBudgetCutsRerun == story = "budgetDuringRerun" => Reports(<<>>)

\* One worker.
SpotAloneTimeoutKept == story = "aloneTimeout" => Reports(<<"timeout", "killed", "killed">>)

RefutedFullStopsAtSurvivor == story = "survivorKept" => Reports(<<"killed", "survived">>)
RefutedFullKeepsTimeout == story = "timeoutAlone" => Reports(<<"timeout", "killed", "killed">>)
RefutedFullCancelledRunReports == story = "cancelAfterChecks" => <>(phase = "done")
RefutedFullCancelledCheckReported == story = "cancelRunning" => <>(Len(report) > 0)
RefutedFullRerunAfterCancel == story = "cancelBeforeRerun" => <>rerunning
RefutedIteratingReportsPastSurvivor == story = "survivorStops" => <>(phase = "done" /\ Len(report) = 3)
RefutedIteratingBudgetKeepsLater == story = "budgetOut" => <>(phase = "done" /\ Len(report) > 0)
RefutedIteratingBudgetKeepsTimeout == story = "budgetDuringRerun" => Reports(<<"timeout", "killed", "killed">>)
RefutedOneRerunsTimeout == story = "aloneTimeout" => Reports(<<"error", "killed", "killed">>)
=============================================================================
