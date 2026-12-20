------------------------- MODULE VerifierInstallSpots -------------------------
EXTENDS MCVerifierInstall

Two(f, i) == Scenario("native", 2, "empty", "online", f, i)
Fresh == Two("ok", 0)
WithTokens == Scenario("native", 2, "empty", "tokens", "ok", 0)
Denied == Two("denied", 2)
Corrupt == Two("digest", 2)
Offline == Scenario("native", 1, "cached", "offline", "ok", 0)
Absent == Scenario("native", 1, "empty", "offline", "ok", 0)
Missing == Scenario("short", 2, "empty", "online", "ok", 0)
BadSources == {Scenario(row, 2, "empty", "online", "ok", 0) : row \in {"noSelector", "wrongRelease", "badFile"}}
NoCurl == Two("noCurl", 2)
TransportErrors == {Two("noFile", 2), Two("failed", 2)}
BadBuild == Two("metadata", 0)
Unready == Two("readiness", 0)
Stories == {Fresh, WithTokens, Denied, Corrupt, Offline, Absent, Missing, NoCurl, BadBuild, Unready} \cup BadSources \cup TransportErrors
StoryInit == \E w \in Stories : Start(w)
SpotsSpec == StoryInit /\ [][Next]_vars /\ WF_vars(Next)

First == <<"github.com/githubnext/pdd-kit", "release", "verifier", "pin", "native", 1>>
Second == <<"github.com/githubnext/pdd-kit", "release", "verifier", "pin", "native", 2>>
Stops == pc = "stopped" /\ dir.kind = "empty"

SpotBothParts ==
    input \in {Fresh, WithTokens} /\ Done =>
        /\ pc = "returned" /\ dir.files = <<First, Second>>
        /\ history.sent = <<First, Second>> /\ history.replies = <<"downloaded", "downloaded">>
SpotDeniedSecond == input = Denied /\ Done => Stops /\ history.replies = <<"downloaded", "denied">> /\ history.digests = <<First>>
SpotCorruptSecond == input = Corrupt /\ Done => Stops /\ history.replies = <<"downloaded", "downloaded">> /\ history.staged = <<First>>
SpotReuse == input = Offline /\ Done => pc = "returned" /\ dir.kind = "cached" /\ history.sent = <<>>
SpotOfflineMiss == input = Absent /\ Done => Stops /\ history.attempts = <<>>
SpotShort == input = Missing /\ Done => Stops /\ history.sent = <<>>
SpotSource == input \in BadSources /\ Done => Stops /\ history.attempts = <<>>
SpotNoCurl == input = NoCurl /\ Done => Stops /\ history.sent = <<First>> /\ history.attempts = <<<<>>, <<First>>>>
SpotTransport == input \in TransportErrors /\ Done => Stops /\ history.replies = <<"downloaded", input.fault>> /\ history.digests = <<First>>
SpotBuild == input = BadBuild /\ Done => Stops /\ history.staged = <<First, Second>> /\ history.checks = {}
SpotReadiness == input = Unready /\ Done => Stops /\ history.staged = <<First, Second>> /\ history.checks = {"metadata"}

\* synth: Present incorrect requests, evidence and results directly to the spec, independent of the model's guards.
Bad(w, p, d, h) == INSTANCE VerifierInstallSpec WITH input <- w, pc <- p, dir <- d, history <- h
SpotRejectRequests ==
    input = Fresh /\ Done =>
        /\ ~Bad(input, pc, dir, [history EXCEPT !.staged = <<>>])!PinnedRequests
        /\ ~Bad(input, pc, dir, [history EXCEPT !.sent[1][2] = "other"])!PinnedRequests
        /\ ~Bad(input, pc, dir, [history EXCEPT !.attempts = Append(@, history.staged), !.sent = Append(@, First)])!PinnedRequests
        /\ ~Bad(Missing, pc, dir, history)!PinnedRequests
        /\ ~Bad(Absent, pc, dir, history)!PinnedRequests
        /\ ~Bad(NoCurl, pc, dir, history)!PinnedRequests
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
        /\ ~Bad(input, pc, dir, [history EXCEPT !.preflight = FALSE])!CheckedPublication
        /\ ~Bad(input, pc, dir, [history EXCEPT !.staged = <<First>>])!CheckedPublication
        /\ ~Bad(input, pc, dir, [history EXCEPT !.checks = {"metadata"}])!CheckedPublication
        /\ ~Bad(Denied, pc, dir, history)!CheckedPublication
        /\ ~Bad(input, pc, Folder("cached", <<>>), history)!CorrectResult
SpotRejectResult ==
    /\ input = Offline /\ Done => ~Bad(input, pc, Folder("local", <<>>), history)!CorrectResult
    /\ input = Denied /\ Done => ~Bad(input, "returned", Folder("cached", <<>>), history)!CorrectResult

RefutedFirstPartSuffices == input = Fresh /\ Done => dir.files = <<First>>
RefutedTokensBlock == input = WithTokens /\ Done => pc = "stopped"
RefutedRequestSuffices == input = Denied /\ Done => pc = "returned"
RefutedGrantSuffices == input = Corrupt /\ Done => pc = "returned"
RefutedOfflineStops == input = Offline /\ Done => pc = "stopped"
RefutedOfflineFetch == input = Absent /\ Done => history.attempts # <<>>
RefutedSourceFallback == input \in BadSources /\ Done => history.sent # <<>>
RefutedMissingCurlFetch == input = NoCurl /\ Done => history.sent = <<First, Second>>
RefutedFailedTransfer == input \in TransportErrors /\ Done => history.digests = <<First, Second>>
RefutedUncheckedBuild == input = BadBuild /\ Done => dir.kind = "fresh"
RefutedFetchPrefix == input = Missing /\ Done => history.sent # <<>>
RefutedBuildSuffices == input = Unready /\ Done => dir.kind = "fresh"
=============================================================================
