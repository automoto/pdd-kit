--------------------- MODULE StatusLineEligibilitySpec ---------------------
EXTENDS Naturals, Sequences
VARIABLES req, entry, disk, phase, fault, asked, rec, result

Blocked == req.route = "winCopilot" /\ req.percent
Broken(f) == f.link /\ f.body = "gone"
Bad(f) == Broken(f) \/ f.body \in {"unreadable", "invalid"}

\* Only a real yes with a usable command and readable or absent settings adds a line, after recording whether setup creates the file.
OfferWrites ==
    Len(entry) = 1 =>
    LET file == entry[1]
        eligible == ~Blocked /\ ~Bad(file) /\ ~req.dry /\ req.mode \in {"ask", "yes"}
        before == IF req.mode = "prior" THEN "declined" ELSE "none"
        saved == IF file.body = "gone" THEN "created" ELSE "edited"
    IN /\ asked => eligible /\ req.mode = "ask"
       /\ rec = IF eligible /\ phase \in {"write", "done"} THEN saved ELSE before
       /\ disk = IF eligible /\ phase = "done" THEN <<[file EXCEPT !.body = "kit"]>> ELSE entry
       /\ phase = "done" => (asked <=> eligible /\ req.mode = "ask")

\* Windows Copilot reports a percent path before a decline, a skipped prompt or a settings failure.
OfferReply ==
    Len(entry) = 1 /\ phase = "done" =>
    LET file == entry[1]
    IN result = IF Blocked THEN "percent"
                ELSE CASE req.mode \in {"no", "prior"} -> "declined"
                       [] req.mode = "skip" -> "skip"
                       [] OTHER -> IF Broken(file) THEN "dangling"
                                   ELSE IF Bad(file) THEN file.body
                                   ELSE IF ~req.dry THEN "added"
                                   ELSE IF req.mode = "yes" THEN "wouldAdd" ELSE "wouldAsk"

\* OpenCode reports the first bad file without changing any list, including cli.json in the checks only for removal.
Preflight ==
    Len(entry) = 3 =>
    LET errors == {j \in DOMAIN entry : (j # 3 \/ req.route = "uninstall") /\ Bad(entry[j])}
    IN /\ errors # {} =>
           /\ disk = entry
           /\ phase = "done" =>
                /\ fault \in errors /\ (\A j \in errors : fault <= j)
                /\ result = IF Broken(entry[fault]) THEN "dangling" ELSE entry[fault].body
       /\ req.route = "install" => disk[3] = entry[3]

\* For usable lists, OpenCode previews or applies the plugin change at each resolved path without replacing links.
Lists ==
    Len(entry) = 3 =>
    LET add == req.route = "install"
        files == IF add THEN {1, 2} ELSE {1, 2, 3}
        edits == {j \in files : (entry[j].body = "kit") # add}
        edited == [j \in DOMAIN entry |-> IF j \in edits THEN [entry[j] EXCEPT !.body = IF add THEN "kit" ELSE "empty"] ELSE entry[j]]
    IN /\ req.dry => disk = entry
       /\ (\A j \in files : ~Bad(entry[j])) /\ phase = "done" =>
           /\ disk = IF req.dry THEN entry ELSE edited
           /\ result = IF add THEN IF edits = {} THEN "already" ELSE "installed"
                       ELSE IF edits = {} THEN "nothing" ELSE "removed"
============================================================================
