------------------------- MODULE StatusLineSpec -------------------------
VARIABLES disk, initial, entry, req, phase, asked, result

\* Setup skips the prompt for a saved command or another profile's record and keeps any command that appears during the prompt.
KeepsOwner ==
    req.mode # "restore" =>
    /\ (initial.saved # "missing" \/ (initial.rec.kind = "live" /\ initial.rec.file # req.file))
       => ~asked /\ disk = initial
    /\ entry.saved # "missing" => disk = entry

\* Setup needs a real yes to install. It records the previous setting before writing and keeps a live record on refusal.
Consent ==
    req.mode # "restore" =>
    LET line == entry[req.file].line
        yes == ~req.dry /\ (req.mode = "yes" \/ (asked /\ req.mode = "askYes"))
        prior == IF line = "missing" THEN "empty" ELSE line
        offered == initial[req.file].line
        eligible == line \notin {"bad", req.cmd} /\ entry.saved = "missing" /\
                    (entry.rec.kind # "live" \/ entry.rec.file = req.file) /\
                    prior = (IF offered = "missing" THEN "empty" ELSE offered)
        personal == line = "mine"
    IN /\ req.dry => ~asked /\ disk = entry
       /\ ~yes => /\ disk.A = entry.A /\ disk.B = entry.B /\ disk.saved = entry.saved
                   /\ (disk.rec # entry.rec => asked /\ req.mode = "askNo" /\ entry.rec.kind = "none" /\ disk.rec.kind = "declined")
       /\ phase = "write" => disk.A = entry.A /\ disk.B = entry.B
       /\ phase = "write" \/ (phase = "offered" /\ result = "added") =>
            /\ yes /\ eligible /\ disk.rec.kind = "live" /\ disk.rec.file = req.file
            /\ disk.rec.created = (line = "missing") /\ disk.rec.before = prior
            /\ disk.rec.wrote = req.cmd /\ disk.rec.original = personal
            /\ disk.saved = IF personal THEN "mine" ELSE "missing"
       /\ phase = "offered" =>
            /\ (result = "added" <=> yes /\ eligible)
            /\ IF result = "added" THEN disk[req.file].line = req.cmd
               ELSE IF asked /\ req.mode = "askNo" /\ entry.rec.kind = "none" /\ entry.saved = "missing"
                    THEN disk.rec.kind = "declined" ELSE disk = entry

\* Uninstall changes nothing on a dry run, without a matching live record and path, or when it cannot read the settings.
Bound ==
    req.mode = "restore" /\ (req.dry \/ entry.rec.kind # "live" \/ ~req.bound \/ entry[req.file].line = "bad")
    => disk = entry

\* With permission, uninstall reverses only matching settings, deletes only unchanged files it created and drops the record even after edits.
Undo ==
    LET old == entry[req.file]
        r == entry.rec
        remove == r.created /\ ~old.extra
        nextLine == IF remove THEN "missing" ELSE r.before
    IN phase = "restored" /\ ~req.dry /\ req.bound /\ r.kind = "live" /\ old.line # "bad" =>
       /\ disk[req.file] = IF old.line = r.wrote THEN [old EXCEPT !.line = nextLine] ELSE old
       /\ disk.saved = IF r.original /\ entry.saved = "mine" THEN "missing" ELSE entry.saved
       /\ disk.rec.kind = "none" /\ disk.B = entry.B
=============================================================================
