------------------------ MODULE TraceChatLookup ------------------------
EXTENDS Recorded, TLC
VARIABLE trace
sample == Traces[trace]
Requests == {Traces[t].request : t \in DOMAIN Traces}
TraceInit ==
    /\ trace \in DOMAIN Traces
    /\ Init /\ job = sample.request
    /\ stop = IF sample.cancel = 1 THEN 1 ELSE 0
TraceNext ==
    /\ UNCHANGED trace
    /\ IF sample.cancel = 2 /\ pc = "load" /\ stop = 0
       THEN Abort ELSE Next /\ UNCHANGED stop
Matches ==
    /\ calls = SubSeq(sample.calls, 1, Len(calls))
    /\ reports = SubSeq(sample.reports, 1, Len(reports))
    /\ pc = "done" =>
         /\ calls = sample.calls /\ reports = sample.reports
         /\ answer = sample.answer /\ files = sample.files /\ bytes = sample.bytes
         /\ PrintT(<<"replayed", trace>>)
=========================================================================
