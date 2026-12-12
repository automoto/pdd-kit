-------------------------- MODULE McpProgress --------------------------
\* synth: One initialized session, one id, an initially cold reader and up to MaxAsks roots exchanges.
\* synth: No batches, transport errors, shutdown, other calls or client reinitialization. Cancellation of a status call stutters.
\* synth: Ordered lists stand for usable local roots. A/sub belongs to project A. B is separate. Paths and projects stay fixed.
\* synth: Membership models resolved literal paths. No aliases or link changes. View outcomes replace record I/O and rendering.
\* synth: Each await below allows a refresh. Only the observable end of a helper's private I/O is modeled.
EXTENDS Naturals, Sequences  \* synth: request numbers and lists
CONSTANT MaxAsks  \* synth: the client stops sending notifications at this bound
Folders == {"A", "B", "sub"}  \* synth: sub denotes A/sub
Lists == {<<>>, <<"A">>, <<"B">>, <<"sub">>, <<"A", "B">>, <<"B", "A">>}  \* synth: after URL and realpath filtering
Inputs == {"tool", "other", "default"} \cup Folders  \* synth: tool, other URI, resource without absolute cwd, or resource with absolute cwd
Views == {"line", "diagnostic", "absent", "throw"}  \* synth: progressViewAt outcomes
VARIABLES cap, started, asked, req, answer, fence, workspace, input, pc, waiting, attempt, cache, output  \* synth: session, requests and reader state
session == <<cap, started>>  \* synth: fixed after initialize
roots == <<asked, req, answer, fence, workspace>>  \* synth: roots/list state
reader == <<input, pc, waiting, attempt, cache, output>>  \* synth: one request and its response
vars == <<session, roots, reader>>  \* synth: all variables
Blank == [epoch |-> 0, allowed |-> {}, folder |-> "none", found |-> "none", sample |-> "none", line |-> "neutral"]  \* synth: locals per attempt
Init ==  \* synth: immediately after initialize
    /\ cap \in BOOLEAN  \* src: clientCapabilities = message.params?.capabilities ?? {};
    /\ started \in {"A", "none"}  \* src: const started = pluginRoot !== undefined && isWithin(await real(cwd), await real(pluginRoot)) ? undefined : cwd;
    /\ workspace = started  \* src: let workspace = started;
    /\ fence = {}  \* src: fence = clientCapabilities.roots ? [] : undefined;
    /\ asked = 0  \* src: let rootsAsked = 0;
    /\ req = [r \in 1..MaxAsks |-> "unsent"]  \* synth: request and promise lifetimes
    /\ answer = [r \in 1..MaxAsks |-> <<>>]  \* synth: first accepted usable list per id
    /\ input = "none" /\ pc = "idle" /\ waiting = 0 /\ attempt = Blank  \* synth: no read yet
    /\ cache = [f \in Folders |-> "cold"]  \* src: const roots = new Map<string, Promise<string>>();
    /\ output = <<>>  \* synth: no response yet

