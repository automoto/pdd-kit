-------------------------- MODULE MCReceiptUpdates --------------------------
EXTENDS ReceiptUpdates
Intent == INSTANCE ReceiptUpdatesSpec

TypeOK ==
    /\ disk \in [1..3 -> [exitCode : 0..1, at : 0..2, proof : BOOLEAN]]
    /\ Len(published) <= 2
    /\ \A i \in Writers :
        /\ jobs[i].pc \in {"start", "prepare", "wait", "read", "write", "release", "done"}
        /\ jobs[i].result \in {"pending", "written", "skipped", "error"}
        /\ (jobs[i].pc \in {"release", "done"} <=> jobs[i].result # "pending")
        /\ (jobs[i].result = "written" <=> \E n \in DOMAIN published : published[n] = i)

PerTarget == Intent!PerTarget(disk, jobs, published)
NoStalePass == Intent!NoStalePass(disk, jobs)
SkipJustified == Intent!SkipJustified(jobs)
Replies == Intent!Replies(jobs)
=============================================================================
