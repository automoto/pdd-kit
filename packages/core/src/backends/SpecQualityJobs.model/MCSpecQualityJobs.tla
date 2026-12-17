--------------------------- MODULE MCSpecQualityJobs ---------------------------
EXTENDS SpecQualityJobs

\* The outcomes an iteration run reuses: killed in one configuration, survived in another.
CachedKilled == [p \in Cached |-> "killed"]
CachedSurvived == [p \in Cached |-> "survived"]

TypeOK ==
    /\ next \in 0..(N + W + 1)
    /\ wst \in [Workers -> {"idle", "prep", "running", "keeping", "done"}]
    /\ wpos \in [Workers -> Positions \cup {0}]
    /\ stop \in [Workers -> BOOLEAN]
    /\ results \in [Positions -> Outcomes \cup {None}]
    /\ stopAt \in Positions \cup {Infinity}
    /\ timeUp \in BOOLEAN /\ cancelled \in BOOLEAN
    /\ phase \in {"parallel", "rerun", "report", "done", "failed"}
    /\ started \subseteq Positions
    /\ treeWork \in [Workers -> BOOLEAN]
    /\ rerunning \in BOOLEAN

Intended == INSTANCE SpecQualityJobsSpec

TreeFreeBeforeRefresh == Intended!TreeFreeBeforeRefresh
StartsOnceWithinLimits == Intended!StartsOnceWithinLimits
SurvivorStopsLaterMutants == Intended!SurvivorStopsLaterMutants
OutcomesKeptButUnsettled == Intended!OutcomesKeptButUnsettled
ReportListsTheOrderedPrefix == Intended!ReportListsTheOrderedPrefix
FailsOnlyWhenCancelled == Intended!FailsOnlyWhenCancelled
CancelledRunWritesNoReport == Intended!CancelledRunWritesNoReport
RunEnds == Intended!RunEnds
=============================================================================
