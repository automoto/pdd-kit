--------------------------- MODULE McpRootsSpots ---------------------------
(***************************************************************************)
(* SPOTs: small stories a client can tell `pdd-kit mcp`, each a fixed      *)
(* script of client messages, with the server's own steps free and fair.   *)
(* Each Spot* property must hold; each Refuted* property is a claim the    *)
(* intent rejects, and TLC must give a counterexample for it.              *)
(***************************************************************************)
EXTENDS McpRoots

VARIABLES story, pc
trackedVars == <<vars, story, pc>>

Intended == INSTANCE McpRootsSpec

Init1 == [k |-> "init", roots |-> TRUE]
Notified == [k |-> "notify"]
Answer(r, folders) == [k |-> "answer", r |-> r, folders |-> folders]
Call(c, t) == [k |-> "call", c |-> c, valid |-> TRUE, t |-> t, pk |-> IF t = Outside THEN "outside" ELSE "inside"]
PathCall(c, t, pk) == [k |-> "call", c |-> c, valid |-> TRUE, t |-> t, pk |-> pk]

Script(s) ==
    CASE s = "listed" -> <<Init1, Notified, Answer(1, {"f1"}), Call("c1", "f1")>>
      [] s = "outside" -> <<Init1, Notified, Answer(1, {"f1"}), Call("c1", "f2")>>
      [] s = "noFolder" -> <<Init1, Notified, Answer(1, {}), Call("c1", "f1")>>
      [] s = "replaced" -> <<Init1, Notified, Call("c1", "f2"), Notified, Answer(1, {"f2"}), Answer(2, {"f1"})>>
      [] s = "stale" -> <<Init1, Notified, Notified, Answer(2, {"f1"}), Answer(1, {"f2"}), Call("c1", "f2")>>
      [] s = "late" -> <<Init1, Notified, [k |-> "expired", r |-> 1], Answer(1, {"f1"}), Call("c1", "f1")>>
      [] s = "errorAnswer" -> <<Init1, Notified, [k |-> "error", r |-> 1], Call("c1", "f1")>>
      [] s = "errorThenAnswer" -> <<Init1, Notified, [k |-> "error", r |-> 1], Answer(1, {"f1"}), Call("c1", "f1")>>
      [] s = "cancelWaiting" -> <<Init1, Notified, Call("c1", "f1"), [k |-> "cancel", c |-> "c1"], Answer(1, {})>>
      [] s = "cancelWaitingOutside" -> <<Init1, Notified, Call("c1", "f2"), [k |-> "cancel", c |-> "c1"], Answer(1, {"f1"})>>
      [] s = "cancelSearching" -> <<Init1, Notified, Answer(1, {"f1"}), Call("c1", "f1"), [k |-> "cancelWhileSearching", c |-> "c1"]>>
      [] s = "cancelAfter" -> <<Init1, Notified, Answer(1, {"f1"}), Call("c1", "f1"), [k |-> "answered", c |-> "c1"], [k |-> "cancel", c |-> "c1"]>>
      [] s = "cancelFinished" -> <<Init1, Notified, Answer(1, {"f1"}), Call("c1", "f1"), [k |-> "cancelWhileFinished", c |-> "c1"]>>
      [] s = "closePending" -> <<Init1, Notified, Call("c1", "f1"), [k |-> "close"]>>
      [] s = "plain" -> <<[k |-> "init", roots |-> FALSE], Call("c1", "out")>>
      [] s = "invalid" -> <<Init1, [k |-> "call", c |-> "c1", valid |-> FALSE, t |-> "f1", pk |-> "inside"]>>
      [] s = "twoCalls" -> <<Init1, Notified, Call("c1", "f1"), Call("c2", "f2"), Answer(1, {"f1"})>>
      [] s = "reinitialize" -> <<Init1, Notified, Answer(1, {"f1"}), Call("c1", "f1"), [k |-> "answered", c |-> "c1"], Init1, Call("c2", "f1")>>
      [] s = "reinitializeWithoutRoots" -> <<Init1, Notified, [k |-> "init", roots |-> FALSE], Answer(1, {}), Call("c1", "f1")>>
      [] s = "missingInside" -> <<Init1, Notified, Answer(1, {"f1"}), PathCall("c1", "f1", "missingInside")>>
      [] s = "dangling" -> <<Init1, Notified, Answer(1, {"f1", "f2"}), PathCall("c1", "f1", "danglingToOutside"), PathCall("c2", "f1", "danglingToInside")>>
      [] s = "linkOut" -> <<Init1, Notified, Answer(1, {"f1"}), PathCall("c1", "f1", "outside"), PathCall("c2", "f1", "missingUnderOutsideLink")>>
      [] s = "loop" -> <<Init1, Notified, Answer(1, {"f1"}), PathCall("c1", "f1", "loop")>>

Stories == {"listed", "outside", "noFolder", "replaced", "stale", "late", "errorAnswer", "errorThenAnswer", "cancelWaiting",
            "cancelWaitingOutside", "cancelSearching", "cancelAfter", "cancelFinished", "closePending", "plain", "invalid", "twoCalls",
            "reinitialize", "reinitializeWithoutRoots", "missingInside", "dangling", "linkOut", "loop"}

Do(s) ==
    CASE s.k = "init" -> Initialize(s.roots)
      [] s.k = "notify" -> Notify
      [] s.k = "call" -> CallArrives(s.c, s.valid, s.t)
      [] s.k = "cancel" -> Cancel(s.c)
      [] s.k = "answer" -> ClientAnswers(s.r, s.folders)
      [] s.k = "error" -> ClientAnswersError(s.r)
      [] s.k = "close" -> CloseStdin
      [] s.k = "expired" -> waitOver[s.r] /\ ~heardIn[s.r] /\ UNCHANGED vars
      [] s.k = "answered" -> nresp[s.c] = 1 /\ UNCHANGED vars
      [] s.k = "cancelWhileSearching" -> callSt[s.c] = "searching" /\ Cancel(s.c)
      [] s.k = "cancelWhileFinished" -> callSt[s.c] = "finished" /\ Cancel(s.c)

ScriptStep ==
    /\ pc <= Len(Script(story))
    /\ Do(Script(story)[pc])
    /\ pc' = pc + 1
    /\ UNCHANGED story

\* A story's client answers each request within its 5 seconds, unless the story waits those out first.
AnswersInTime(r) ==
    \E i \in pc..Len(Script(story)) :
        /\ Script(story)[i].k \in {"answer", "error"} /\ Script(story)[i].r = r
        /\ \A j \in pc..(i - 1) : ~(Script(story)[j].k = "expired" /\ Script(story)[j].r = r)

\* How the story's call c's path resolves, as the story names it.
StoryKinds == [c \in Calls |-> {Script(story)[j].pk : j \in {j \in 1..Len(Script(story)) : Script(story)[j].k = "call" /\ Script(story)[j].c = c}}]

ServerStep ==
    /\ ServerNextFor(StoryKinds)
    /\ UNCHANGED <<story, pc>>
    /\ \A r \in Requests : (req[r] = "out" /\ req'[r] = "settled") => ~AnswersInTime(r)

SpotsInit == Init /\ story \in Stories /\ pc = 1

SpotsNext == ScriptStep \/ ServerStep

SpotsSpec == SpotsInit /\ [][SpotsNext]_trackedVars /\ Fairness /\ WF_trackedVars(ScriptStep)

Done(c) == callSt[c] = "done"
Searched(c) == rkind[c] \in {"ok", "error"}   \* a search ran: its matches, or the tool's own error

SpotListedFolderSearched == story = "listed" => <>Searched("c1")
SpotOutsidePathRefused == story = "outside" => <>(rkind["c1"] = "outside")
SpotNoFolderRefused == story = "noFolder" => <>(rkind["c1"] = "noFolder")
SpotCallWaitsForReplacingRequest == story = "replaced" => <>(rkind["c1"] = "outside")
SpotStaleAnswerIgnored == story = "stale" => <>(rkind["c1"] = "outside")
SpotLateAnswerIgnored == story = "late" => <>(rkind["c1"] = "noFolder")
SpotErrorAnswerGrantsNothing == story = "errorAnswer" => <>(rkind["c1"] = "noFolder")
SpotResultAfterErrorIgnored == story = "errorThenAnswer" => ([](~Intended!HasLatestAnswer) /\ <>(rkind["c1"] = "noFolder"))
SpotCancelledWhileWaitingDropped == story = "cancelWaiting" => ([](nresp["c1"] = 0) /\ <>Done("c1"))
SpotCancelledOutsideDropped == story = "cancelWaitingOutside" => ([](nresp["c1"] = 0) /\ <>Done("c1"))
SpotCancelledWhileSearchingDropped == story = "cancelSearching" => [](pc = 6 => nresp["c1"] = 0)
SpotCancelAfterResponseIgnored == story = "cancelAfter" => (<>(pc = 7) /\ [](nresp["c1"] <= 1) /\ <>(nresp["c1"] = 1))
SpotCancelAfterFinishWritten == story = "cancelFinished" => ([](pc = 6 => <>(nresp["c1"] = 1)) /\ [](nresp["c1"] <= 1))
SpotCloseAnswersPendingCall == story = "closePending" => (<>ended /\ [](ended => rkind["c1"] = "noFolder"))
SpotPlainClientUnfenced == story = "plain" => (<>Searched("c1") /\ [](rkind["c1"] \notin {"outside", "noFolder"}))
SpotInvalidCallAnswered == story = "invalid" => <>(rkind["c1"] = "invalid")
SpotTwoCallsEachAnswered == story = "twoCalls" => <>(Searched("c1") /\ rkind["c2"] = "outside")
SpotReinitializeKeepsRoots == story = "reinitialize" => <>(Searched("c1") /\ Searched("c2"))
SpotReinitializeKeepsCapabilities == story = "reinitializeWithoutRoots" => ([](inited => rootsCap) /\ <>(rkind["c1"] = "noFolder"))
SpotMissingInsideSearched == story = "missingInside" => <>Searched("c1")
SpotDanglingLinkRefused == story = "dangling" => <>(rkind["c1"] = "outside" /\ rkind["c2"] = "outside")
SpotLinkOutRefused == story = "linkOut" => <>(rkind["c1"] = "outside" /\ rkind["c2"] = "outside")
SpotLoopRefused == story = "loop" => <>(rkind["c1"] = "outside")

RefutedStaleAnswerGrants == story = "stale" => <>Searched("c1")
RefutedLateAnswerGrants == story = "late" => <>Searched("c1")
RefutedNoFolderSearches == story = "noFolder" => <>Searched("c1")
RefutedCancelledWaitingRefused == story = "cancelWaiting" => <>(rkind["c1"] = "noFolder")
RefutedCancelledOutsideRefused == story = "cancelWaitingOutside" => <>(rkind["c1"] = "outside")
RefutedEndsBeforePendingCall == story = "closePending" => [](ended => nresp["c1"] = 0)
RefutedNoCancelDuringSearch == story = "cancelSearching" => [](pc < 6)
RefutedCancelAfterFinishDropped == story = "cancelFinished" => [](pc = 6 => nresp["c1"] = 0)
RefutedReinitializeWithdrawsRoots == story = "reinitialize" => <>(rkind["c2"] = "noFolder")
RefutedReinitializeDropsRoots == story = "reinitializeWithoutRoots" => <>(inited /\ ~rootsCap)
RefutedDanglingSearched == story = "dangling" => <>Searched("c1")
RefutedMissingInsideRefused == story = "missingInside" => <>(rkind["c1"] = "outside")

(***************************************************************************)
(* The spec's refuted SPOTs: short behaviors of a broken server, written   *)
(* out state by state, that each property of McpRootsSpec must reject.     *)
(* They pin the spec: a weakened property would accept its behavior.       *)
(***************************************************************************)

Quiet ==
    [inited |-> TRUE, rootsCap |-> TRUE, fence |-> {}, workspace |-> "started", asked |-> 1,
     req |-> [r \in Requests |-> IF r = 1 THEN "settled" ELSE "unsent"],
     ans |-> [r \in Requests |-> {}],
     callSt |-> [c \in Calls |-> "none"], waitFor |-> [c \in Calls |-> 0], snapAsked |-> [c \in Calls |-> 0],
     snapFence |-> [c \in Calls |-> {}], admFence |-> [c \in Calls |-> {}], target |-> [c \in Calls |-> Outside],
     admKind |-> [c \in Calls |-> "none"],
     aborted |-> [c \in Calls |-> FALSE], decided |-> [c \in Calls |-> "none"], nresp |-> [c \in Calls |-> 0],
     rkind |-> [c \in Calls |-> "none"], stdinOpen |-> TRUE, ended |-> FALSE,
     heard |-> [r \in Requests |-> IF r = 1 THEN {"f1"} ELSE {}],
     heardIn |-> [r \in Requests |-> r = 1], answered |-> [r \in Requests |-> r = 1], waitOver |-> [r \in Requests |-> r = 1],
     cancelRead |-> [c \in Calls |-> FALSE]]

Checking(t, snap) == [Quiet EXCEPT !.fence = snap, !.callSt["c1"] = "checking", !.target["c1"] = t,
                                   !.snapAsked["c1"] = 1, !.snapFence["c1"] = snap]
Admitted(st) == [st EXCEPT !.callSt["c1"] = "searching", !.admFence["c1"] = st.snapFence["c1"], !.admKind["c1"] = "inside"]
Finished(st, k) == [st EXCEPT !.callSt["c1"] = "finished", !.decided["c1"] = k]
Written(st) == [st EXCEPT !.callSt["c1"] = "done", !.nresp["c1"] = @ + 1, !.rkind["c1"] = st.decided["c1"]]
\* A call on f1 admitted with the fence {f1}, though its check read the path as k.
AdmitsKind(k) == <<Checking("f1", {"f1"}), [Admitted(Checking("f1", {"f1"})) EXCEPT !.admKind["c1"] = k]>>
Waiting == [Quiet EXCEPT !.asked = 2, !.req[2] = "out", !.fence = {}, !.callSt["c1"] = "waiting", !.waitFor["c1"] = 2, !.target["c1"] = "f1"]

BadTrace(b) ==
    CASE b = "admitsOutside" -> <<Checking("f2", {"f1"}), Admitted([Checking("f2", {"f1"}) EXCEPT !.snapFence["c1"] = {"f1", "f2"}])>>
      [] b = "admitsReplaced" -> <<[Checking("f1", {"f1"}) EXCEPT !.asked = 2, !.req[2] = "out"],
                                  Admitted([Checking("f1", {"f1"}) EXCEPT !.asked = 2, !.req[2] = "out"])>>
      [] b = "admitsLate" -> <<[Checking("f1", {"f1"}) EXCEPT !.heardIn[1] = FALSE],
                              Admitted([Checking("f1", {"f1"}) EXCEPT !.heardIn[1] = FALSE])>>
      [] b = "admitsOutsideFenced" -> <<Checking("f2", {"f1"}), Admitted(Checking("f2", {"f1"}))>>
      [] b = "initMovesWorkspace" -> <<[Quiet EXCEPT !.inited = FALSE, !.rootsCap = FALSE, !.asked = 0, !.req[1] = "unsent",
                                                     !.heard[1] = {}, !.heardIn[1] = FALSE, !.answered[1] = FALSE, !.waitOver[1] = FALSE],
                                      [Quiet EXCEPT !.asked = 0, !.req[1] = "unsent", !.workspace = "f1",
                                                     !.heard[1] = {}, !.heardIn[1] = FALSE, !.answered[1] = FALSE, !.waitOver[1] = FALSE]>>
      [] b = "lexicalFallback" -> AdmitsKind("danglingToOutside")
      [] b = "admitsDanglingInside" -> AdmitsKind("danglingToInside")
      [] b = "admitsLoop" -> AdmitsKind("loop")
      [] b = "admitsLinkOut" -> AdmitsKind("outside")
      [] b = "admitsMissingUnderLink" -> AdmitsKind("missingUnderOutsideLink")
      [] b = "admitsNarrower" -> <<[Checking("f1", {"f1"}) EXCEPT !.heard[1] = {"f1", "f2"}],
                                  Admitted([Checking("f1", {"f1"}) EXCEPT !.heard[1] = {"f1", "f2"}])>>
      [] b = "staleSetsFence" -> <<[Quiet EXCEPT !.asked = 2, !.req[2] = "out", !.ans[1] = {"f2"}, !.heard[1] = {"f2"}, !.req[1] = "received"],
                                  [Quiet EXCEPT !.asked = 2, !.req[2] = "out", !.ans[1] = {"f2"}, !.heard[1] = {"f2"}, !.fence = {"f2"}]>>
      [] b = "lateSetsFence" -> <<[Quiet EXCEPT !.heardIn[1] = FALSE, !.req[1] = "received", !.ans[1] = {"f1"}],
                                 [Quiet EXCEPT !.heardIn[1] = FALSE, !.ans[1] = {"f1"}, !.fence = {"f1"}]>>
      [] b = "appliesOtherWorkspace" -> <<[Quiet EXCEPT !.req[1] = "received", !.ans[1] = {"f1"}],
                                         [Quiet EXCEPT !.fence = {"f1"}, !.workspace = "f2", !.ans[1] = {"f1"}]>>
      [] b = "staleClearsFence" -> <<[Quiet EXCEPT !.fence = {"f1"}], Quiet>>
      [] b = "staleMovesSettledWorkspace" ->
             <<[Quiet EXCEPT !.asked = 2, !.req[2] = "settled", !.heard[2] = {"f1", "f2"}, !.heardIn[2] = TRUE, !.answered[2] = TRUE,
                             !.waitOver[2] = TRUE, !.ans[2] = {"f1", "f2"}, !.fence = {"f1", "f2"}, !.workspace = "f1",
                             !.req[1] = "received", !.ans[1] = {"f2"}, !.heard[1] = {"f2"}],
               [Quiet EXCEPT !.asked = 2, !.req[2] = "settled", !.heard[2] = {"f1", "f2"}, !.heardIn[2] = TRUE, !.answered[2] = TRUE,
                             !.waitOver[2] = TRUE, !.ans[2] = {"f1", "f2"}, !.fence = {"f1", "f2"}, !.workspace = "f2",
                             !.ans[1] = {"f2"}, !.heard[1] = {"f2"}]>>
      [] b = "staleMovesWorkspace" -> <<[Quiet EXCEPT !.asked = 2, !.req[2] = "out", !.workspace = "f1", !.ans[1] = {"f2"}, !.req[1] = "received"],
                                       [Quiet EXCEPT !.asked = 2, !.req[2] = "out", !.workspace = "f2", !.ans[1] = {"f2"}]>>
      [] b = "writesTwice" -> <<Finished(Checking("f1", {"f1"}), "ok"), Written(Finished(Checking("f1", {"f1"}), "ok")),
                               Written(Written(Finished(Checking("f1", {"f1"}), "ok")))>>
      [] b = "answersCancelled" -> <<[Waiting EXCEPT !.aborted["c1"] = TRUE, !.cancelRead["c1"] = TRUE],
                                    Finished([Waiting EXCEPT !.aborted["c1"] = TRUE, !.cancelRead["c1"] = TRUE], "noFolder"),
                                    Written(Finished([Waiting EXCEPT !.aborted["c1"] = TRUE, !.cancelRead["c1"] = TRUE], "noFolder"))>>
      [] b = "neverAnswers" -> <<Waiting>>
      [] b = "endsWhileWaiting" -> <<[Waiting EXCEPT !.stdinOpen = FALSE], [Waiting EXCEPT !.stdinOpen = FALSE, !.ended = TRUE]>>
      [] b = "endsBeforeWrite" -> <<[Finished(Checking("f1", {"f1"}), "ok") EXCEPT !.stdinOpen = FALSE],
                                   [Finished(Checking("f1", {"f1"}), "ok") EXCEPT !.stdinOpen = FALSE, !.ended = TRUE]>>
      [] b = "endsAfterDroppingResponse" -> <<[Finished(Checking("f1", {"f1"}), "ok") EXCEPT !.callSt["c1"] = "done", !.stdinOpen = FALSE],
                                             [Finished(Checking("f1", {"f1"}), "ok") EXCEPT !.callSt["c1"] = "done", !.stdinOpen = FALSE, !.ended = TRUE]>>
      [] b = "neverEnds" -> <<[Quiet EXCEPT !.stdinOpen = FALSE]>>

BadCases == {"admitsOutside", "admitsReplaced", "admitsNarrower", "admitsLate", "admitsOutsideFenced", "lexicalFallback",
             "admitsDanglingInside", "admitsLoop", "admitsLinkOut", "admitsMissingUnderLink", "initMovesWorkspace", "staleSetsFence", "lateSetsFence", "staleClearsFence", "appliesOtherWorkspace", "staleMovesWorkspace", "staleMovesSettledWorkspace",
             "writesTwice", "answersCancelled", "neverAnswers", "endsWhileWaiting", "endsBeforeWrite", "endsAfterDroppingResponse", "neverEnds"}

Is(st) ==
    /\ inited = st.inited /\ rootsCap = st.rootsCap /\ fence = st.fence /\ workspace = st.workspace
    /\ asked = st.asked /\ req = st.req
    /\ ans = st.ans /\ callSt = st.callSt /\ waitFor = st.waitFor /\ snapAsked = st.snapAsked
    /\ snapFence = st.snapFence /\ admFence = st.admFence /\ target = st.target /\ admKind = st.admKind /\ aborted = st.aborted
    /\ decided = st.decided /\ nresp = st.nresp /\ rkind = st.rkind /\ stdinOpen = st.stdinOpen /\ ended = st.ended
    /\ heard = st.heard /\ heardIn = st.heardIn /\ answered = st.answered /\ waitOver = st.waitOver /\ cancelRead = st.cancelRead

Becomes(st) ==
    /\ inited' = st.inited /\ rootsCap' = st.rootsCap /\ fence' = st.fence /\ workspace' = st.workspace
    /\ asked' = st.asked /\ req' = st.req
    /\ ans' = st.ans /\ callSt' = st.callSt /\ waitFor' = st.waitFor /\ snapAsked' = st.snapAsked
    /\ snapFence' = st.snapFence /\ admFence' = st.admFence /\ target' = st.target /\ admKind' = st.admKind /\ aborted' = st.aborted
    /\ decided' = st.decided /\ nresp' = st.nresp /\ rkind' = st.rkind /\ stdinOpen' = st.stdinOpen /\ ended' = st.ended
    /\ heard' = st.heard /\ heardIn' = st.heardIn /\ answered' = st.answered /\ waitOver' = st.waitOver /\ cancelRead' = st.cancelRead

BadStep == pc < Len(BadTrace(story)) /\ Becomes(BadTrace(story)[pc + 1]) /\ pc' = pc + 1 /\ UNCHANGED story

\* A broken server takes every step of its behavior, then stops: the weak fairness makes it reach the last state.
BadSpec == story \in BadCases /\ pc = 1 /\ Is(BadTrace(story)[1]) /\ [][BadStep]_trackedVars /\ WF_trackedVars(BadStep)

RefutedSpecAdmitsOutside == [][story = "admitsOutside" => Intended!StartsWithLatestAnswer]_trackedVars
RefutedSpecAdmitsReplaced == [][story = "admitsReplaced" => Intended!StartsWithLatestAnswer]_trackedVars
RefutedSpecAdmitsNarrower == [][story = "admitsNarrower" => Intended!StartsWithLatestAnswer]_trackedVars
RefutedSpecAdmitsLate == [][story = "admitsLate" => Intended!StartsWithLatestAnswer]_trackedVars
RefutedSpecAdmitsOutsideFenced == [][story = "admitsOutsideFenced" => Intended!StartsWithLatestAnswer]_trackedVars
RefutedSpecLexicalFallback == [][story = "lexicalFallback" => Intended!StartsWithLatestAnswer]_trackedVars
RefutedSpecAdmitsDanglingInside == [][story = "admitsDanglingInside" => Intended!StartsWithLatestAnswer]_trackedVars
RefutedSpecAdmitsLoop == [][story = "admitsLoop" => Intended!StartsWithLatestAnswer]_trackedVars
RefutedSpecAdmitsLinkOut == [][story = "admitsLinkOut" => Intended!StartsWithLatestAnswer]_trackedVars
RefutedSpecAdmitsMissingUnderLink == [][story = "admitsMissingUnderLink" => Intended!StartsWithLatestAnswer]_trackedVars
RefutedSpecInitMovesWorkspace == [][story = "initMovesWorkspace" => Intended!FenceFollowsLatestAnswer]_trackedVars
RefutedSpecStaleSetsFence == [][story = "staleSetsFence" => Intended!FenceFollowsLatestAnswer]_trackedVars
RefutedSpecLateSetsFence == [][story = "lateSetsFence" => Intended!FenceFollowsLatestAnswer]_trackedVars
RefutedSpecStaleClearsFence == [][story = "staleClearsFence" => Intended!FenceFollowsLatestAnswer]_trackedVars
RefutedSpecAppliesOtherWorkspace == [][story = "appliesOtherWorkspace" => Intended!FenceFollowsLatestAnswer]_trackedVars
RefutedSpecStaleMovesWorkspace == [][story = "staleMovesWorkspace" => Intended!FenceFollowsLatestAnswer]_trackedVars
RefutedSpecStaleMovesSettledWorkspace == [][story = "staleMovesSettledWorkspace" => Intended!FenceFollowsLatestAnswer]_trackedVars
RefutedSpecWritesTwice == story = "writesTwice" => Intended!OneResponsePerCall
RefutedSpecAnswersCancelled == story = "answersCancelled" => Intended!OneResponsePerCall
RefutedSpecNeverAnswers == story = "neverAnswers" => Intended!OneResponsePerCall
RefutedSpecEndsWhileWaiting == story = "endsWhileWaiting" => Intended!EndsOnlyWhenHandled
RefutedSpecEndsBeforeWrite == story = "endsBeforeWrite" => Intended!EndsOnlyWhenHandled
RefutedSpecEndsAfterDroppingResponse == story = "endsAfterDroppingResponse" => Intended!EndsOnlyWhenHandled
RefutedSpecNeverEnds == story = "neverEnds" => Intended!StdinCloseLeadsToEnd
=============================================================================
