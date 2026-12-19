------------------------- MODULE ReceiptUpdatesSpec -------------------------
EXTENDS Naturals, Sequences

\* Each target keeps its last successful replacement, or its original pass if none landed.
PerTarget(disk, jobs, published) ==
    \A k \in 1..3 :
        LET changes == SelectSeq(published, LAMBDA i : jobs[i].call.key = k)
        IN IF changes = <<>> THEN disk[k] = [exitCode |-> 0, at |-> 0, proof |-> TRUE]
           ELSE LET last == jobs[changes[Len(changes)]].call IN
                /\ disk[k].exitCode = last.exitCode
                /\ disk[k].at = last.at
                /\ disk[k].proof = (last.exitCode = 0 /\ last.now = "current" /\ last.before \in {"current", "omitted"})

\* Skips return false. With a starting fingerprint, only a written pass on matching readable files returns true.
Replies(jobs) ==
    \A i \in DOMAIN jobs :
        LET j == jobs[i]
            c == j.call
        IN j.pc = "done" =>
           CASE j.result = "error" -> j.reply = "threw"
             [] j.result = "skipped" -> j.reply = FALSE
             [] j.result = "written" /\ c.before = "omitted" -> j.reply = TRUE
             [] OTHER -> j.reply = (c.exitCode = 0 /\ c.before = "current" /\ c.now = "current")

\* A recorded failure rules out a strictly older pass for the same targets.
NoStalePass(disk, jobs) ==
    \A i \in DOMAIN jobs :
        LET f == jobs[i].call IN
        jobs[i].result = "written" /\ f.exitCode # 0 =>
            disk[f.key].exitCode # 0 \/ disk[f.key].at >= f.at

\* Only a pass superseded by an already recorded, strictly newer failure may be skipped.
SkipJustified(jobs) ==
    \A i \in DOMAIN jobs : jobs[i].result = "skipped" =>
        /\ jobs[i].call.exitCode = 0
        /\ \E j \in DOMAIN jobs :
            /\ jobs[j].result = "written" /\ jobs[j].call.exitCode # 0
            /\ jobs[j].call.key = jobs[i].call.key
            /\ jobs[j].call.at > jobs[i].call.at
=============================================================================
