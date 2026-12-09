---------------------------- MODULE McpRoots ----------------------------
(***************************************************************************)
(* The roots exchange and tool calls of `pdd-kit mcp`, translated from     *)
(* packages/core/src/mcp/server.ts (runMcpServer), one action per piece of *)
(* a handler that runs to its next await.                                  *)
(*                                                                         *)
(* Idealizations:                                                          *)
(* - A call's paths are one path, named in a folder of Folders or in       *)
(*   Outside, a place in no folder. Each path check reads how realPathOf   *)
(*   resolves it through its links, one of the ways PathKinds lists, so    *)
(*   two checks of one call can read two ways. A link from one folder      *)
(*   into another, or from Outside into a folder, is left out. "Inside a   *)
(*   root" is membership; the containment of each real path (isWithin,     *)
(*   globBase) is left to its own proofs.                                  *)
(* - A roots/list answer is the set of its usable local folders: a root    *)
(*   that is not a file: URL, or whose realpath fails, is not in it.       *)
(* - At most MaxAsks roots/list requests; the client sends no              *)
(*   notification that would make one more.                                *)
(* - One JSON-RPC message per line: no batches. A batch only delays the    *)
(*   writes of its calls until all of them finish.                         *)
(* - Only tools/call, notifications/initialized and                        *)
(*   roots/list_changed (one action, Notify: the code treats both the      *)
(*   same), notifications/cancelled, answers to roots/list, and the end of *)
(*   stdin. ping, tools/list and the rest answer at once and touch none of *)
(*   these variables.                                                      *)
(* - The workspace, where relative paths resolve from, is one of the       *)
(*   latest answer's folders (the client's first) or "started"; how a      *)
(*   path resolves from it is left out. A search's folders are its fence.  *)
(* - The search (runAstGrep), realpath and folderOfAbsolutePaths are       *)
(*   steps that end; which result they give is a nondeterministic choice.  *)
(*                                                                         *)
(* Client assumptions (the MCP lifecycle): it sends initialize before any  *)
(* other message (a second initialize is modeled: the server refuses it); *)
(* each tool call has its own id, never reused; it cancels only calls it   *)
(* made; it answers only requests the server sent.                         *)
(***************************************************************************)
EXTENDS Naturals, FiniteSets, Sequences   \* synth: standard modules

CONSTANTS   \* synth: the sizes TLC checks with
    Calls,      \* synth: the ids of the client's tool calls
    Folders,    \* synth: the local folders a root can name
    Outside,    \* synth: a target in none of Folders
    MaxAsks     \* synth: the most roots/list requests a behavior makes

ASSUME Outside \notin Folders /\ MaxAsks \in Nat \ {0}   \* synth: Outside names no folder, and a behavior makes at least one request

Targets == Folders \cup {Outside}   \* synth: where a call's paths can lead
Workspaces == Folders \cup {"started"}   \* synth: where relative paths can resolve from: a listed folder, or the start folder
Requests == 1..MaxAsks   \* synth: the roots/list requests, numbered as the server numbers them (pdd-kit-1, pdd-kit-2, ...)
Kinds == {"ok", "error", "noFolder", "outside", "invalid"}   \* synth: the kinds of tool-call response
PathKinds ==   \* synth: how realPathOf resolves a path named in a folder
    {"inside",                    \* synth: its real path is in the folder, through links or not
     "missingInside",             \* synth: it doesn't exist, and its nearest existing entry's real path is in the folder
     "outside",                   \* synth: a link on it leads outside every folder
     "missingUnderOutsideLink",   \* synth: it doesn't exist, and its nearest existing entry is a link that leads outside every folder
     "danglingToOutside",         \* synth: a link on it names a target that doesn't exist, outside every folder
     "danglingToInside",          \* synth: a link on it names a target that doesn't exist, in the folder
     "loop"}                      \* synth: a link on it loops
KindsAt(t) == IF t = Outside THEN {"outside"} ELSE PathKinds   \* synth: a path named outside every folder resolves outside them
Unresolved == "unresolved"   \* synth: realPathOf's undefined
ASSUME Unresolved \notin Targets   \* synth: an unresolved path names no place

\* src: async function realPathOf(path: string): Promise<string | undefined> {
RealPathOf(t, k) ==   \* src: const real = await realPathOf(globBase(resolve(base, path)));
    CASE k \in {"inside", "missingInside"} -> t   \* src: return realpath(current).then(real => join(real, ...rest), () => undefined);
      [] k \in {"outside", "missingUnderOutsideLink"} -> Outside   \* src: return realpath(current).then(real => join(real, ...rest), () => undefined);
      [] k \in {"danglingToOutside", "danglingToInside", "loop"} -> Unresolved   \* src: return realpath(current).then(real => join(real, ...rest), () => undefined);

VARIABLES   \* synth: the state
    inited,     \* src: let initialized = false;
    rootsCap,   \* src: let clientCapabilities: { roots?: unknown } = {};
    fence,      \* src: let fence: string[] | undefined;  (undefined for a client without roots: rootsCap is FALSE)
    workspace,  \* src: let workspace = started;  ("started": the folder the server started in, or none in a plugin folder)
    asked,      \* src: let rootsAsked = 0;
    req,        \* src: const awaitingClient = new Map<Id, { resolve: (result: any) => void; reject: (error: Error) => void }>();
    ans,        \* src: else waiting.resolve(message.result);
    callSt,     \* synth: where each call's callTool is
    waitFor,    \* src: const pending = roots;
    snapAsked,  \* src: const asked = rootsAsked;
    snapFence,  \* src: const fenced = fence;
    admFence,   \* src: if (asked === rootsAsked) admitted = { fenced, base };
    target,     \* src: const call = args as AstGrepParams;
    admKind,    \* synth: how the call's path resolved at the check that admitted it
    aborted,    \* src: const controller = new AbortController();
    decided,    \* src: async function callTool(id: Id, params: any): Promise<Response | undefined> {
    nresp,      \* src: const send = (message: unknown) => void output.write(`${JSON.stringify(message)}\n`);
    rkind,      \* synth: the kind of the last response written for each call
    stdinOpen,  \* src: for await (const line of lines) {
    ended,      \* src: await Promise.allSettled([...handling]);
    heard,      \* synth: the folders of the first result the client answered to each request, whenever it came
    heardIn,    \* synth: whether that first result came while the request's wait still ran
    answered,   \* synth: whether the client has answered each request with a result (an error answer ends the wait but sets none)
    waitOver,   \* synth: whether each request's wait has ended (answer, error, 5 seconds, or stdin closed)
    cancelRead  \* synth: whether the server read the call's cancellation while it tracked the call

vars == <<inited, rootsCap, fence, workspace, asked, req, ans, callSt, waitFor, snapAsked, snapFence, admFence,   \* synth: every variable
          target, admKind, aborted, decided, nresp, rkind, stdinOpen, ended, heard, heardIn, answered, waitOver, cancelRead>>
serverVars == <<inited, rootsCap, fence, workspace, asked, req, ans, stdinOpen, ended>>   \* synth: the server's own state
callVars == <<callSt, waitFor, snapAsked, snapFence, admFence, target, admKind, aborted, decided>>   \* synth: each call's handler state
outVars == <<nresp, rkind>>   \* synth: what the server wrote
ghostVars == <<heard, heardIn, answered, waitOver, cancelRead>>   \* synth: history the spec reads

Init ==   \* synth: before any message
    /\ inited = FALSE   \* src: let initialized = false;
    /\ rootsCap = FALSE                                 \* src: let clientCapabilities: { roots?: unknown } = {};
    /\ fence = {}                                       \* src: let fence: string[] | undefined;
    /\ workspace = "started"   \* src: let workspace = started;
    /\ asked = 0                                        \* src: let rootsAsked = 0;
    /\ req = [r \in Requests |-> "unsent"]   \* src: const awaitingClient = new Map<Id, { resolve: (result: any) => void; reject: (error: Error) => void }>();
    /\ ans = [r \in Requests |-> {}]   \* synth: no answer received
    /\ callSt = [c \in Calls |-> "none"]   \* src: const running = new Map<Id, AbortController>();
    /\ waitFor = [c \in Calls |-> 0]   \* synth: no call waits
    /\ snapAsked = [c \in Calls |-> 0]   \* synth: no snapshot
    /\ snapFence = [c \in Calls |-> {}]   \* synth: no snapshot
    /\ admFence = [c \in Calls |-> {}]   \* synth: no search
    /\ target = [c \in Calls |-> Outside]   \* synth: no call yet
    /\ admKind = [c \in Calls |-> "none"]   \* synth: no search
    /\ aborted = [c \in Calls |-> FALSE]   \* synth: nothing cancelled
    /\ decided = [c \in Calls |-> "none"]   \* synth: nothing decided
    /\ nresp = [c \in Calls |-> 0]   \* synth: nothing written
    /\ rkind = [c \in Calls |-> "none"]   \* synth: nothing written
    /\ stdinOpen = TRUE   \* src: for await (const line of lines) {
    /\ ended = FALSE   \* src: await Promise.allSettled([...handling]);
    /\ heard = [r \in Requests |-> {}]   \* synth: no answer heard yet
    /\ heardIn = [r \in Requests |-> FALSE]   \* synth: no answer heard yet
    /\ answered = [r \in Requests |-> FALSE]   \* synth: no answer sent
    /\ waitOver = [r \in Requests |-> FALSE]   \* synth: no wait has ended
    /\ cancelRead = [c \in Calls |-> FALSE]   \* synth: no cancellation read

(***************************************************************************)
(* refreshRoots: asks the client for its roots again and grants nothing    *)
(* until it answers.                                                       *)
(***************************************************************************)
Refresh ==   \* src: const refreshRoots = () => {
    /\ asked < MaxAsks                                  \* synth: the bound on roots/list requests
    /\ asked' = asked + 1                               \* src: const asked = ++rootsAsked;
    /\ fence' = {}                                      \* src: fence = [];
    /\ req' = [req EXCEPT ![asked + 1] = "out"]         \* src: awaitingClient.set(id, { resolve: result => settle(() => resolve(result)), reject: error => settle(() => reject(error)) });

(***************************************************************************)
(* Client messages, each read and handled up to its first await.           *)
(***************************************************************************)

\* src: case "initialize": {
Initialize(rc) ==   \* src: case "initialize": {
    /\ stdinOpen   \* src: for await (const line of lines) {
    /\ IF inited   \* src: if (initialized) return failure(id, errorCodes.invalidRequest, "Invalid Request: the session is already initialized; start a new session to initialize again");
       THEN UNCHANGED vars                              \* src: if (initialized) return failure(id, errorCodes.invalidRequest, "Invalid Request: the session is already initialized; start a new session to initialize again");
       ELSE /\ inited' = TRUE                           \* src: initialized = true;
            /\ rootsCap' = rc                           \* src: clientCapabilities = message.params?.capabilities ?? {};
            /\ fence' = {}                              \* src: fence = clientCapabilities.roots ? [] : undefined;
            /\ UNCHANGED <<workspace, asked, req, ans, stdinOpen, ended>>   \* synth: frame: what this step leaves
            /\ UNCHANGED callVars /\ UNCHANGED outVars /\ UNCHANGED ghostVars   \* synth: frame: what this step leaves

\* src: if (message.method === "notifications/initialized" && clientCapabilities.roots) refreshRoots();
\* src: if (message.method === "notifications/roots/list_changed" && clientCapabilities.roots) refreshRoots();
Notify ==   \* synth: notifications/initialized and notifications/roots/list_changed
    /\ stdinOpen /\ inited   \* synth: the client sends notifications after initialize
    /\ IF rootsCap   \* src: clientCapabilities.roots
       THEN /\ Refresh   \* src: refreshRoots();
            /\ UNCHANGED <<inited, rootsCap, workspace, ans, stdinOpen, ended>>   \* synth: frame: what this step leaves
            /\ UNCHANGED callVars /\ UNCHANGED outVars /\ UNCHANGED ghostVars   \* synth: frame: what this step leaves
       ELSE UNCHANGED vars   \* synth: a client without roots: the notification changes nothing

\* src: case "tools/call":
CallArrives(c, valid, t) ==   \* src: async function callTool(id: Id, params: any): Promise<Response | undefined> {
    /\ stdinOpen /\ inited /\ callSt[c] = "none"   \* synth: the client sends a call after initialize, each with an id of its own
    /\ target' = [target EXCEPT ![c] = t]   \* src: const call = args as AstGrepParams;
    /\ IF ~valid   \* src: if (!Value.Check(astGrepParams, args)) {
       THEN \* src: if (!Value.Check(astGrepParams, args)) {
            /\ callSt' = [callSt EXCEPT ![c] = "finished"]   \* synth: the handler returns its answer without awaiting
            /\ decided' = [decided EXCEPT ![c] = "invalid"]   \* src: return toolFailure(id, `ast_grep got invalid arguments: ${problems.join("; ")}`);
            /\ UNCHANGED <<asked, fence, req, waitFor>>   \* synth: frame: what this step leaves
       ELSE \* src: running.set(id, controller);
            /\ callSt' = [callSt EXCEPT ![c] = "waiting"]   \* src: running.set(id, controller);
            /\ IF rootsCap /\ asked = 0   \* src: if (clientCapabilities.roots && !roots) refreshRoots();
               THEN /\ Refresh                          \* src: if (clientCapabilities.roots && !roots) refreshRoots();
                    /\ waitFor' = [waitFor EXCEPT ![c] = asked + 1]   \* src: const pending = roots;
               ELSE /\ UNCHANGED <<asked, fence, req>>   \* synth: frame: what this step leaves
                    /\ waitFor' = [waitFor EXCEPT ![c] = asked]       \* src: const pending = roots;
            /\ UNCHANGED decided   \* synth: frame: what this step leaves
    /\ UNCHANGED <<inited, rootsCap, workspace, ans, stdinOpen, ended>>   \* synth: frame: what this step leaves
    /\ UNCHANGED <<snapAsked, snapFence, admFence, admKind, aborted>>   \* synth: frame: what this step leaves
    /\ UNCHANGED outVars /\ UNCHANGED ghostVars   \* synth: frame: what this step leaves

\* src: if (message.method === "notifications/cancelled" && isId(message.params?.requestId)) running.get(message.params.requestId)?.abort();
Cancel(c) ==   \* src: if (message.method === "notifications/cancelled" && isId(message.params?.requestId)) running.get(message.params.requestId)?.abort();
    /\ stdinOpen /\ inited /\ callSt[c] # "none"       \* synth: the client cancels only a call it made
    /\ LET tracked == callSt[c] \in {"waiting", "checking", "searching"} IN   \* src: running.delete(id);
       /\ aborted' = [aborted EXCEPT ![c] = @ \/ tracked]   \* src: running.get(message.params.requestId)?.abort();
       /\ cancelRead' = [cancelRead EXCEPT ![c] = @ \/ tracked]   \* synth: the cancellation counts only while the call is tracked
    /\ UNCHANGED serverVars   \* synth: frame: what this step leaves
    /\ UNCHANGED <<callSt, waitFor, snapAsked, snapFence, admFence, target, admKind, decided>>   \* synth: frame: what this step leaves
    /\ UNCHANGED outVars /\ UNCHANGED <<heard, heardIn, answered, waitOver>>   \* synth: frame: what this step leaves

\* src: if (waiting && isId(message.id)) {
ClientAnswers(r, folders) ==   \* src: if (message.method === undefined) {
    /\ stdinOpen /\ inited /\ r \in 1..asked          \* synth: the client answers only requests the server sent
    /\ IF req[r] = "out"   \* src: const waiting = isId(message.id) ? awaitingClient.get(message.id) : undefined;
       THEN /\ req' = [req EXCEPT ![r] = "received"]   \* src: awaitingClient.delete(message.id);
            /\ ans' = [ans EXCEPT ![r] = folders]       \* src: else waiting.resolve(message.result);
       ELSE UNCHANGED <<req, ans>>   \* synth: an answer to a request no longer awaited is ignored
    /\ heard' = [heard EXCEPT ![r] = IF answered[r] THEN @ ELSE folders]   \* synth: the client's first result for the request
    /\ heardIn' = [heardIn EXCEPT ![r] = IF answered[r] THEN @ ELSE ~waitOver[r]]   \* synth: whether that result came while the wait ran
    /\ answered' = [answered EXCEPT ![r] = TRUE]   \* synth: the client has answered with a result
    /\ waitOver' = [waitOver EXCEPT ![r] = TRUE]   \* synth: an answer ends the wait
    /\ UNCHANGED <<inited, rootsCap, fence, workspace, asked, stdinOpen, ended>>   \* synth: frame: what this step leaves
    /\ UNCHANGED callVars /\ UNCHANGED outVars /\ UNCHANGED cancelRead   \* synth: frame: what this step leaves

\* src: if (message.error) waiting.reject(new Error(String(message.error.message ?? "error")));
ClientAnswersError(r) ==   \* src: if (message.error) waiting.reject(new Error(String(message.error.message ?? "error")));
    /\ stdinOpen /\ inited /\ r \in 1..asked   \* synth: the client answers only requests the server sent
    /\ IF req[r] = "out"   \* src: if (waiting && isId(message.id)) {
       THEN req' = [req EXCEPT ![r] = "settled"]        \* src: if (asked === rootsAsked) log(`the client didn't list its roots (${error.message}); ast_grep searches nothing until it does`);
       ELSE UNCHANGED req   \* synth: an error answer to a request no longer awaited is ignored
    /\ waitOver' = [waitOver EXCEPT ![r] = TRUE]   \* synth: an error answer ends the wait
    /\ UNCHANGED <<inited, rootsCap, fence, workspace, asked, ans, stdinOpen, ended>>   \* synth: frame: what this step leaves
    /\ UNCHANGED callVars /\ UNCHANGED outVars /\ UNCHANGED <<heard, heardIn, answered, cancelRead>>   \* synth: frame: what this step leaves

\* src: for (const waiting of awaitingClient.values()) waiting.reject(new Error("the client closed the connection"));
CloseStdin ==   \* src: for (const waiting of awaitingClient.values()) waiting.reject(new Error("the client closed the connection"));
    /\ stdinOpen   \* src: for await (const line of lines) {
    /\ stdinOpen' = FALSE   \* synth: stdin has closed
    /\ req' = [r \in Requests |-> IF req[r] = "out" THEN "settled" ELSE req[r]]   \* src: waiting.reject(new Error("the client closed the connection"));
    /\ waitOver' = [r \in Requests |-> waitOver[r] \/ req[r] = "out"]   \* synth: closing ends every wait still running
    /\ UNCHANGED <<inited, rootsCap, fence, workspace, asked, ans, ended>>   \* synth: frame: what this step leaves
    /\ UNCHANGED callVars /\ UNCHANGED outVars /\ UNCHANGED <<heard, heardIn, answered, cancelRead>>   \* synth: frame: what this step leaves

ClientNext ==   \* synth: every message the client can send
    \/ \E rc \in BOOLEAN : Initialize(rc)   \* synth: one of these steps
    \/ Notify   \* synth: one of these steps
    \/ \E c \in Calls, valid \in BOOLEAN, t \in Targets : CallArrives(c, valid, t)   \* synth: one of these steps
    \/ \E c \in Calls : Cancel(c)   \* synth: one of these steps
    \/ \E r \in Requests, folders \in SUBSET Folders : ClientAnswers(r, folders)   \* synth: one of these steps
    \/ \E r \in Requests : ClientAnswersError(r)   \* synth: one of these steps
    \/ CloseStdin   \* synth: one of these steps

(***************************************************************************)
(* The server's own steps: timers, I/O that ends, and handlers resuming.   *)
(***************************************************************************)

\* src: const expiry = setTimeout(() => {
Expire(r) ==   \* src: const expiry = setTimeout(() => {
    /\ req[r] = "out"   \* src: const settle = (settled: () => void) => {
    /\ req' = [req EXCEPT ![r] = "settled"]            \* src: awaitingClient.delete(id);
    /\ waitOver' = [waitOver EXCEPT ![r] = TRUE]   \* synth: the 5 seconds have ended the wait
    /\ UNCHANGED <<inited, rootsCap, fence, workspace, asked, ans, stdinOpen, ended>>   \* synth: frame: what this step leaves
    /\ UNCHANGED callVars /\ UNCHANGED outVars /\ UNCHANGED <<heard, heardIn, answered, cancelRead>>   \* synth: frame: what this step leaves

\* src: async result => {
Apply(r, w) ==   \* src: async result => {
    /\ req[r] = "received"   \* src: roots = ask("roots/list", {}, rootsWaitMs).then(
    /\ w \in IF ans[r] = {} THEN {"started"} ELSE ans[r]   \* synth: the client's first usable folder, in its own order
    /\ req' = [req EXCEPT ![r] = "settled"]   \* synth: realpath of each listed folder has returned
    /\ fence' = IF r = asked THEN ans[r] ELSE fence     \* src: if (asked !== rootsAsked) return;
                                                        \* src: fence = usable.map(root => root.real);
    /\ workspace' = IF r = asked THEN w ELSE workspace  \* src: workspace = usable[0]?.folder ?? started;
    /\ UNCHANGED <<inited, rootsCap, asked, ans, stdinOpen, ended>>   \* synth: frame: what this step leaves
    /\ UNCHANGED callVars /\ UNCHANGED outVars /\ UNCHANGED ghostVars   \* synth: frame: what this step leaves

\* src: if (pending) await pending;
Wake(c) ==   \* src: while (admitted === undefined) {
    /\ callSt[c] = "waiting"   \* src: const pending = roots;
    /\ IF waitFor[c] = 0 THEN TRUE ELSE req[waitFor[c]] = "settled"   \* src: if (pending) await pending;
    /\ IF waitFor[c] # asked                            \* src: if (pending !== roots) continue;
       THEN /\ waitFor' = [waitFor EXCEPT ![c] = asked] \* src: const pending = roots;
            /\ UNCHANGED <<callSt, snapAsked, snapFence, decided>>   \* synth: frame: what this step leaves
       ELSE /\ snapAsked' = [snapAsked EXCEPT ![c] = asked]   \* src: const asked = rootsAsked;
            /\ snapFence' = [snapFence EXCEPT ![c] = fence]   \* src: const fenced = fence;
            /\ IF rootsCap /\ fence = {}                     \* src: if (fenced?.length === 0) {
               THEN /\ callSt' = [callSt EXCEPT ![c] = "finished"]   \* src: return refused("ast_grep has no folder it may search: the agent supports MCP roots but hasn't shared a local folder as one.");
                    /\ decided' = [decided EXCEPT ![c] = IF aborted[c] THEN "none" ELSE "noFolder"]   \* src: const refused = (text: string) => controller.signal.aborted ? undefined : toolFailure(id, text);
                       \* src: const refused = (text: string) => controller.signal.aborted ? undefined : toolFailure(id, text);
               ELSE /\ callSt' = [callSt EXCEPT ![c] = "checking"]   \* synth: on to the path check
                    /\ UNCHANGED decided   \* synth: no answer yet
            /\ UNCHANGED waitFor   \* synth: the same pending request
    /\ UNCHANGED serverVars   \* synth: frame: what this step leaves
    /\ UNCHANGED <<admFence, target, admKind, aborted>> /\ UNCHANGED outVars /\ UNCHANGED ghostVars   \* synth: frame: what this step leaves

\* src: const outside = fenced && await pathOutside(call.paths, base, fenced);
Check(c, baseFails, k) ==   \* src: const base = workspace ?? await folderOfAbsolutePaths(call.paths, cwd);
    /\ callSt[c] = "checking"   \* synth: the path check is running
    /\ k \in KindsAt(target[c])   \* synth: the path, named there, resolves one of these ways
    /\ IF ~rootsCap                                    \* synth: fenced is undefined exactly for a client without roots
       THEN IF baseFails                                \* src: const base = workspace ?? await folderOfAbsolutePaths(call.paths, cwd);
            THEN /\ callSt' = [callSt EXCEPT ![c] = "finished"]   \* src: } catch (error) {
                 /\ decided' = [decided EXCEPT ![c] = IF aborted[c] THEN "none" ELSE "error"]   \* src: if (controller.signal.aborted) return undefined;
                    \* src: if (controller.signal.aborted) return undefined;
                 /\ UNCHANGED <<waitFor, admFence, admKind>>   \* synth: frame: what this step leaves
            ELSE /\ callSt' = [callSt EXCEPT ![c] = "searching"]   \* src: admitted = { fenced, base };
                 /\ UNCHANGED <<waitFor, admFence, admKind, decided>>   \* synth: frame: what this step leaves
       ELSE /\ ~baseFails                               \* synth: a client with roots has a workspace whenever its fence has a folder
            /\ IF RealPathOf(target[c], k) \notin snapFence[c]   \* src: if (real === undefined || !fence.some(folder => isWithin(real, folder))) return path;
               THEN /\ callSt' = [callSt EXCEPT ![c] = "finished"]   \* src: return refused(`ast_grep searches only inside the folders the agent shared as its roots (${fenced.join(", ")}), and "${outside}" is outside them.`);
                    /\ decided' = [decided EXCEPT ![c] = IF aborted[c] THEN "none" ELSE "outside"]   \* src: const refused = (text: string) => controller.signal.aborted ? undefined : toolFailure(id, text);
                    /\ UNCHANGED <<waitFor, admFence, admKind>>   \* synth: frame: what this step leaves
               ELSE IF snapAsked[c] = asked             \* src: if (asked === rootsAsked) admitted = { fenced, base };
                    THEN /\ callSt' = [callSt EXCEPT ![c] = "searching"]   \* src: if (asked === rootsAsked) admitted = { fenced, base };
                         /\ admFence' = [admFence EXCEPT ![c] = snapFence[c]]   \* src: const { fenced, base } = admitted;
                         /\ admKind' = [admKind EXCEPT ![c] = k]   \* synth: how the admitted path resolved
                         /\ UNCHANGED <<waitFor, decided>>   \* synth: frame: what this step leaves
                    ELSE /\ callSt' = [callSt EXCEPT ![c] = "waiting"]   \* src: while (admitted === undefined) {
                         /\ waitFor' = [waitFor EXCEPT ![c] = asked]     \* src: const pending = roots;
                         /\ UNCHANGED <<admFence, admKind, decided>>   \* synth: frame: what this step leaves
    /\ UNCHANGED serverVars   \* synth: frame: what this step leaves
    /\ UNCHANGED <<snapAsked, snapFence, target, aborted>> /\ UNCHANGED outVars /\ UNCHANGED ghostVars   \* synth: frame: what this step leaves

\* src: const result = await runAstGrep(call, { cwd: base, signal: controller.signal, ...fenced ? { roots: fenced } : {} });
SearchEnds(c, failed) ==   \* src: const result = await runAstGrep(call, { cwd: base, signal: controller.signal, ...fenced ? { roots: fenced } : {} });
    /\ callSt[c] = "searching"   \* synth: the search is running
    /\ callSt' = [callSt EXCEPT ![c] = "finished"]   \* src: running.delete(id);
    /\ decided' = [decided EXCEPT ![c] =   \* src: async function callTool(id: Id, params: any): Promise<Response | undefined> {
           IF aborted[c] THEN "none"                    \* src: return controller.signal.aborted ? undefined : ok(id, { content: result.content });
           ELSE IF failed THEN "error" ELSE "ok"]       \* src: return toolFailure(id, error instanceof Error ? error.message : String(error));
    /\ UNCHANGED serverVars   \* synth: frame: what this step leaves
    /\ UNCHANGED <<waitFor, snapAsked, snapFence, admFence, target, admKind, aborted>>   \* synth: frame: what this step leaves
    /\ UNCHANGED outVars /\ UNCHANGED ghostVars   \* synth: frame: what this step leaves

\* src: if (response) send(response);
Write(c) ==   \* src: const response = await handle(parsed as Message);
    /\ callSt[c] = "finished"   \* synth: callTool has returned
    /\ callSt' = [callSt EXCEPT ![c] = "done"]   \* synth: its line is handled
    /\ IF decided[c] = "none"   \* src: if (response) send(response);
       THEN UNCHANGED outVars   \* synth: no response for a cancelled call
       ELSE /\ nresp' = [nresp EXCEPT ![c] = @ + 1]   \* src: const send = (message: unknown) => void output.write(`${JSON.stringify(message)}\n`);
            /\ rkind' = [rkind EXCEPT ![c] = decided[c]]   \* synth: what the server wrote
    /\ UNCHANGED serverVars   \* synth: frame: what this step leaves
    /\ UNCHANGED <<waitFor, snapAsked, snapFence, admFence, target, admKind, aborted, decided>>   \* synth: frame: what this step leaves
    /\ UNCHANGED ghostVars   \* synth: frame: what this step leaves

\* src: await Promise.allSettled([...handling]);
End ==   \* src: await Promise.allSettled([...handling]);
    /\ ~stdinOpen /\ ~ended   \* synth: stdin has closed, and the server hasn't ended yet
    /\ \A c \in Calls : callSt[c] \in {"none", "done"}   \* src: const handled = receive(line).finally(() => handling.delete(handled));
    /\ ended' = TRUE   \* synth: runMcpServer returns
    /\ UNCHANGED <<inited, rootsCap, fence, workspace, asked, req, ans, stdinOpen>>   \* synth: frame: what this step leaves
    /\ UNCHANGED callVars /\ UNCHANGED outVars /\ UNCHANGED ghostVars   \* synth: frame: what this step leaves

\* synth: after runMcpServer returns, nothing more happens
Ended ==   \* synth: after runMcpServer returns, only a roots answer still being resolved can finish (Apply), and no call is left to see it
    /\ ended   \* synth: the server has ended
    /\ \A r \in Requests : req[r] # "received"   \* synth: no roots answer still being resolved
    /\ UNCHANGED vars   \* synth: frame: what this step leaves

ServerNextFor(kindsOf) ==   \* synth: every step the server takes on its own, where a check of call c reads one of kindsOf[c]
    \/ \E r \in Requests : Expire(r) \/ \E w \in Workspaces : Apply(r, w)   \* synth: one of these steps
    \/ \E c \in Calls : \/ Wake(c)   \* synth: one of these steps
                        \/ \E b \in BOOLEAN, k \in kindsOf[c] : Check(c, b, k)   \* synth: one of these steps
                        \/ \E b \in BOOLEAN : SearchEnds(c, b)   \* synth: one of these steps
                        \/ Write(c)   \* synth: one of these steps
    \/ End   \* synth: one of these steps
    \/ Ended   \* synth: one of these steps

AnyKind == [c \in Calls |-> PathKinds]   \* synth: a check can read any way the call's path resolves

ServerNext == ServerNextFor(AnyKind)   \* synth: every step the server takes on its own

Next == ClientNext \/ ServerNext   \* synth: client and server steps interleave

(***************************************************************************)
(* Fairness the code gives: a timer that is set fires, I/O and a search    *)
(* that started end, a resumed handler runs, and the loop over stdin ends  *)
(* once stdin has. The client gets none.                                   *)
(***************************************************************************)
Fairness ==   \* synth: the fairness the code gives
    /\ \A r \in Requests : WF_vars(Expire(r)) /\ WF_vars(\E w \in Workspaces : Apply(r, w))   \* synth: a set timer fires, and realpath returns
    /\ \A c \in Calls : /\ WF_vars(Wake(c))   \* synth: a resumed handler runs
                        /\ WF_vars(\E b \in BOOLEAN, k \in PathKinds : Check(c, b, k))   \* synth: path checks end
                        /\ WF_vars(\E b \in BOOLEAN : SearchEnds(c, b))   \* synth: a search ends: runAstGrep returns or throws
                        /\ WF_vars(Write(c))   \* synth: a returned answer is written
    /\ WF_vars(End)   \* synth: the loop over handled messages ends

Spec == Init /\ [][Next]_vars /\ Fairness   \* synth: the behaviors of the server
=============================================================================