Ask ==  \* src: const refreshRoots = () => {
    /\ cap /\ asked < MaxAsks  \* synth: only a client declaring roots, within bounds
    /\ asked' = asked + 1  \* src: const asked = ++rootsAsked;
    /\ fence' = {}  \* src: fence = [];
    /\ req' = [req EXCEPT ![asked + 1] = "pending"]  \* src: roots = ask("roots/list", {}, rootsWaitMs).then(
    /\ UNCHANGED <<workspace, answer>>  \* synth: workspace is not withdrawn with the fence
Notify == Ask /\ UNCHANGED <<session, reader>>  \* synth: initialized or roots/list_changed
Receive(r, fs) ==  \* src: else waiting.resolve(message.result);
    /\ r \in 1..asked /\ fs \in Lists  \* synth: caller answers a sent request
    /\ IF req[r] = "pending"  \* src: if (waiting && isId(message.id)) {
       THEN /\ req' = [req EXCEPT ![r] = "resolving"]  \* src: awaitingClient.delete(message.id);
            /\ answer' = [answer EXCEPT ![r] = fs]  \* synth: preserve order across asynchronous realpath
       ELSE UNCHANGED <<req, answer>>  \* synth: no waiting entry for a duplicate or late answer
    /\ UNCHANGED <<session, reader, asked, fence, workspace>>  \* synth: no grants yet
Reject(r) ==  \* synth: timer fires or client sends an error
    /\ req[r] = "pending"  \* src: awaitingClient.delete(id);
    /\ req' = [req EXCEPT ![r] = "failed"]  \* src: reject(new Error(`no answer within ${waitMs / 1000} seconds`));
    /\ UNCHANGED <<session, reader, asked, answer, fence, workspace>>  \* synth: logging does not change grants
Apply(r) ==  \* synth: asynchronous resolution finishes
    /\ req[r] = "resolving" /\ req' = [req EXCEPT ![r] = "done"]  \* synth: settle this promise even when superseded
    /\ IF r # asked THEN UNCHANGED <<workspace, fence>>  \* src: if (asked !== rootsAsked) return;
       ELSE /\ fence' = {answer[r][i] : i \in DOMAIN answer[r]}  \* src: fence = usable.map(root => root.real);
            /\ workspace' = IF answer[r] = <<>> THEN started ELSE Head(answer[r])  \* src: workspace = usable[0]?.folder ?? started;
    /\ UNCHANGED <<session, reader, asked, answer>>  \* synth: no other effect

Start(k) ==  \* synth: dispatch one valid request
    /\ pc = "idle" /\ k \in Inputs /\ input' = k  \* synth: relative or malformed cwd maps to default
    /\ IF k = "other"  \* src: if (params?.uri !== statusLineUri) return ok(id, { contents: [] });
       THEN /\ pc' = "return" /\ UNCHANGED <<roots, waiting>>  \* synth: no roots lookup
       ELSE /\ IF cap /\ asked = 0 THEN Ask ELSE UNCHANGED roots  \* src: if (clientCapabilities.roots && !roots) refreshRoots();
            /\ waiting' = asked' /\ pc' = "wait"  \* src: const pending = roots;
    /\ UNCHANGED <<session, attempt, cache, output>>  \* synth: no reader action yet
Wake ==  \* src: if (pending) await pending;
    /\ pc = "wait" /\ (IF waiting = 0 THEN TRUE ELSE req[waiting] \in {"done", "failed"})  \* synth: captured promise settled
    /\ waiting' = asked  \* src: const pending = roots;
    /\ IF waiting # asked THEN UNCHANGED <<attempt, pc>>  \* src: if (pending !== roots) continue;
       ELSE LET f == IF input \in Folders THEN input ELSE workspace IN  \* src: const view = await progressIn(() => thread ?? workspace);
            /\ attempt' = [Blank EXCEPT !.epoch = asked, !.folder = f, !.allowed = fence]  \* src: const asked = rootsAsked;
            /\ pc' = IF f = "none" \/ (cap /\ fence = {}) THEN "validate" ELSE "folder"  \* src: if (folder === undefined || fenced?.length === 0) return undefined;
    /\ UNCHANGED <<session, roots, input, cache, output>>  \* synth: read only
Admit(path) == ~cap \/ path \in attempt.allowed \/ (path = "sub" /\ "A" \in attempt.allowed)  \* synth: resolved path inside a captured root
FolderCheck ==  \* src: if (!await admit(folder)) return undefined;
    /\ pc = "folder"  \* synth: no discovery before this check
    /\ IF Admit(attempt.folder)  \* src: let root = roots.get(folder);
       THEN /\ cache' = [cache EXCEPT ![attempt.folder] = IF @ = "cold" THEN "pending" ELSE @]  \* src: if (root === undefined) roots.set(folder, root = progressRoot(folder));
            /\ pc' = "lookup"  \* synth: await even a cached promise
       ELSE /\ pc' = "validate" /\ UNCHANGED cache  \* synth: denied
    /\ UNCHANGED <<session, roots, input, waiting, attempt, output>>  \* synth: retain captured folder
Lookup(failed) ==  \* src: const found = await root;
    /\ pc = "lookup"  \* synth: resolve one project promise
    /\ LET f == attempt.folder IN  \* synth: key by folder, not roots generation
       /\ cache' = [cache EXCEPT ![f] = IF @ # "pending" THEN @ ELSE IF failed THEN "failed" ELSE IF f = "sub" THEN "A" ELSE f]  \* synth: stable Git layout or rejection
       /\ attempt' = [attempt EXCEPT !.found = cache'[f]]  \* synth: rejection stays cached
       /\ pc' = IF cache'[f] = "failed" THEN "validate" ELSE "file"  \* synth: catch returns undefined
    /\ UNCHANGED <<session, roots, input, waiting, output>>  \* synth: no grants change
FileCheck ==  \* src: return await admit(progressFile(found)) ? await progressViewAt(found, longestLine) : undefined;
    /\ pc = "file" /\ pc' = IF Admit(attempt.found) THEN "view" ELSE "validate"  \* synth: file belongs to found project, not necessarily requested folder
    /\ UNCHANGED <<session, roots, input, waiting, attempt, cache, output>>  \* synth: cache stores no permission
ReadView(v) ==  \* synth: progressViewAt resolves or throws
    /\ pc = "view" /\ v \in Views /\ pc' = "validate"  \* synth: finish helper before rechecking generation
    /\ attempt' = [attempt EXCEPT !.sample = v, !.line = CASE v = "line" -> attempt.found  \* synth: project identifies its progress text
                                            [] v = "diagnostic" -> "unreadable"  \* synth: RecordUnreadable produces a defined view
                                            [] OTHER -> "neutral"]  \* synth: absent or caught exception
    /\ UNCHANGED <<session, roots, input, waiting, cache, output>>  \* synth: no view cached
