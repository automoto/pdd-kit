----------------------- MODULE MCSharedLscPrograms -----------------------
EXTENDS SharedLscPrograms
CONSTANT MaxReads
Intent == INSTANCE SharedLscProgramsSpec

Next == IF Len(reads) = MaxReads THEN UNCHANGED vars ELSE \E r \in Requests : Read(r)
Spec == Init /\ [][Next]_vars

TypeOK == Len(reads) <= MaxReads /\ \A k \in DOMAIN cache : cache[k] \in DOMAIN reads
IndependentReads == Intent!IndependentReads(reads, Projects)
Isolated == Intent!Isolated(reads)
StableReuse == Intent!StableReuse(reads)
=============================================================================
