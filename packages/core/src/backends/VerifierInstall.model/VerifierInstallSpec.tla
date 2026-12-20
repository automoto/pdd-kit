-------------------------- MODULE VerifierInstallSpec --------------------------
EXTENDS Naturals, Sequences
VARIABLES input, pc, dir, history

Usable == input.cache \in {"local", "cached"}
Eligible == ~Usable /\ input.mode \in {"online", "tokens"} /\ input.row \in {"native", "portable", "alias"}
Expected == [i \in 1..input.count |-> <<"github.com/githubnext/pdd-kit", "release", "verifier", "pin", input.row, i>>]

\* The installer requests only the pinned files in order, from a complete, compatible selection, with or without tokens in the caller's environment.
PinnedRequests ==
    /\ history.attempts # <<>> => (history.preflight /\ Eligible)
    /\ Len(history.sent) <= Len(history.attempts)
    /\ input.fault = "noCurl" => Len(history.sent) < input.at
    /\ Len(history.sent) <= input.count
    /\ Len(history.sent) <= Len(history.staged) + 1
    /\ \A i \in DOMAIN Expected : i \in DOMAIN history.sent => history.sent[i] = Expected[i]

\* The installer requires a separate successful download and matching digest for each part before unpacking it.
AuthorizedParts ==
    /\ Len(history.replies) <= Len(history.sent)
    /\ Len(history.digests) <= Len(history.replies)
    /\ Len(history.staged) <= Len(history.digests)
    /\ \A i \in DOMAIN history.digests : history.replies[i] = "downloaded"
    /\ \A i \in DOMAIN history.staged : history.staged[i] = Expected[i] /\ history.digests[i] = Expected[i]
    /\ pc = "hash" => history.replies[Len(history.sent)] = "downloaded"
    /\ pc = "unpack" => history.digests[Len(history.sent)] = Expected[Len(history.sent)]

\* The installer publishes the whole tool in one step only after the build, readiness, lock and mark checks succeed.
CheckedPublication ==
    IF dir.kind = "fresh" THEN
        /\ dir.files = Expected
        /\ history.staged = Expected
        /\ history.checks = {"metadata", "readiness", "lockCheck", "mark"}
        /\ history.preflight /\ Eligible /\ input.fault \in {"ok", "cleanup"}
    ELSE dir.files = <<>>

\* The installer reuses a checked local or cached tool offline and never substitutes another source on failure.
CorrectResult ==
    /\ Usable => (dir.kind = input.cache /\ history.sent = <<>>)
    /\ pc = "returned" => dir.kind \in {"local", "cached", "fresh"}
    /\ pc \in {"returned", "stopped"} =>
        /\ history.preflight = ~Usable
        /\ (pc = "returned") = (Usable \/ (Eligible /\ input.fault \in {"ok", "peer"}))
        /\ (dir.kind = "fresh") = (Eligible /\ input.fault \in {"ok", "cleanup"})
        /\ (Eligible /\ input.fault = "peer") => (dir.kind = "cached" /\ history.sent = <<>>)

\* Each call returns a checked tool or stops if each pending operation returns, fails or times out.
Finishes == <>(pc \in {"returned", "stopped"})
=============================================================================
