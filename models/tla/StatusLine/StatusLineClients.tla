----------------------- MODULE StatusLineClients -----------------------
EXTENDS StatusLine

\* Counterfactual observations at the same input and step. Check that the
\* intended rules reject them, independently of what the model actually did.
Instead(d, reply) == INSTANCE StatusLineSpec WITH disk <- d, result <- reply

RejectsProfileWrite ==
    phase = "offered" /\ req.file = "B" /\ entry.saved = "missing" /\ req.mode = "yes" /\ ~req.dry
    => ~Instead([entry EXCEPT !.B = File("kit1")], "added")!KeepsOwner

RejectsEarlyInstall ==
    phase = "ask" /\ entry.A = File("missing") /\ req.mode = "askNo"
    => ~Instead([entry EXCEPT !.A = File("kit1")], "pending")!Consent

RejectsLostCommand ==
    phase = "write" /\ entry.A = File("mine")
    => ~Instead([disk EXCEPT !.saved = "missing"], "pending")!Consent

RejectsSkippedInstall ==
    phase = "offered" /\ result = "added"
    => ~Instead(entry, "declined")!Consent

RejectsUnlistedRemoval ==
    phase = "restored" /\ ~req.bound /\ entry.saved = "mine" /\ ~req.dry
    => ~Instead([entry EXCEPT !.saved = "missing"], "changed")!Bound

RejectsLostEdit ==
    phase = "restored" /\ req.bound /\ ~req.dry /\ entry.rec.created /\ entry.A.extra /\ entry.A.line = "kit1"
    => ~Instead([disk EXCEPT !.A = File("missing")], "removed")!Undo
=============================================================================
