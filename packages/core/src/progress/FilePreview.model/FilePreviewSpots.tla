------------------------ MODULE FilePreviewSpots ------------------------
EXTENDS FilePreview
VARIABLE n

Start == Init /\ n = 0
Story == CASE n = 0 -> Show
           [] n = 1 -> ListReply(1, TRUE, <<"d">>)
           [] n = 2 -> Refresh
           [] n = 3 -> ListReply(2, TRUE, <<"c", "d">>)
           [] n = 4 -> Read(0)
           [] n = 5 -> Read(1)
           [] n = 6 -> ReadReply(2, TRUE)
           [] n = 7 -> ReadReply(1, TRUE)
           [] n = 8 -> PressEditor
           [] n = 9 -> Back
           [] n = 10 -> Dispatch
Advance == IF n = 11 THEN UNCHANGED <<s, n>> ELSE Story /\ Next /\ n' = n + 1

SpotRefresh ==
    /\ (n = 3 => s.files = <<"d">> /\ s.file = 0)
    /\ (n = 4 => s.files = <<"c", "d">> /\ s.file = 1)
    /\ (n = 5 => s.reads[1].path = "d")
SpotLateRead == n \in 7..9 => s.reading = 2 /\ s.reads[2].path = "c"
SpotEditor == n = 11 => s.reading = 0 /\ s.dispatched /\ s.sent = "c"
=============================================================================
