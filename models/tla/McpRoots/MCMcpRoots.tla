--------------------------- MODULE MCMcpRoots ---------------------------
EXTENDS McpRoots

TypeOK ==   \* synth: each variable keeps to its type
    /\ inited \in BOOLEAN /\ rootsCap \in BOOLEAN /\ stdinOpen \in BOOLEAN /\ ended \in BOOLEAN   \* synth: type
    /\ fence \in SUBSET Folders   \* synth: type
    /\ workspace \in Workspaces   \* synth: type
    /\ asked \in 0..MaxAsks   \* synth: type
    /\ req \in [Requests -> {"unsent", "out", "received", "settled"}]   \* synth: type
    /\ ans \in [Requests -> SUBSET Folders]   \* synth: type
    /\ callSt \in [Calls -> {"none", "waiting", "checking", "searching", "finished", "done"}]   \* synth: type
    /\ waitFor \in [Calls -> 0..MaxAsks]   \* synth: type
    /\ snapAsked \in [Calls -> 0..MaxAsks]   \* synth: type
    /\ snapFence \in [Calls -> SUBSET Folders]   \* synth: type
    /\ admFence \in [Calls -> SUBSET Folders]   \* synth: type
    /\ target \in [Calls -> Targets]   \* synth: type
    /\ admKind \in [Calls -> PathKinds \cup {"none"}]   \* synth: type
    /\ aborted \in [Calls -> BOOLEAN]   \* synth: type
    /\ decided \in [Calls -> Kinds \cup {"none"}]   \* synth: type
    /\ nresp \in [Calls -> 0..2]   \* synth: type
    /\ rkind \in [Calls -> Kinds \cup {"none"}]   \* synth: type
    /\ heard \in [Requests -> SUBSET Folders]   \* synth: type
    /\ heardIn \in [Requests -> BOOLEAN]   \* synth: type
    /\ answered \in [Requests -> BOOLEAN]   \* synth: type
    /\ waitOver \in [Requests -> BOOLEAN]   \* synth: type
    /\ cancelRead \in [Calls -> BOOLEAN]   \* synth: type

Intended == INSTANCE McpRootsSpec

SearchStartsOnlyWithLatestAnswer == Intended!SearchStartsOnlyWithLatestAnswer
StaleAnswerChangesNothing == Intended!StaleAnswerChangesNothing
OneResponsePerCall == Intended!OneResponsePerCall
EndsOnlyWhenHandled == Intended!EndsOnlyWhenHandled
StdinCloseLeadsToEnd == Intended!StdinCloseLeadsToEnd
=============================================================================
