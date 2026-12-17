---------------------- MODULE TraceMcpProgress -----------------------
EXTENDS McpProgress
CONSTANTS Log, Declared, Startup, Outcome
VARIABLE i
TraceInit == Init /\ i = 1 /\ cap = Declared /\ started = Startup

\* A call or notification can synchronously emit roots/list. Match both messages in that step.
Visible(e) ==
    /\ CASE e[1] = "call" -> Start(e[2])
         [] e[1] = "notify" -> Notify
         [] e[1] = "answer" -> Receive(e[2], e[3])
         [] e[1] = "error" -> Reject(e[2])
         [] e[1] = "out" -> Write /\ output' = <<e[2]>>
         [] OTHER -> FALSE
    /\ IF asked' = asked THEN i' = i + 1
       ELSE i < Len(Log) /\ Log[i + 1] = <<"ask", asked'>> /\ i' = i + 2

\* The projects exist. No timeout, failed discovery or arbitrary view may explain a mismatched response.
Hidden ==
    \/ \E n \in 1..asked : Apply(n)
    \/ Wake \/ FolderCheck \/ Lookup(FALSE) \/ FileCheck \/ ReadView(Outcome) \/ Validate
TraceNext == i <= Len(Log) /\ (Visible(Log[i]) \/ (Hidden /\ UNCHANGED i))
TraceUnfinished == i <= Len(Log) \/ pc # "sent"
=========================================================================
