------------------------- MODULE ChatLinksClients --------------------------
EXTENDS ChatLinks

\* Ask the spec about results other than those the model produced. A caller
\* must be able to rule these out from the spec, not just observe a good run.
Changed ==
    CASE job.kind = "round" -> [log EXCEPT ![1] = Append(@, <<"pi", "", "s">>)]
      [] job.kind = "parse" -> [log EXCEPT ![1].accepted = ~@]
      [] job.kind = "links" /\ Len(log) = 1 ->
           [log EXCEPT ![1] = Append(@, [start |-> 0, end |-> 1, reference |-> "X"])]
      [] job.kind = "links" -> [log EXCEPT ![2] = IF @ = "A" THEN "B" ELSE "A"]
      [] job.kind = "record" -> [log EXCEPT ![Len(log)].readable = ~@]

Other == INSTANCE ChatLinksSpec WITH log <- Changed
NoExtraClaim == job.kind = "round" /\ Len(log) = 2 => ~Other!OrderedClaims
NoOppositeVerdict == job.kind = "parse" /\ Len(log) = 1 => ~Other!QueryRules
NoExtraSpan == job.kind = "links" /\ Len(log) = 1 => ~Other!ClosedSpans
NoOtherPlace == job.kind = "links" /\ Len(log) = 2 => ~Other!LastPlace
NoOppositeRead == job.kind = "record" /\ Len(log) > 0 => ~Other!RecordChats
=============================================================================
