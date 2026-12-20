------------------------- MODULE ReleaseInstallSpec -------------------------
EXTENDS Naturals, Sequences
VARIABLES input, s

Original == IF input.old THEN "old" ELSE "none"
Tag == CASE input.path = "pin" -> "v0.3.0"
         [] input.path \in {"missing", "preview"} -> "0.3.0-rc.1"
         [] input.path \in {"web", "api"} -> "0.3.0"
         [] OTHER -> ""

Lookup(name) ==
    LET public == <<<<name, "public">>>>
        token == IF input.auth = "secondary" THEN "secondary" ELSE "primary"
    IN IF input.auth = "none" THEN public
       ELSE <<<<name, token>>>> \o
            (IF input.auth = "stale" \/ (name = "latest" /\ input.path \in {"missing", "outage"})
             THEN public ELSE <<>>)
Discovery ==
    CASE input.fault \in {"runtime", "conflict"} \/ input.path = "pin" -> <<>>
      [] input.path = "preview" -> Lookup("list")
      [] input.path = "missing" -> <<<<"web">>>> \o Lookup("latest") \o Lookup("list")
      [] input.path \in {"api", "outage"} -> <<<<"web">>>> \o Lookup("latest")
      [] OTHER -> <<<<"web">>>>

NeedsBundle == input.verifier = "capable"
NeedsProof == input.verifier \in {"capable", "online"}
CanResolve == input.fault \notin {"runtime", "conflict"} /\ Tag # ""
WillDownload == CanResolve /\ input.mode # "dry"
ArchiveOK == WillDownload /\ input.fault \notin {"unlisted", "download", "digest"}
Verified == ArchiveOK /\ ~(NeedsBundle /\ input.fault = "bundle") /\ ~(NeedsProof /\ input.fault = "verify")
CanPrepare == Verified /\ input.fault # "unpack" /\ ~(input.host = "windows" /\ input.fault = "swap")
CanCommit == CanPrepare /\ input.fault \notin {"npm", "native", "cli", "record", "swap"}
CanRun == CanCommit /\ input.fault # "command"

Optional(enabled, event) == IF enabled THEN <<event>> ELSE <<>>
Expected == Discovery
    \o Optional(WillDownload, <<"sums", Tag>>)
    \o Optional(WillDownload /\ input.fault # "unlisted", <<"archive", Tag>>)
    \o Optional(ArchiveOK /\ NeedsBundle, <<"bundle", Tag>>)
    \o Optional(ArchiveOK /\ NeedsProof /\ ~(NeedsBundle /\ input.fault = "bundle"), <<"verify", Tag>>)
    \o Optional(CanPrepare, <<"npm">>)
    \o Optional(CanPrepare /\ input.fault # "npm", <<"native">>)
    \o Optional(CanPrepare /\ input.fault \notin {"npm", "native"}, <<"cli">>)
    \o Optional(CanRun /\ input.mode = "normal", <<"setup">>)

\* Only metadata requests can carry credentials. An exact pin skips discovery and every download uses the selected tag.
PinnedAndScoped ==
    /\ s.tag \in {"", Tag}
    /\ Len(s.events) <= Len(Expected)
    /\ s.events = SubSeq(Expected, 1, Len(s.events))
    /\ s.warned => ~NeedsProof /\ ArchiveOK

\* No candidate reaches the install path, even temporarily, before all applicable integrity checks pass.
Integrity ==
    s.live \in {"candidate", "new"} \/ s.backup =>
       /\ Verified /\ s.tag = Tag
       /\ {"runtime", "conflict", "unlisted", "download", "digest", "unpack"} \subseteq s.passed
       /\ (NeedsBundle => "bundle" \in s.passed)
       /\ (NeedsProof => "verify" \in s.passed)
       /\ (s.warned <=> ~NeedsProof)

\* A previous copy is recoverable until the CLI starts and the install record exists.
Recoverable ==
    /\ s.live \in {Original, "none", "candidate", "new"}
    /\ (s.backup <=> (input.old /\ s.live \in {"candidate", "none"}))
    /\ (s.backup => s.pc \notin {"ok", "error"})
    /\ (s.live = "new" => CanCommit /\ {"npm", "native", "cli", "record"} \subseteq s.passed)
    /\ (input.mode = "dry" => s.live = Original)

\* Success requires the requested work. Failures before commit restore the previous state. Setup can fail after commit.
Outcome ==
    s.pc \in {"ok", "error"} =>
       /\ s.events = Expected
       /\ s.live = (IF CanCommit THEN "new" ELSE Original)
       /\ (s.warned <=> ArchiveOK /\ ~NeedsProof)
       /\ (s.pc = "ok" <=> IF input.mode = "dry" THEN CanResolve
                            ELSE CanRun /\ (input.mode # "normal" \/ input.fault # "setup"))
       /\ (s.pc = "ok" /\ input.mode # "dry" => "command" \in s.passed)
       /\ (s.pc = "ok" /\ input.mode = "normal" => "setup" \in s.passed)

Finishes == <>(s.pc \in {"ok", "error"})
=============================================================================
