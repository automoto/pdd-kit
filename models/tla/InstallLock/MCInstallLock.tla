---------------------------- MODULE MCInstallLock ----------------------------
EXTENDS InstallLock

TypeOK ==
  /\ pc \in [Procs -> {"open", "try", "end", "acquired", "run", "child", "drain", "publish", "release", "grace", "abandon", "abandonquiet", "stopped", "done"}]
  /\ alive \in [Procs -> BOOLEAN] /\ holdsM \in [Procs -> BOOLEAN] /\ ownW \in [Procs -> BOOLEAN]
  /\ cmd \in [Procs -> BOOLEAN] /\ ran \in [Procs -> BOOLEAN]
  /\ handle \in [Procs -> Procs \cup {NoJob}] /\ recorded \in Procs \cup {NoJob}
  /\ folder \in {"none", "written", "finished"}
  /\ \A p \in Procs : holdsM[p] => alive[p]

Intended == INSTANCE InstallLockSpec

OneInstallWrites == Intended!OneInstallWrites
StartsOnlyWhenQuiet == Intended!StartsOnlyWhenQuiet
OneHolder == Intended!OneHolder
FinishedIsQuiet == Intended!FinishedIsQuiet
=============================================================================
