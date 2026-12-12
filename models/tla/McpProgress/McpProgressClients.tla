---------------------- MODULE McpProgressClients ----------------------
EXTENDS McpProgressSpec

\* The tool returns workspace text, the footer prefers the absolute thread, and another URI returns no contents
CallerResult ==
    /\ Len(output) <= 1
    /\ (output # <<>> => pc = "sent" /\ output = CASE input = "other" -> <<<<"empty">>>>
                                                    [] input = "tool" -> <<<<"text", Expected>>>>
                                                    [] OTHER -> <<<<"tree", Expected>>>>)
    /\ (input = "other" => pc \in {"return", "sent"} /\ attempt.sample = "none")
    /\ (pc = "sent" /\ input # "other" => (attempt.sample # "none") = NeedsView)

\* With at most two roots requests and progress on timers, I/O and continuations, a read eventually gets one reply
Answered == (input # "none") ~> (Len(output) = 1)
=========================================================================
