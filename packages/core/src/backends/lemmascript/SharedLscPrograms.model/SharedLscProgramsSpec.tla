---------------------- MODULE SharedLscProgramsSpec ----------------------
EXTENDS Naturals

\* Sharing preserves the diagnostics and source files of an independent read.
IndependentReads(reads, projects) ==
    \A i \in DOMAIN reads :
        LET r == reads[i].call
            p == projects[r.project]
            strict == r.strict = "on" \/ (r.strict = "inherit" /\ p.strict = "on")
            nulls == IF r.nulls # "inherit" THEN r.nulls = "on"
                     ELSE IF p.nulls # "inherit" THEN p.nulls = "on" ELSE strict
        IN reads[i].result = [implicitAny |-> strict, nullRejected |-> nulls, outside |-> r.outside]

\* Programs belong to one scope and project. An excluded file always gets a private program.
Isolated(reads) ==
    \A i \in DOMAIN reads :
        LET r == reads[i].call
            first == reads[i].first
        IN /\ first \in 1..i
           /\ reads[first].call.scope = r.scope
           /\ reads[first].call.project = r.project
           /\ (r.outside => first = i)

\* Repeating an included request returns the same program, even after intervening reads.
StableReuse(reads) ==
    \A i, j \in DOMAIN reads :
        reads[i].call = reads[j].call /\ ~reads[i].call.outside => reads[i].first = reads[j].first
=============================================================================
