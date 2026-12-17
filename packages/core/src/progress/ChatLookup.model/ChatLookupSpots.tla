------------------------- MODULE ChatLookupSpots -------------------------
EXTENDS MCChatLookup, ChatLookupClients

Priority == Request(TRUE, <<One("user"), Direct("online")>>, 1, 1)
Short == Request(TRUE, <<Search(<<File(1, "user"), File(2, "mark")>>)>>, 1, 3)
Full == Request(TRUE, <<Search(<<File(1, "user"), File(2, "mark")>>)>>, 2, 3)
Fallback == Request(TRUE, <<One("other-call"), One("link")>>, 2, 2)
Rejected == Request(TRUE, <<Direct("reject"), Direct("online")>>, 0, 0)
Success == Request(TRUE, <<Direct("excerpt"), Direct("online")>>, 0, 0)
Unidentified == Request(TRUE, <<One("no-id"), One("mark")>>, 2, 2)
Command == Request(TRUE, <<ReadFiles(<<File(1, "command")>>, FALSE), One("mark")>>, 2, 2)
Prefix == Request(TRUE, <<One("prefix"), One("mark")>>, 2, 2)
NoClaimID == Request(TRUE, <<ReadFiles(<<File(1, "no-id")>>, FALSE)>>, 1, 1)
Examples == {Priority, Short, Full, Fallback, Rejected, Success, Unidentified, Command, Prefix, NoClaimID}
Returned(s) == job = s /\ pc = "done" /\ stop = 0

spot_lookup_first == Returned(Success) => calls = <<1>> /\ answer = Reply(1, "excerpt")
spot_lookup_priority == Returned(Priority) => calls = <<1,2>> /\ answer = Reply(1, "marker-not-found")
spot_lookup_rejected == Returned(Rejected) => answer = Reply(1, "read-refused")
spot_lookup_abort == job = Success /\ pc = "done" /\ stop = 1 => calls = <<>> /\ answer.kind = "abort"
spot_lookup_short == Returned(Short) => answer = Reply(1, "read-refused") /\ files = 0 /\ bytes = 2
spot_lookup_full == Returned(Full) => answer = Reply(1, "excerpt") /\ files = 0 /\ bytes = 0
spot_lookup_fallback == Returned(Fallback) => answer = Reply(2, "excerpt") /\ charges = << <<1,1>>, <<2,1>> >>

spot_lookup_call == Returned(Unidentified) => answer = Reply(2, "excerpt")
spot_lookup_command == Returned(Command) => answer = Reply(2, "excerpt")
spot_lookup_prefix == Returned(Prefix) => answer = Reply(2, "excerpt")
spot_lookup_unnamed == Returned(NoClaimID) => answer = Reply(1, "excerpt")

\* Run each separately. The priority and cancellation examples document unresolved readings.
refuted_lookup_rank == Returned(Priority) => answer = Reply(2, "online")
refuted_lookup_call == Returned(Unidentified) => answer = Reply(1, "excerpt")
refuted_lookup_output == Returned(Command) => answer = Reply(1, "excerpt")
refuted_lookup_prefix == Returned(Prefix) => answer = Reply(1, "excerpt")
refuted_lookup_late == job = Success /\ pc = "done" /\ stop = 2 => answer.kind # "excerpt"
=============================================================================
