--------------------------- MODULE InstallLockSpec ---------------------------
(***************************************************************************)
(* What the install lock must guarantee, stated over the variables of      *)
(* InstallLock. Its words:                                                 *)
(* - an install "writes its folder" while a process its command started    *)
(*   runs, since it may write until it has exited: cmd;                    *)
(* - "at a time" counts what a killed install, or one that gave up, left   *)
(*   running too;                                                          *)
(* - an install "starts its command" when lock.run starts it: ran turns    *)
(*   TRUE. Taking the lock is another event: a later install can hold the  *)
(*   lock while what an earlier one started still runs, and it starts its  *)
(*   command only once that has ended (InstallLockSpots'                   *)
(*   RefutedLockTakenOnlyWhenQuiet shows the lock taken first);            *)
(* - the tool is "finished" when its record says so or its folder is       *)
(*   moved into place.                                                     *)
(***************************************************************************)
EXTENDS Naturals, FiniteSets

CONSTANTS Procs

VARIABLES pc, holdsM, cmd, folder, ran

\* At most one install of a tool at one version writes its folder at a time: a later install starts its command only once nothing an earlier one started runs
OneInstallWrites == Cardinality({q \in Procs : cmd[q]}) <= 1

\* An install starts its command only while no other install's processes run.
StartsOnlyWhenQuiet == [][\A p \in Procs : ~ran[p] /\ ran'[p] => \A q \in Procs \ {p} : ~cmd[q]]_<<cmd, ran>>

\* At most one install holds the lock.
OneHolder == Cardinality({q \in Procs : holdsM[q]}) <= 1

\* Once the tool is finished, nothing an install started writes it.
FinishedIsQuiet == folder = "finished" => \A q \in Procs : ~cmd[q]
=============================================================================