Validate ==  \* src: if (asked === rootsAsked) return result;
    /\ pc = "validate"  \* src: const result = await check(fence);
    /\ pc' = IF attempt.epoch = asked THEN "return" ELSE "wait"  \* synth: retry also on denial
    /\ waiting' = asked  \* src: const pending = roots;
    /\ UNCHANGED <<session, roots, input, attempt, cache, output>>  \* synth: retain locals until next attempt
Write ==  \* src: if (response) send(response);
    /\ pc = "return" /\ pc' = "sent"  \* synth: wrappers have resumed
    /\ output' = Append(output, CASE input = "other" -> <<"empty">>  \* src: if (params?.uri !== statusLineUri) return ok(id, { contents: [] });
                                 [] input = "tool" -> <<"text", attempt.line>>  \* src: return ok(id, { content: [{ type: "text", text: statusText(await progressIn(() => workspace)) }] });
                                 [] OTHER -> <<"tree", attempt.line>>)  \* src: return ok(id, { contents: [{ uri: statusLineUri, mimeType: "application/json", text: JSON.stringify(statusTree(view)) }] });
    /\ UNCHANGED <<session, roots, input, waiting, attempt, cache>>  \* synth: writing does not recheck roots

Resume == Wake \/ FolderCheck \/ (\E b \in BOOLEAN : Lookup(b)) \/ FileCheck \/ (\E v \in Views : ReadView(v)) \/ Validate \/ Write  \* synth: handler continuations
Internal == Resume \/ (\E r \in 1..asked : Reject(r) \/ Apply(r))  \* synth: includes expiry without a client answer
Next == Internal \/ Notify \/ (\E k \in Inputs : Start(k)) \/ (\E r \in 1..asked, fs \in Lists : Receive(r, fs))  \* synth: overlap one read with client messages
        \/ (pc = "sent" /\ UNCHANGED vars)  \* synth: allow quiescence after output
Spec == Init /\ [][Next]_vars /\ WF_vars(Internal)  \* synth: timers, runnable handlers, writes and I/O progress; no client fairness
=========================================================================
