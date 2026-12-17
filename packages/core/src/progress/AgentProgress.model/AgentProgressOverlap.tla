------------------------ MODULE AgentProgressOverlap -----------------------
EXTENDS MCAgentProgress

\* Each of the two callers invokes one hook. Either can finish before the
\* other starts. Once both finish, retain both replies for observation.
Complete == \A i \in Workers : jobs[i].pc = "done"
BurstNext == (\E i \in Workers : jobs[i].pc # "done" /\ Step(i)) \/ (Complete /\ UNCHANGED vars)
OneEach == Intended!OneEach

Same == Complete /\ \A i \in Workers : jobs[i].call.agent = "gemini" /\ jobs[i].call.session = "s"
SpotAgentOverlap == Same => {jobs[i].out : i \in Workers} = {<<"{}">>, <<"systemMessage", "green">>}
RefutedAgentBothAnnounce == Same => \A i \in Workers : jobs[i].out = <<"systemMessage", "green">>

Separate == Complete /\ (\A i \in Workers : jobs[i].call.agent = "copilot") /\ jobs[1].call.session # jobs[2].call.session
SpotAgentOtherSession == Separate => \A i \in Workers : jobs[i].out = <<"progress", "green">>
RefutedAgentLostSession == Separate => \E i \in Workers : jobs[i].out = <<>>
=============================================================================
