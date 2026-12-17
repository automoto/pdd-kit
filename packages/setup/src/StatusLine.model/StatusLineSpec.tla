------------------------- MODULE StatusLineSpec -------------------------
VARIABLES disk, initial, entry, req, phase, asked, result

\* An offer for another pdd-kit command finds the line setup itself wrote, in the file its live record names.
OwnedChange ==
    /\ req.mode # "restore" /\ initial.rec.kind = "live" /\ initial.rec.file = req.file
    /\ initial[req.file].line = initial.rec.wrote /\ initial.rec.wrote # req.cmd

SavedIntact == initial.saved = (IF initial.rec.original THEN "mine" ELSE "missing")
Renewing == OwnedChange /\ req.mode # "no" /\ SavedIntact /\ ~req.dry

\* Setup skips the prompt for a saved command or another profile's record and keeps any command that appears during the prompt.
KeepsOwner ==
    req.mode # "restore" =>
    /\ (initial.saved # "missing" \/ (initial.rec.kind = "live" /\ initial.rec.file # req.file))
       => ~asked /\ IF Renewing THEN disk.saved = initial.saved ELSE disk = initial
    /\ entry.saved # "missing" => IF Renewing THEN disk.saved = entry.saved ELSE disk = entry

\* Setup needs a real yes to install. It records the previous setting before writing and keeps a live record on refusal.
Consent ==
    req.mode # "restore" /\ ~Renewing =>
    LET line == entry[req.file].line
        yes == ~req.dry /\ (req.mode = "yes" \/ (asked /\ req.mode = "askYes"))
        prior == IF line = "missing" THEN "empty" ELSE line
        offered == initial[req.file].line
        already == line = req.cmd \/ (line = "padded1" /\ req.cmd = "kit1")
        eligible == ~OwnedChange /\ ~already /\ line # "bad" /\ entry.saved = "missing" /\
                    (entry.rec.kind # "live" \/ entry.rec.file = req.file) /\
                    prior = (IF offered = "missing" THEN "empty" ELSE offered)
        personal == line = "mine"
    IN /\ req.dry \/ req.mode = "no" => ~asked /\ disk = initial
       /\ phase = "offered" /\ already /\ offered = line => ~asked /\ result = "set" /\ disk = initial
       /\ ~yes => /\ disk.A = entry.A /\ disk.B = entry.B /\ disk.saved = entry.saved
                   /\ (disk.rec # entry.rec => asked /\ req.mode = "askNo" /\ entry.rec.kind = "none" /\ disk.rec.kind = "declined")
       /\ phase = "write" => disk.A = entry.A /\ disk.B = entry.B
       /\ phase = "write" \/ (phase = "offered" /\ result = "added") =>
            /\ yes /\ eligible /\ disk.rec.kind = "live" /\ disk.rec.file = req.file
            /\ disk.rec.created = (line = "missing") /\ disk.rec.before = prior
            /\ disk.rec.wrote = req.cmd /\ disk.rec.written = [line |-> req.cmd, extra |-> FALSE]
            /\ disk.rec.original = personal
            /\ disk.saved = IF personal THEN "mine" ELSE "missing"
       /\ phase = "offered" =>
            /\ (result = "added" <=> yes /\ eligible)
            /\ IF result = "added" THEN disk[req.file].line = req.cmd
               ELSE IF asked /\ req.mode = "askNo" /\ entry.rec.kind = "none" /\ entry.saved = "missing"
                    THEN disk.rec.kind = "declined" ELSE disk = entry

\* Setup renews its own line without asking and keeps the earlier setting. The saved command must match the record, including when setup saved none.
Renew ==
    LET target == [initial[req.file] EXCEPT !.line = req.cmd]
        updated == [initial EXCEPT !.rec.wrote = req.cmd, !.rec.written = target]
    IN /\ phase = "offered" => (result = "renewed" <=> Renewing)
       /\ phase = "renew" => OwnedChange /\ req.mode # "no"
       /\ phase \in {"renewRecord", "renewWrite"} => Renewing
       /\ OwnedChange =>
           /\ ~asked
           /\ IF Renewing
              THEN disk = CASE phase = "renewWrite" -> updated
                            [] phase = "offered" -> [updated EXCEPT ![req.file] = target]
                            [] OTHER -> initial
              ELSE /\ disk = initial
                   /\ phase = "offered" => result = IF req.mode = "no" THEN "declined" ELSE IF ~SavedIntact THEN "saved" ELSE "dry"

\* Uninstall changes nothing on a dry run, without a matching live record and path, or when it cannot read the settings.
Bound ==
    LET refusal == IF entry.rec.kind # "live" THEN "none" ELSE IF ~req.bound THEN "unbound"
                   ELSE IF entry[req.file].line = "bad" THEN "problem" ELSE ""
    IN req.mode = "restore" =>
       /\ req.dry \/ refusal # "" => disk = entry
       /\ phase = "restored" /\ refusal # "" => result = refusal

\* With permission, uninstall restores only matching settings and drops the record. It deletes a file it created only if the bytes match and no other settings remain.
Undo ==
    LET old == entry[req.file]
        r == entry.rec
        remove == r.created /\ ~old.extra /\ old = r.written
        nextLine == IF remove THEN "missing" ELSE r.before
        current == IF old.line = "missing" THEN "empty" ELSE old.line
    IN phase = "restored" /\ req.bound /\ r.kind = "live" /\ old.line # "bad" =>
       /\ result = IF current = r.wrote THEN (IF remove THEN "removed" ELSE "put")
                   ELSE IF current = r.before THEN "same" ELSE "changed"
       /\ ~req.dry =>
           /\ disk[req.file] = IF current = r.wrote THEN [old EXCEPT !.line = nextLine] ELSE old
           /\ disk.saved = IF r.original /\ entry.saved = "mine" THEN "missing" ELSE entry.saved
           /\ disk.rec.kind = "none" /\ disk.B = entry.B
=============================================================================
