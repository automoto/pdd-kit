------------------------ MODULE StatusLineSpots -------------------------
EXTENDS StatusLine

OtherProfile == phase = "offered" /\ req.file = "B" /\ req.mode = "askNo" /\ ~req.dry /\ entry.saved = "mine"
SpotOtherProfile == OtherProfile => result = "other" /\ ~asked /\ disk = entry /\ disk.B = File("missing")
RefutedOtherProfile == OtherProfile => asked \/ disk # entry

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

\* Issue #645: without a saved command, changing the command path can record kit1 as the previous setting.
Reinstalled == Restoring /\ req.bound /\ entry.A = File("kit2") /\ entry.rec.before = "kit1" /\ entry.saved = "missing"
SpotEarlierKit == Reinstalled => result = "put" /\ disk.A = File("kit1")
RefutedNoKitLeft == Reinstalled => disk.A.line # "kit1"
=============================================================================
