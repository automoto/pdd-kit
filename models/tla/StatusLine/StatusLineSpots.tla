------------------------ MODULE StatusLineSpots -------------------------
EXTENDS StatusLine

OtherProfile == phase = "offered" /\ req.file = "B" /\ req.mode = "askNo" /\ ~req.dry /\ entry.saved = "mine" /\ entry.B = File("missing")
SpotOtherProfile == OtherProfile => result = "other" /\ ~asked /\ disk = entry /\ disk.B = File("missing")
RefutedOtherProfile == OtherProfile => asked \/ disk # entry

Copied == phase = "offered" /\ req.file = "B" /\ req.mode = "yes" /\ ~req.dry /\ req.cmd = "kit2" /\ initial.B = File("kit1")
SpotCopiedProfile == Copied => result = "other" /\ ~asked /\ disk = initial
RefutedCopiedProfile == Copied => result = "renewed"

Cleared == phase = "offered" /\ req.again /\ req.file = "A" /\ ~req.dry /\ entry.A = File("empty")
Stale == Cleared /\ req.mode = "yes" /\ entry.saved = "mine"
SpotSavedCommand == Stale => result = "saved" /\ disk = entry
RefutedSavedCommand == Stale => result = "added"

NoAgain == Cleared /\ req.mode = "askNo" /\ entry.saved = "missing"
SpotLiveDecline == NoAgain => asked /\ result = "declined" /\ disk = entry /\ disk.rec.kind = "live"
RefutedLiveDecline == NoAgain => disk.rec.kind = "declined"

OptIn == phase = "offered" /\ ~req.again /\ ~req.dry /\ req.mode = "yes" /\ entry.rec.kind = "declined" /\
         entry.A = File("missing") /\ entry.saved = "missing"
SpotOverride == OptIn => result = "added" /\ disk.A = File("kit1") /\ disk.rec.created /\ ~asked
RefutedOverride == OptIn => disk.A = File("missing")

Restoring == phase = "restored" /\ ~req.dry /\ entry.rec.kind = "live"
ChangedBinding == Restoring /\ ~req.bound /\ entry.A = File("kit1") /\ entry.saved = "mine"
SpotListing == ChangedBinding => result = "unbound" /\ disk = entry
RefutedListing == ChangedBinding => disk.saved = "missing"

NewFile == Restoring /\ req.bound /\ entry.rec.created /\ entry.A.line = "kit1"
SpotCreated == NewFile => disk.A = IF entry.A.extra THEN [line |-> "empty", extra |-> TRUE] ELSE File("missing")
RefutedCreated == NewFile /\ entry.A.extra => disk.A = File("missing")

Edited == Restoring /\ req.bound /\ entry.A = File("theirs") /\ entry.saved = "mine"
SpotEdited == Edited => result = "changed" /\ disk.A = File("theirs") /\ disk.saved = "missing" /\ disk.rec.kind = "none"
RefutedEdited == Edited => disk.A = File("mine")

\* A later setup from another pdd-kit path renews setup's own line, asks nothing, and keeps what the person had.
SecondPath == phase = "offered" /\ req.again /\ req.file = "A" /\ req.cmd = "kit2" /\ initial.A = File("kit1")
Wrapped == SecondPath /\ initial.rec.before = "mine" /\ initial.saved = "mine"
Renewed == Wrapped /\ ~req.dry /\ req.mode \in {"skip", "askNo"}
SpotRenewed == Renewed => result = "renewed" /\ ~asked /\ disk.A = File("kit2") /\ disk.saved = "mine" /\
                          disk.rec = [entry.rec EXCEPT !.wrote = "kit2", !.written = File("kit2")]
RefutedRenewed == Renewed => disk.rec.before = "kit1"

Veto == Wrapped /\ ~req.dry /\ req.mode = "no"
SpotNoRenewal == Veto => result = "declined" /\ ~asked /\ disk = initial
RefutedNoRenewal == Veto => result = "renewed"

Preview == Wrapped /\ req.dry /\ req.mode = "skip"
SpotDryRenewal == Preview => result = "dry" /\ ~asked /\ disk = initial
RefutedDryRenewal == Preview => disk.rec.wrote = "kit2"

LostSaved == SecondPath /\ req.mode = "yes" /\ initial.rec.original /\ initial.saved \in {"changed", "missing", "link"}
SpotChangedSaved == LostSaved => result = "saved" /\ ~asked /\ disk = initial
RefutedChangedSaved == LostSaved /\ ~req.dry /\ initial.saved = "changed" => result = "renewed"

Unexpected == SecondPath /\ req.mode = "yes" /\ ~req.dry /\ ~initial.rec.original /\ initial.saved = "changed"
SpotUnexpectedSaved == Unexpected => result = "saved" /\ ~asked /\ disk = initial
RefutedUnexpectedSaved == Unexpected => disk.A = File("kit2")

EditedOptions == phase = "offered" /\ req.file = "A" /\ req.cmd = "kit2" /\ req.mode = "skip" /\ ~req.dry /\ initial.A = File("padded1")
SpotEditedOptions == EditedOptions => result = "skip" /\ ~asked /\ disk = initial
RefutedEditedOptions == EditedOptions => result = "renewed"

Reinstalled == Restoring /\ req.bound /\ entry.A = File("kit2") /\ entry.rec.wrote = "kit2" /\ entry.rec.before = "mine" /\ entry.saved = "mine"
SpotTheirsAfterRenewal == Reinstalled => result = "put" /\ disk.A = File("mine") /\ disk.saved = "missing"
RefutedKitAfterRenewal == Reinstalled => disk.A = File("kit1")

ThemeBeforeRenewal == Restoring /\ req.bound /\ entry.rec.created /\ entry.rec.written = [line |-> "kit2", extra |-> TRUE] /\ entry.A.line = "kit2"
SpotThemeAfterRenewal == ThemeBeforeRenewal => result = "put" /\ disk.A = [entry.A EXCEPT !.line = "empty"]
RefutedThemeAfterRenewal == ThemeBeforeRenewal /\ entry.A.extra => disk.A = File("missing")
=============================================================================
