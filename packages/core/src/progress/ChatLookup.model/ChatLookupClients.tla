------------------------ MODULE ChatLookupClients ------------------------
EXTENDS ChatLookup

\* Deliberately wrong observations, supplied to the spec independently of Next.
Two == Request(TRUE, <<Search(<<File(1, "mark")>>), Direct("online")>>, 1, 1)
Observed(s, result, report, left) == INSTANCE ChatLookupSpec WITH
    job <- Two, pc <- "done", answer <- result, calls <- <<1>>, reports <- <<report>>,
    stop <- s, charges <- << <<1, 1>> >>, files <- left, bytes <- left

NoDispatchAfterStop == ~Observed(1, Reply(1, "excerpt"), Reply(1, "excerpt"), 0)!Ordered
NoInventedAbort == ~Observed(0, Reply(0, "abort"), Reply(1, "marker-not-found"), 0)!Exceptions
NoFreeRead == ~Observed(0, Reply(1, "excerpt"), Reply(1, "excerpt"), 1)!Accounting
NoMissOnMark == ~Observed(0, Reply(1, "marker-not-found"), Reply(1, "marker-not-found"), 0)!FileSearch
=============================================================================
