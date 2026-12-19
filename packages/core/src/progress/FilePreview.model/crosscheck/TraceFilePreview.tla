--------------------------- MODULE TraceFilePreview --------------------------
EXTENDS FilePreview, Recorded
VARIABLES run, pos

Observation(p) ==
  LET mode == IF p.reading # 0 THEN "file" ELSE IF p.open # 0 THEN "preview" ELSE "list"
      shown == IF mode = "preview" THEN p.files ELSE <<>>
      pointer == IF shown = <<>> THEN "" ELSE shown[p.file + 1]
      path == IF p.reading = 0 THEN "" ELSE p.reads[p.reading].path
  IN <<mode, path, shown, pointer, IF p.dispatched THEN <<p.sent>> ELSE <<>>>>

Event(e) ==
  CASE e[1] = "open" -> IF s.open = 0 THEN Show ELSE Read(0)
    [] e[1] = "esc" -> Back
    [] e[1] = "o" -> PressEditor
    [] e[1] = "dispatch" -> Dispatch
    [] e[1] = "refresh" -> Refresh
    [] e[1] = "down" -> Move(1)
    [] e[1] = "up" -> Move(-1)
    [] e[1] = "1" -> Read(1)
    [] e[1] = "2" -> Read(2)
    [] e[1] = "list" -> e[3] \in Results(s.lists[e[2]].target) /\ ListReply(e[2], TRUE, e[3])
    [] e[1] = "unavailable" -> ListReply(e[2], FALSE, <<>>)
    [] e[1] = "read" -> (e[3] = "" \/ e[3] = s.reads[e[2]].path) /\ ReadReply(e[2], e[3] # "")

Start == Init /\ run \in DOMAIN Traces /\ pos = 1
Tick ==
  /\ UNCHANGED run
  /\ IF pos = Len(Traces[run]) THEN UNCHANGED <<pos, s>>
     ELSE /\ Event(Traces[run][pos + 1][1])
          /\ Next
          /\ pos' = pos + 1
Agrees == ~s.closed /\ Observation(s) = Traces[run][pos][2]
=============================================================================
