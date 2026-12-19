------------------------- MODULE FilePreviewSpec -------------------------
EXTENDS Integers, Sequences

\* The pointer selects an existing file, or rests at zero on an empty list.
Cursor(p) == IF p.files = <<>> THEN p.file = 0 ELSE p.file + 1 \in DOMAIN p.files

\* Only this opening's lists and its most recently requested file may supply the display.
Ownership(p) ==
  /\ \A t \in 1..2 :
       LET last == p.accepted[t] IN
       IF last.id = 0 THEN last.files = <<>>
       ELSE last.id \in DOMAIN p.lists /\ p.lists[last.id].target = t /\ ~p.lists[last.id].pending
  /\ IF p.open = 0 THEN p.files = <<>>
     ELSE LET last == p.accepted[p.lists[p.open].target]
          IN p.files = (IF last.id < p.open THEN <<>> ELSE last.files)
  /\ IF p.reading = 0 THEN TRUE
     ELSE /\ p.open # 0 /\ p.reading = Len(p.reads)
          /\ p.reads[p.reading].open = p.open /\ ~p.reads[p.reading].pending

\* Enter and digits read the file selected by that keypress.
OpensSelected(p, q) ==
  Len(q.reads) > Len(p.reads) =>
    /\ q.file + 1 \in DOMAIN p.files
    /\ q.reads[Len(q.reads)].path = p.files[q.file + 1]

\* Disposal leaves the display and accepted file lists unchanged, even on late replies.
NoResurrection(p, q) ==
  p.closed => q.closed /\ <<q.accepted, q.open, q.files, q.file, q.reading>> = <<p.accepted, p.open, p.files, p.file, p.reading>>

\* No older file list can replace a newer one, even for the same step.
NewestWins(p, q) == \A t \in 1..2 : q.accepted[t].id >= p.accepted[t].id

\* Only the latest request for a still-open preview may publish a file list.
Latest(p, q) ==
  \A t \in 1..2 : q.accepted[t] # p.accepted[t] =>
    /\ ~p.closed /\ p.open # 0 /\ p.lists[p.open].target = t
    /\ q.accepted[t].id = Len(p.lists)

\* A visible list change within an opening advances its request number.
Visible(p, q) ==
  p.open # 0 /\ q.open = p.open /\ ~p.closed /\ p.files # q.files =>
    LET t == p.lists[p.open].target IN q.accepted[t].id > p.accepted[t].id

\* A refresh keeps the selected file if it survives, even at a different position.
Preserved(p, q) ==
  p.accepted # q.accepted /\ p.file + 1 \in DOMAIN p.files
     /\ (\E j \in DOMAIN q.files : q.files[j] = p.files[p.file + 1]) =>
    q.file + 1 \in DOMAIN q.files /\ q.files[q.file + 1] = p.files[p.file + 1]

\* The editor receives the file visible at the keypress, even after Escape.
Captured(p, q) == q.editor # p.editor => p.editor = 0 /\ q.editor = p.reading /\ p.reading # 0
EditorTarget(p) == p.dispatched => p.editor # 0 /\ p.sent = p.reads[p.editor].path
=============================================================================
