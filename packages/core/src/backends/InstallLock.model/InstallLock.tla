----------------------------- MODULE InstallLock -----------------------------
(***************************************************************************)
(* Installs of one tool at one version, each in a process of its own,      *)
(* taking turns through the install lock of pinnedToolHome                 *)
(* (packages/core/src/backends/install.ts, takeInstallLock).               *)
(*                                                                         *)
(* An install opens the lock file `<version>.lock` and tries its lock, an  *)
(* exclusive lock the system holds for the install's process alone, every  *)
(* 250 ms; while another holds it, it uses the tool as soon as the holder  *)
(* has finished it. Once it holds the lock, it waits until nothing an      *)
(* earlier install started runs (the drain), runs its command, waits again *)
(* until nothing the command started runs, finishes the tool, and gives    *)
(* the lock back. A command's own process exits (ChildExit) while          *)
(* processes it started may run on and write the folder (Write) until      *)
(* they end (Die). An install's process can be killed at any step (Crash), *)
(* and an install whose command's processes outlive its wait gives up      *)
(* (GiveUp), waits a grace (EndGrace) and stops, giving the lock back with *)
(* any still running. Either way, what its command started runs on.        *)
(*                                                                         *)
(* POSIX: every process a command starts holds `<version>.running` (W)     *)
(* through the descriptor 3 it inherits, and the install holds W on its    *)
(* own descriptor between commands. A drain is taking W on a new           *)
(* descriptor, which succeeds only once no process holds W. This holds for *)
(* processes that keep descriptor 3, on a file system whose locks belong   *)
(* to the open file (not NFS, where Linux locks for the process alone).    *)
(*                                                                         *)
(* Windows: the install that takes the lock makes a job for its commands,  *)
(* named for it, records its name in `<version>.job`, and holds it open. A *)
(* waiting install reads the record every 250 ms and, while the job it     *)
(* names is there, holds that job, letting go of any other it held         *)
(* (FindJob). The system ends every process in a job once no live install  *)
(* holds it open, and the job's name is gone then. An install that takes   *)
(* the lock ends every process still in the recorded job (EndJob) and      *)
(* waits until none is (the drain); a job no one holds is gone, with what  *)
(* was in it. Its own command's drain waits for its own job.               *)
(*                                                                         *)
(* KillOnClose says what happens once a job's last handle closes. TRUE:    *)
(* its processes write nothing from then on. The code rests on this: an    *)
(* install makes each job with KILL_ON_JOB_CLOSE, so Windows ends the      *)
(* job's processes when its last handle closes; it ends them without       *)
(* waiting, though, so a write a process had already begun may still land, *)
(* which this model does not cover. FALSE: a process may write until it    *)
(* has exited (Die), and no install sees it, since the job's name is gone. *)
(* MCInstallLockWindows.cfg checks TRUE; crosscheck/spec-check.sh shows    *)
(* that FALSE breaks OneInstallWrites: an install is killed, or gives up,  *)
(* while no waiting install holds its job yet, as when one read            *)
(* `<version>.job` just before it was written.                             *)
(*                                                                         *)
(* Idealizations: one command per install (an install with more commands   *)
(* drains after each, which no configuration here checks); `folder` is the *)
(* tool's folder and, for a relocatable tool, its staging folder alike;    *)
(* one Windows session, since a job of another lock file, or of another    *)
(* live session, stops the install before it runs anything.                *)
(***************************************************************************)
EXTENDS Naturals, FiniteSets

CONSTANTS Procs, Windows, KillOnClose

VARIABLES pc, alive, holdsM, ownW, cmd, handle, recorded, folder, ran

vars == <<pc, alive, holdsM, ownW, cmd, handle, recorded, folder, ran>>

\* Windows: a job is named by the install that made it, for its own command; NoJob is none.
NoJob == "none"

Init ==
  /\ pc = [p \in Procs |-> "open"]
  /\ alive = [p \in Procs |-> TRUE]
  /\ holdsM = [p \in Procs |-> FALSE]     \* p's process holds the lock of `<version>.lock`
  /\ ownW = [p \in Procs |-> FALSE]       \* POSIX: p's own descriptor of W, locked
  /\ cmd = [p \in Procs |-> FALSE]        \* processes p's command started, in p's job on Windows, still run and may write
  /\ handle = [p \in Procs |-> NoJob]     \* Windows: the job p holds open
  /\ recorded = NoJob                      \* Windows: the job `<version>.job` names
  /\ folder = "none"                       \* the tool's folder: untouched, written, or finished
  /\ ran = [p \in Procs |-> FALSE]         \* p started its command

\* POSIX: W is held while an install's own descriptor, or a process a command started, holds it.
WHeld == \E q \in Procs : ownW[q] \/ cmd[q]

\* Windows: job j is there, with its name, while some live install holds it open. Once it isn't, no install can find it
\* again, or see what still runs in it.
JobThere(j) == \E q \in Procs : alive[q] /\ handle[q] = j

\* Windows: p lets go of job j. When no other live install holds it, the system ends every process in it, and its name
\* is gone: with KillOnClose they write nothing more; otherwise they may until they have exited.
LetGo(p, j) ==
  IF Windows /\ j # NoJob /\ KillOnClose /\ ~\E q \in Procs \ {p} : alive[q] /\ handle[q] = j
    THEN cmd' = [cmd EXCEPT ![j] = FALSE]
    ELSE UNCHANGED cmd

\* Windows: p closes its handle of the job it holds.
CloseHandle(p) ==
  /\ handle' = [handle EXCEPT ![p] = NoJob]
  /\ LetGo(p, handle[p])

\* takeInstallLock opens the lock file.
Open(p) ==
  /\ pc[p] = "open"
  /\ pc' = [pc EXCEPT ![p] = "try"]
  /\ UNCHANGED <<alive, holdsM, ownW, cmd, handle, recorded, folder, ran>>

\* Windows: a waiting install reads `<version>.job` and, while the job it names is there, holds that job, letting go of
\* any other it held.
FindJob(p) ==
  /\ Windows /\ pc[p] = "try"
  /\ recorded # NoJob /\ handle[p] # recorded /\ JobThere(recorded)
  /\ handle' = [handle EXCEPT ![p] = recorded]
  /\ LetGo(p, handle[p])
  /\ UNCHANGED <<pc, alive, holdsM, ownW, recorded, folder, ran>>

\* installLockTry takes the lock, or, while another holds it, `installed` finds the tool finished and it is used.
Try(p) ==
  /\ pc[p] = "try"
  /\ \/ /\ ~\E q \in Procs : holdsM[q]
        /\ holdsM' = [holdsM EXCEPT ![p] = TRUE]
        /\ pc' = [pc EXCEPT ![p] = "end"]
        /\ UNCHANGED <<handle, cmd>>
     \/ /\ folder = "finished"
        /\ pc' = [pc EXCEPT ![p] = "done"]
        /\ CloseHandle(p)
        /\ UNCHANGED holdsM
  /\ UNCHANGED <<alive, ownW, recorded, folder, ran>>

\* Windows: endHeld ends every process in the recorded job this install holds, what a killed holder left running. A
\* process ends (Die) at any step, whether asked to or not, so this step only moves the install on to the drain.
EndJob(p) ==
  /\ pc[p] = "end"
  /\ pc' = [pc EXCEPT ![p] = "acquired"]
  /\ UNCHANGED <<alive, holdsM, ownW, cmd, handle, recorded, folder, ran>>

\* The drain after taking the lock: POSIX, take W; Windows, wait until no process is in the recorded job, while it is
\* there, then make this install's own job, record it, and hold it, letting go of the one it held.
Acquired(p) ==
  /\ pc[p] = "acquired"
  /\ IF ~Windows THEN ~WHeld ELSE IF recorded = NoJob THEN TRUE ELSE ~(JobThere(recorded) /\ cmd[recorded])
  /\ ownW' = [ownW EXCEPT ![p] = ~Windows]
  /\ handle' = [handle EXCEPT ![p] = IF Windows THEN p ELSE NoJob]
  /\ recorded' = IF Windows THEN p ELSE recorded
  /\ LetGo(p, handle[p])
  /\ pc' = [pc EXCEPT ![p] = IF folder = "finished" THEN "release" ELSE "run"]
  /\ UNCHANGED <<alive, holdsM, folder, ran>>

\* lock.run starts the command.
Run(p) ==
  /\ pc[p] = "run"
  /\ cmd' = [cmd EXCEPT ![p] = TRUE]
  /\ ran' = [ran EXCEPT ![p] = TRUE]
  /\ pc' = [pc EXCEPT ![p] = "child"]
  /\ UNCHANGED <<alive, holdsM, ownW, handle, recorded, folder>>

\* runProcess returns: the command's own process exited; what it started may run on.
ChildExit(p) ==
  /\ pc[p] = "child"
  /\ pc' = [pc EXCEPT ![p] = "drain"]
  /\ UNCHANGED <<alive, holdsM, ownW, cmd, handle, recorded, folder, ran>>

\* settle after the command: POSIX, close the own descriptor of W and take W on a new one; Windows, no process in its job.
AfterCommand(p) ==
  /\ pc[p] = "drain"
  /\ IF Windows THEN ~cmd[p] ELSE ~(cmd[p] \/ \E q \in Procs \ {p} : ownW[q] \/ cmd[q])
  /\ pc' = [pc EXCEPT ![p] = "publish"]
  /\ UNCHANGED <<alive, holdsM, ownW, cmd, handle, recorded, folder, ran>>

\* settle's wait ran out, or the signal ended it, while the command's processes still ran: on Windows they are asked to
\* end (end), which Die covers, and settle waits its grace for them.
GiveUp(p) ==
  /\ pc[p] = "drain"
  /\ cmd[p]
  /\ pc' = [pc EXCEPT ![p] = "grace"]
  /\ UNCHANGED <<alive, holdsM, ownW, cmd, handle, recorded, folder, ran>>

\* settle's grace ends, and its answer holds from then on: "running" while some of what the command started still runs
\* (abandon), "stopped" once all of it ended (abandonquiet). Either way the install stops.
EndGrace(p) ==
  /\ pc[p] = "grace"
  /\ pc' = [pc EXCEPT ![p] = IF cmd[p] THEN "abandon" ELSE "abandonquiet"]
  /\ UNCHANGED <<alive, holdsM, ownW, cmd, handle, recorded, folder, ran>>

\* The install record says finished, or the staging folder is moved into place.
Publish(p) ==
  /\ pc[p] = "publish"
  /\ folder' = "finished"
  /\ pc' = [pc EXCEPT ![p] = "release"]
  /\ UNCHANGED <<alive, holdsM, ownW, cmd, handle, recorded, ran>>

\* release gives the lock back, closes its descriptor of W and, on Windows, its job, which it no longer records.
Release(p) ==
  /\ pc[p] = "release"
  /\ holdsM' = [holdsM EXCEPT ![p] = FALSE]
  /\ ownW' = [ownW EXCEPT ![p] = FALSE]
  /\ recorded' = NoJob
  /\ pc' = [pc EXCEPT ![p] = "done"]
  /\ CloseHandle(p)
  /\ UNCHANGED <<alive, folder, ran>>

\* The release of an install that gave up, by settle's answer, not by what runs now: after "running", the record of its
\* job stays, for the next install to find, even if the last of it has ended since; after "stopped", it is cleared.
Abandon(p) ==
  /\ pc[p] \in {"abandon", "abandonquiet"}
  /\ holdsM' = [holdsM EXCEPT ![p] = FALSE]
  /\ ownW' = [ownW EXCEPT ![p] = FALSE]
  /\ recorded' = IF pc[p] = "abandon" THEN recorded ELSE NoJob
  /\ pc' = [pc EXCEPT ![p] = "stopped"]
  /\ CloseHandle(p)
  /\ UNCHANGED <<alive, folder, ran>>

\* The install's process is killed at any step, also once it returned or stopped: the system gives its lock and its own
\* descriptor of W back, and on Windows closes its handle of the job.
Crash(p) ==
  /\ alive[p]
  /\ alive' = [alive EXCEPT ![p] = FALSE]
  /\ holdsM' = [holdsM EXCEPT ![p] = FALSE]
  /\ ownW' = [ownW EXCEPT ![p] = FALSE]
  /\ CloseHandle(p)
  /\ UNCHANGED <<pc, recorded, folder, ran>>

\* A process a command started writes the folder: the tool's, or the staging folder.
Write(q) ==
  /\ cmd[q]
  /\ folder' = "written"
  /\ UNCHANGED <<pc, alive, holdsM, ownW, cmd, handle, recorded, ran>>

\* What a command started ends: by itself, or once its end was asked for.
Die(q) ==
  /\ cmd[q]
  /\ cmd' = [cmd EXCEPT ![q] = FALSE]
  /\ UNCHANGED <<pc, alive, holdsM, ownW, handle, recorded, folder, ran>>

Step(p) == alive[p] /\ (Open(p) \/ FindJob(p) \/ Try(p) \/ EndJob(p) \/ Acquired(p) \/ Run(p) \/ ChildExit(p) \/ AfterCommand(p) \/ GiveUp(p) \/ EndGrace(p) \/ Publish(p) \/ Release(p) \/ Abandon(p))

Next == \E p \in Procs : Step(p) \/ Crash(p) \/ Write(p) \/ Die(p)

Spec == Init /\ [][Next]_vars
=============================================================================
