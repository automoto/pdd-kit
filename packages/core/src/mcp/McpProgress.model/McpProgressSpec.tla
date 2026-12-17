------------------------ MODULE McpProgressSpec ------------------------
EXTENDS Naturals, Sequences
VARIABLES cap, started, asked, req, answer, fence, workspace, input, pc, waiting, attempt, cache, output
vars == <<cap, started, asked, req, answer, fence, workspace, input, pc, waiting, attempt, cache, output>>

Listed(r) == IF r = 0 \/ req[r] # "done" THEN <<>> ELSE answer[r]
RootsAt(r) == {Listed(r)[i] : i \in DOMAIN Listed(r)}
Place(r) == IF Listed(r) = <<>> THEN started ELSE Listed(r)[1]
Target(r) == IF input \in {"tool", "default"} THEN Place(r) ELSE input
Selected(r, folder) ==
    IF cap /\ req[r] = "failed" /\ input \in {"tool", "default"}
    THEN folder \in {started} \cup UNION {RootsAt(i) : i \in 1..(r - 1)}
    ELSE folder = Target(r)
Project(f) == IF f = "sub" THEN "A" ELSE f
MayUse(r, f) == f # "none" /\ (~cap \/ f \in RootsAt(r) \/ Project(f) \in RootsAt(r))
r == attempt.epoch
f == Target(r)
NeedsView == IF MayUse(r, f) THEN cache[f] # "failed" /\ MayUse(r, Project(f)) ELSE FALSE
Expected == CASE attempt.sample = "line" -> Project(f)
              [] attempt.sample = "diagnostic" -> "unreadable"
              [] OTHER -> "neutral"

\* Only the latest completed list grants folders, and a new request withdraws those grants while the client answers
CurrentGrants ==
    /\ fence = RootsAt(asked)
    /\ (fence # {} => workspace = Place(asked))
    /\ (~cap => asked = 0 /\ workspace = started)

\* The reader checks the folder before project lookup and the project file before reading, even on a retry with a cached project
CheckedReads ==
    /\ (pc \in {"folder", "lookup", "file", "view", "validate"} => Selected(r, attempt.folder) /\ attempt.allowed = RootsAt(r))
    /\ (pc \in {"folder", "lookup", "file", "view"} => ~cap \/ Listed(r) # <<>>)
    /\ (pc \in {"lookup", "file", "view"} => MayUse(r, f))
    /\ (pc \in {"file", "view"} => attempt.found = Project(f) /\ cache[f] = Project(f))
    /\ (pc = "view" => MayUse(r, Project(f)))
    /\ (pc = "validate" /\ MayUse(r, f) => cache[f] \in {Project(f), "failed"})
    /\ (pc = "validate" => (attempt.sample # "none") = NeedsView)

\* A status result uses the latest settled roots at the final check, not necessarily at the later write
LatestAtReturn == [][(pc # "return" /\ pc' = "return" /\ input' # "other") =>
    /\ r' = asked
    /\ (~cap \/ (asked > 0 /\ req[asked] \in {"done", "failed"}))
    /\ Selected(asked, attempt'.folder)
    /\ (attempt'.sample # "none") = NeedsView']_vars

\* Each retry checks both permissions before a read and reuses any settled project lookup for that folder
ReaderOrder == [][
    /\ (pc' = "lookup" /\ pc # "lookup" => pc = "folder")
    /\ (pc' = "file" /\ pc # "file" => pc = "lookup")
    /\ (pc' = "view" /\ pc # "view" => pc = "file")
    /\ (attempt'.sample # "none" /\ attempt'.sample # attempt.sample => pc = "view")
    /\ \A key \in DOMAIN cache : cache'[key] # cache[key] =>
         /\ key = attempt.folder
         /\ \/ cache[key] = "cold" /\ pc = "folder" /\ pc' = "lookup" /\ cache'[key] = "pending"
            \/ cache[key] = "pending" /\ pc = "lookup" /\ cache'[key] \in {Project(key), "failed"}
    /\ (pc' = "lookup" => cache'[attempt'.folder] # "cold")]_vars
=========================================================================
