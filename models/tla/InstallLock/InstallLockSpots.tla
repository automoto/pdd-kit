--------------------------- MODULE InstallLockSpots ---------------------------
(***************************************************************************)
(* SPOTs: that the guarantees count one install, what an install that      *)
(* returns has, and stories the model must allow. Each Spot* invariant     *)
(* must hold. Each Refuted* invariant is a claim the intent rejects, and   *)
(* TLC must give a counterexample for it: Refuted* over Spec shows a story *)
(* can happen; RefutedNoDrain* over NoDrainSpec shows the drains are what  *)
(* keep the guarantees; and RefutedNoKillOnClose* (Windows, KillOnClose    *)
(* FALSE) shows the guarantee on Windows rests on a job's processes        *)
(* writing nothing once its last handle has closed.                        *)
(***************************************************************************)
EXTENDS InstallLock

Intended == INSTANCE InstallLockSpec

\* The guarantees count one: two installs whose processes both run, and which both hold the lock, break them, and one
\* install's alone doesn't.
TwoInstalls == CHOOSE two \in SUBSET Procs : Cardinality(two) = 2
OneInstall == {CHOOSE one \in Procs : TRUE}
Two == INSTANCE InstallLockSpec WITH cmd <- [q \in Procs |-> q \in TwoInstalls], holdsM <- [q \in Procs |-> q \in TwoInstalls]
One == INSTANCE InstallLockSpec WITH cmd <- [q \in Procs |-> q \in OneInstall], holdsM <- [q \in Procs |-> q \in OneInstall]
SpotGuaranteesCountOne == ~Two!OneInstallWrites /\ ~Two!OneHolder /\ One!OneInstallWrites /\ One!OneHolder

\* Every install that returns the tool, returns it finished.
SpotReturnedIsFinished == \A p \in Procs : pc[p] = "done" /\ alive[p] => folder = "finished"

\* An install that gave the lock back, or stopped, holds nothing: not the lock, a descriptor of W or a job.
SpotReleasedHoldsNothing == \A p \in Procs : pc[p] \in {"done", "stopped"} => ~holdsM[p] /\ ~ownW[p] /\ handle[p] = NoJob

\* Windows: the recorded job is the job of an install that holds the lock, or of one that was killed or gave up.
SpotRecordOnlyWhileHeldOrLeft == recorded # NoJob => holdsM[recorded] \/ pc[recorded] = "stopped" \/ ~alive[recorded]

\* Windows, with KillOnClose: what an install's command started runs only while that install's job is there, held open
\* by a live install, which can see it and end it.
SpotRunsOnlyInAJobThere == Windows /\ KillOnClose => \A q \in Procs : cmd[q] => JobThere(q)

\* POSIX: an install about to run its command holds W on its own descriptor, which the command inherits; on Windows it
\* holds none.
SpotRunHoldsW == \A p \in Procs : alive[p] /\ pc[p] = "run" => ownW[p] = ~Windows

\* Windows: a job, once gone, never comes back, since no install can find it again; a job comes to be only when the
\* install it is named for makes it, after its drain.
SpotGoneJobStaysGone == [][\A j \in Procs : ~JobThere(j) /\ pc[j] # "acquired" => ~JobThere(j)']_vars

\* An install gives up only while what its command started still runs: settle's wait found some of it at its deadline.
SpotGivesUpOnlyWhileRunning == [][\A p \in Procs : pc[p] = "drain" /\ pc'[p] = "grace" => cmd[p]]_vars

\* The release of an install whose wait answered "running" keeps the record as it is, even when the last of what its
\* command started has ended since: it follows settle's answer, not what runs at release.
SpotRunningAnswerKeepsRecord == [][\A p \in Procs : pc[p] = "abandon" /\ pc'[p] = "stopped" => recorded' = recorded]_vars

\* An install holds the lock from the drain until it gives the lock back.
SpotRunningHoldsLock == \A p \in Procs : alive[p] /\ pc[p] \in {"acquired", "run", "child", "drain", "grace", "publish", "release", "abandon", "abandonquiet"} => holdsM[p]

\* The tool never gets finished: refuted, since an install finishes it.
RefutedNeverFinished == folder # "finished"

\* A killed install keeps the tool from being finished: refuted, since a later install finishes it.
RefutedKilledBlocks == (\E p \in Procs : ~alive[p]) => folder # "finished"

\* Every install that returns ran its command: refuted, since one that waited returns the tool another finished.
RefutedEveryReturnRan == \A p \in Procs : pc[p] = "done" /\ alive[p] => ran[p]

\* A later install takes the lock only once nothing an earlier one started runs: refuted, since taking the lock comes
\* before the drain, while what a killed install, or one that gave up, started may still run.
RefutedLockTakenOnlyWhenQuiet == \A p \in Procs : holdsM[p] => \A q \in Procs \ {p} : ~cmd[q]

\* An install whose wait answered "running" has some of what its command started still running until its release:
\* refuted, since the last of it may end between that answer and the release.
RefutedRunningAnswerRunsUntilRelease == \A p \in Procs : pc[p] = "abandon" => cmd[p]

\* The lock without its drains: an install runs once it holds the lock, and publishes once its command's own process exits.
AcquiredNoDrain(p) ==
  /\ pc[p] = "acquired"
  /\ ownW' = [ownW EXCEPT ![p] = ~Windows]
  /\ handle' = [handle EXCEPT ![p] = IF Windows THEN p ELSE NoJob]
  /\ recorded' = IF Windows THEN p ELSE recorded
  /\ LetGo(p, handle[p])
  /\ pc' = [pc EXCEPT ![p] = IF folder = "finished" THEN "release" ELSE "run"]
  /\ UNCHANGED <<alive, holdsM, folder, ran>>
AfterCommandNoDrain(p) ==
  /\ pc[p] = "drain"
  /\ pc' = [pc EXCEPT ![p] = "publish"]
  /\ UNCHANGED <<alive, holdsM, ownW, cmd, handle, recorded, folder, ran>>
NoDrainStep(p) == alive[p] /\ (Open(p) \/ FindJob(p) \/ Try(p) \/ EndJob(p) \/ AcquiredNoDrain(p) \/ Run(p) \/ ChildExit(p) \/ AfterCommandNoDrain(p) \/ GiveUp(p) \/ EndGrace(p) \/ Publish(p) \/ Release(p) \/ Abandon(p))
NoDrainSpec == Init /\ [][\E p \in Procs : NoDrainStep(p) \/ Crash(p) \/ Write(p) \/ Die(p)]_vars

RefutedNoDrainOneInstallWrites == Intended!OneInstallWrites
RefutedNoDrainFinishedIsQuiet == Intended!FinishedIsQuiet

RefutedNoKillOnCloseOneInstallWrites == Intended!OneInstallWrites
=============================================================================
