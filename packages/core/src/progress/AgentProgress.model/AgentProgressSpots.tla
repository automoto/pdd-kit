------------------------ MODULE AgentProgressSpots -------------------------
EXTENDS MCAgentProgress

Returned(j, kind, agent, r) ==
    j.pc = "done" /\ j.call.kind = kind /\ j.call.agent = agent /\ j.record = r

\* Test the concrete reply from the model and ask the specification about
\* that reply and the wrong one. Each wrong claim must also have a witness.
StatusAnswer(j, right, wrong) ==
    /\ j.out = right /\ Intended!StatusResult(j)
    /\ ~Intended!StatusResult([j EXCEPT !.out = wrong])
    /\ ~Intended!StatusResult([j EXCEPT !.before[<<"gemini", "s">>] = IF @ = "" THEN "writing" ELSE ""])
HookAnswer(j, right, wrong) ==
    /\ j.out = right /\ Intended!HookResult(j)
    /\ ~Intended!HookResult([j EXCEPT !.out = wrong])
Ordered(j) == Returned(j, "status-line", "claude", "link2") /\ j.call.own = "original"
SpotAgentOriginalFirst == Ordered(jobs[1]) => StatusAnswer(jobs[1], <<"original", "writingBar">>, <<"writingBar", "original">>)
RefutedAgentOriginalLast == Ordered(jobs[1]) => jobs[1].out = <<"writingBar", "original">>

Idle(j) == Returned(j, "status-line", "droid", "absent") /\ j.call.own = ""
SpotAgentIdle == Idle(jobs[1]) => StatusAnswer(jobs[1], <<"idle">>, <<>>)
RefutedAgentIdleSilent == Idle(jobs[1]) => jobs[1].out = <<>>

Gemini(j, r, old, io) ==
    /\ Returned(j, "hook", "gemini", r) /\ j.call.session = "s" /\ j.call.io = io
    /\ j.before[<<"gemini", "s">>] = old
RepeatBlue == Gemini(jobs[1], "quick2", "blue", "ok")
SpotAgentSameNote == RepeatBlue => HookAnswer(jobs[1], <<"{}">>, <<"systemMessage", "blue">>) /\ ~jobs[1].stored
RefutedAgentNewMarkerSends == RepeatBlue => jobs[1].out = <<"systemMessage", "blue">>

ChangedNote == Gemini(jobs[1], "green", "blue", "ok")
SpotAgentNewNote == ChangedNote => HookAnswer(jobs[1], <<"systemMessage", "green">>, <<"{}">>)
RefutedAgentSameStepSilent == ChangedNote => jobs[1].out = <<"{}">>

FreshCopilot(j) ==
    /\ Returned(j, "hook", "copilot", "link1") /\ j.call.session = "s" /\ j.call.io = "ok"
    /\ j.before[<<"copilot", "s">>] = "" /\ j.before[<<"gemini", "s">>] = "writing"
SpotAgentSeparateKeys == FreshCopilot(jobs[1]) => HookAnswer(jobs[1], <<"progress", "writing">>, <<>>)
RefutedAgentSharedKeys == FreshCopilot(jobs[1]) => jobs[1].out = <<>>

BadRecord == Gemini(jobs[1], "invalid", "writing", "ok")
SpotAgentBadRecord == BadRecord => HookAnswer(jobs[1], <<"systemMessage", "warning">>, <<"{}">>)
RefutedAgentBadRecordIgnored == BadRecord => jobs[1].out = <<"{}">>

FailedSave == Gemini(jobs[1], "check", "writing", "writeError")
SpotAgentNoSave == FailedSave => HookAnswer(jobs[1], <<"{}">>, <<"systemMessage", "checking">>) /\ shown = jobs[1].before
RefutedAgentSendBeforeSave == FailedSave => jobs[1].out = <<"systemMessage", "checking">>

ReadFailed == Gemini(jobs[1], "legacy", "writing", "readError")
SpotAgentReadError == ReadFailed => HookAnswer(jobs[1], <<"{}">>, <<"systemMessage", "writing">>) /\ shown = jobs[1].before
RefutedAgentReadErrorAnnounces == ReadFailed => jobs[1].out = <<"systemMessage", "writing">>
=============================================================================
