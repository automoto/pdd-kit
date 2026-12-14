------------------------- MODULE VerifierInstallSpots -------------------------
EXTENDS MCVerifierInstall

Two(f, i) == Scenario("native", 2, "empty", "signed", f, i)
Fresh == Two("ok", 0)
Denied == Two("denied", 2)
Corrupt == Two("digest", 2)
Offline == Scenario("native", 1, "cached", "offline", "ok", 0)
Missing == Scenario("short", 2, "empty", "signed", "ok", 0)
Unready == Two("readiness", 0)
Stories == {Fresh, Denied, Corrupt, Offline, Missing, Unready}
StoryInit == \E w \in Stories : Start(w)
SpotsSpec == StoryInit /\ [][Next]_vars /\ WF_vars(Next)

First == <<"github.com/githubnext/pdd-kit", "release", "verifier", "pin", "native", 1>>
Second == <<"github.com/githubnext/pdd-kit", "release", "verifier", "pin", "native", 2>>
Stops == pc = "stopped" /\ dir.kind = "empty"

SpotBothParts == input = Fresh /\ Done => pc = "returned" /\ dir.files = <<First, Second>> /\ history.replies = <<"downloaded", "downloaded">>
SpotDeniedSecond == input = Denied /\ Done => Stops /\ history.replies = <<"downloaded", "denied">> /\ history.digests = <<First>>
SpotCorruptSecond == input = Corrupt /\ Done => Stops /\ history.replies = <<"downloaded", "downloaded">> /\ history.staged = <<First>>
SpotReuse == input = Offline /\ Done => pc = "returned" /\ dir.kind = "cached" /\ history.sent = <<>>
SpotShort == input = Missing /\ Done => Stops /\ history.sent = <<>>
SpotReadiness == input = Unready /\ Done => Stops /\ history.staged = <<First, Second>>

\* synth: Present incorrect requests, evidence and results directly to the spec, independent of the model's guards.
Bad(w, p, d, h) == INSTANCE VerifierInstallSpec WITH input <- w, pc <- p, dir <- d, history <- h
SpotRejectRequests ==
    input = Fresh /\ Done =>
        /\ ~Bad(input, pc, dir, [history EXCEPT !.staged = <<>>])!PinnedRequests
        /\ ~Bad(input, pc, dir, [history EXCEPT !.sent[1][2] = "other"])!PinnedRequests
        /\ ~Bad(Missing, pc, dir, history)!PinnedRequests
SpotRejectUnpack ==
    /\ input = Denied /\ Done => ~Bad(input, "hash", dir, history)!AuthorizedParts
    /\ input = Corrupt /\ Done => ~Bad(input, "unpack", dir, history)!AuthorizedParts
    /\ input = Fresh /\ Done =>
        /\ ~Bad(input, pc, dir, [history EXCEPT !.staged[2] = First])!AuthorizedParts
        /\ ~Bad(input, pc, dir, [history EXCEPT !.digests[1] = Second])!AuthorizedParts
        /\ ~Bad(input, pc, dir, [history EXCEPT !.replies[1] = "denied"])!AuthorizedParts
SpotRejectPublication ==
    input = Fresh /\ Done =>
        /\ ~Bad(input, pc, Folder("fresh", <<First>>), history)!CheckedPublication
        /\ ~Bad(input, pc, dir, [history EXCEPT !.checks = {"metadata"}])!CheckedPublication
        /\ ~Bad(Denied, pc, dir, history)!CheckedPublication
        /\ ~Bad(input, pc, Folder("cached", <<>>), history)!CorrectResult
SpotRejectResult ==
    /\ input = Offline /\ Done => ~Bad(input, pc, Folder("local", <<>>), history)!CorrectResult
    /\ input = Denied /\ Done => ~Bad(input, "returned", Folder("cached", <<>>), history)!CorrectResult

RefutedFirstPartSuffices == input = Fresh /\ Done => dir.files = <<First>>
RefutedSignInSuffices == input = Denied /\ Done => pc = "returned"
RefutedGrantSuffices == input = Corrupt /\ Done => pc = "returned"
RefutedOfflineStops == input = Offline /\ Done => pc = "stopped"
RefutedFetchPrefix == input = Missing /\ Done => history.sent # <<>>
RefutedBuildSuffices == input = Unready /\ Done => dir.kind = "fresh"
=============================================================================
