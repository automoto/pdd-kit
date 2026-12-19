--------------------- MODULE SharedLscProgramsSpots ---------------------
EXTENDS SharedLscPrograms

Plain == [scope |-> 1, project |-> 1, strict |-> "inherit", nulls |-> "inherit", outside |-> FALSE]
Loose == [Plain EXCEPT !.strict = "off"]
Calls == <<Plain, [Plain EXCEPT !.nulls = "on"], Loose, [Loose EXCEPT !.nulls = "on"],
           [Plain EXCEPT !.outside = TRUE], [Plain EXCEPT !.scope = 2], Loose, Plain>>
Advance == IF Len(reads) = Len(Calls) THEN UNCHANGED vars ELSE Read(Calls[Len(reads) + 1])

SpotOverride == Len(reads) = 4 =>
    /\ ~reads[3].result.nullRejected /\ reads[4].result.nullRejected
    /\ ~reads[3].result.implicitAny /\ ~reads[4].result.implicitAny
SpotReuse == Len(reads) = Len(Calls) =>
    /\ [i \in DOMAIN reads |-> reads[i].first] = <<1, 1, 3, 4, 5, 6, 3, 1>>
    /\ reads[5].result.outside /\ ~reads[8].result.outside
=============================================================================
