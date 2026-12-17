--------------------------- MODULE McpRootsSpec ---------------------------
(***************************************************************************)
(* What `pdd-kit mcp` must guarantee about roots and tool calls, stated    *)
(* from the intent over the variables of McpRoots. Its words:              *)
(* - "the latest roots/list request's answer" is heard[asked], the        *)
(*   client's first result for the newest request, when heardIn[asked]     *)
(*   says it came while that request's wait still ran (an error answer     *)
(*   ends the wait and grants nothing);                                    *)
(* - a search "with the folders" of an answer is one on a path whose real  *)
(*   path exists inside one of them, or that doesn't exist and whose       *)
(*   nearest existing entry's real path is inside one: target[c] is that   *)
(*   folder, and the check that admits the call reads the path as          *)
(*   "inside" or "missingInside" (admKind). A path through a link whose    *)
(*   target doesn't exist, or a link that loops, has no real path, and a   *)
(*   target created later could be anywhere;                               *)
(* - a call "finishes" when its handler returns, so the server stops       *)
(*   tracking it; cancelRead[c] records that its cancellation was read     *)
(*   before then;                                                          *)
(* - "writes" is the server writing a response line; delivery is the       *)
(*   transport's;                                                          *)
(* - "changes nothing" is about what a later call sees: the fence and the  *)
(*   workspace. A replaced answer still settles its own request, which     *)
(*   wakes a call that waited on it only to wait again;                    *)
(* - "ends" is runMcpServer returning; a roots answer still being resolved *)
(*   can finish after that, with no call left to see it.                   *)
(***************************************************************************)
EXTENDS Naturals

CONSTANTS Calls, Folders, Outside, MaxAsks

VARIABLES inited, rootsCap, fence, workspace, asked, req, ans, callSt, waitFor, snapAsked, snapFence, admFence,
          target, admKind, aborted, decided, nresp, rkind, stdinOpen, ended, heard, heardIn, answered, waitOver, cancelRead

vars == <<inited, rootsCap, fence, workspace, asked, req, ans, callSt, waitFor, snapAsked, snapFence, admFence,
          target, admKind, aborted, decided, nresp, rkind, stdinOpen, ended, heard, heardIn, answered, waitOver, cancelRead>>

HasLatestAnswer == asked > 0 /\ heardIn[asked]

StartsSearch(c) == callSt[c] # "searching" /\ callSt'[c] = "searching"

StartsWithLatestAnswer ==
    \A c \in Calls :
        (rootsCap /\ StartsSearch(c)) =>
            /\ HasLatestAnswer
            /\ target[c] \in heard[asked]
            /\ admKind'[c] \in {"inside", "missingInside"}
            /\ admFence'[c] = heard[asked]

LatestWorkspaces == IF heard[asked] = {} THEN {"started"} ELSE heard[asked]

FenceFollowsLatestAnswer ==
    <<fence, workspace>>' # <<fence, workspace>> =>
        \/ ~inited /\ inited' /\ workspace' = workspace
        \/ asked' = asked + 1 /\ fence' = {} /\ workspace' = workspace
        \/ /\ asked' = asked /\ HasLatestAnswer
           /\ req[asked] = "received" /\ req'[asked] = "settled"
           /\ fence' = heard[asked] /\ workspace' \in LatestWorkspaces

\* With a client that declares roots, a tool call starts a search only with the folders the latest roots/list request's answer lists, and starts none while that answer lists no local folder
SearchStartsOnlyWithLatestAnswer == [][StartsWithLatestAnswer]_vars

\* An answer to a roots/list request that a newer request replaced, or that came after its 5-second wait ended, changes nothing
StaleAnswerChangesNothing == [][FenceFollowsLatestAnswer]_vars

AtMostOneResponse == [](\A c \in Calls : nresp[c] <= 1 /\ (cancelRead[c] => nresp[c] = 0))

EveryCallAnswered == \A c \in Calls : (callSt[c] # "none") ~> (nresp[c] >= 1 \/ cancelRead[c])

\* The server writes exactly one response for each tool call, except a call whose cancellation it reads before the call finishes, which gets none
OneResponsePerCall == AtMostOneResponse /\ EveryCallAnswered

\* After stdin closes, the server ends only once it has handled every message it read, writing each tool call's response or dropping it as cancelled
EndsOnlyWhenHandled ==
    [](ended => \A c \in Calls :
                    \/ callSt[c] = "none"
                    \/ callSt[c] = "done" /\ (nresp[c] = 1 \/ cancelRead[c]))

StdinCloseLeadsToEnd == ~stdinOpen ~> ended
=============================================================================
