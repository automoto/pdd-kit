--------------------------- MODULE AgentProgress ---------------------------
(* Packages under packages/core/src/progress. Model of runAgentProgress for
   valid calls with the root, agent and session already resolved. One project,
   UTF-8, no colour or width limit. The record is the snapshot obtained by
   progressViewAt. Other readers, the previous command and scheduling can
   change which snapshot arrives. The command has no other effect here.
   One token per status line, or a tag and payload for one JSON line. Empty
   output is <<>>. No hash collisions, expiry, interrupted writes or crashes.
   The OS lock guards the hook's snapshot, comparison and replace, but not
   stdout. A read error aborts. A failed replace has no effect. Fresh
   worker slots can issue more calls after returning, without a history bound.
   before is a history variable for the observer, never read by the code. *)
EXTENDS Sequences                                                         \* synth: ordered output
CONSTANTS Workers, Sessions, Records, StatusAgents, HookAgents, Outcomes   \* synth: configuration domains
VARIABLES jobs, shown                                                     \* synth: calls in flight and the project files
vars == <<jobs, shown>>                                                   \* synth: all state

Keys == HookAgents \X Sessions                                            \* src: const shownName = (agent: HookAgent, session: string) => `${agent}-${createHash("sha256").update(session).digest("hex").slice(0, 16)}`;
StatusCalls == [kind : {"status-line"}, agent : StatusAgents,             \* src: export const statusLineAgents = ["claude", "copilot", "droid"] as const;
                session : {""}, own : {"", "original"}, io : {"ok"}]       \* synth: trimmed nonempty original or none, including failure
HookCalls == [kind : {"hook"}, agent : HookAgents,                        \* src: export const hookAgents = ["gemini", "copilot"] as const;
              session : Sessions, own : {""}, io : Outcomes]              \* synth: resolved session and external I/O outcomes

View(r) ==                                                                \* src: const record = await readProgress(root);
    CASE r = "absent" -> ""                                              \* src: if (record.plans.length === 0 && record.setup.length === 0 && record.quick === undefined) return undefined;
      [] r = "invalid" -> "warning"                                       \* src: return { root, line: `${linePrefix} · The progress record can't be read: run pdd-kit tool progress show for why`, checklist: [], groups: [] };
      [] r \in {"legacy", "link1", "link2"} -> "writingBar"               \* synth: plan.spec without chat or with either valid place
      [] r = "check" -> "checkingBar"                                     \* synth: plan.check with a valid place
      [] r \in {"quick1", "quick2"} -> "blue"                              \* synth: quick.checking with note blue and either valid place
      [] r = "green" -> "green"                                           \* synth: quick.checking with a new note
Chat(text) == CASE text = "writingBar" -> "writing"                       \* src: const line = chatLine(view.line);
                [] text = "checkingBar" -> "checking"                     \* synth: second bar removed
                [] OTHER -> text                                          \* synth: a warning or quick message has no bar
Part(text) == IF text = "" THEN <<>> ELSE <<text>>                         \* src: const shown = [theirs, ours?.line ?? ""].filter(line => line !== "");
Status(agent, old, current) ==                                            \* src: export async function statusLine(agent: StatusLineAgent, call: AgentCall): Promise<string> {
    LET lines == Part(old) \o Part(current)                               \* synth: these are the two Promise.all results in argument order
    IN IF lines = <<>> /\ agent = "droid" THEN <<"idle">> ELSE lines      \* src: if (shown.length === 0 && agent === "droid") shown.push(progressLine(emptyRecord(), {}, width, style));
Hook(agent, text) ==                                                      \* src: export async function progressHook(agent: HookAgent, call: AgentCall): Promise<string> {
    IF agent = "gemini"                                                   \* synth: distinguish the JSON shapes
    THEN IF text = "" THEN <<"{}">> ELSE <<"systemMessage", text>>         \* src: if (agent === "gemini") return `${JSON.stringify(line === undefined ? {} : { systemMessage: line })}\n`;
    ELSE IF text = "" THEN <<>> ELSE <<"progress", text>>                  \* src: return line === undefined ? "" : `${JSON.stringify({ type: "progress", message: line })}\n`;

Init ==                                                                   \* synth: start in a fresh project
    /\ jobs = [i \in Workers |-> [pc |-> "idle"]]                         \* synth: no commands running
    /\ shown = [k \in Keys |-> ""]                                        \* synth: no files in shown
Begin(i, c) ==                                                            \* src: const call = { input: await readAgentInput(stdin), env: process.env, cwd: process.cwd(), signal };
    /\ jobs[i].pc \in {"idle", "done"}                                    \* synth: the caller starts another command
    /\ jobs' = [jobs EXCEPT ![i] = [pc |-> "view", call |-> c,             \* src: const printed = kind === "status-line" ? await statusLine(agent as StatusLineAgent, call) : await progressHook(agent as HookAgent, call);
             before |-> shown, record |-> "", line |-> "", out |-> <<>>,   \* synth: capture the files and clear per-call observations
             prior |-> "", stored |-> FALSE]]                             \* synth: no lookup or write yet
    /\ UNCHANGED shown                                                    \* synth: dispatch only
Held == {w \in Workers : jobs[w].pc \in {"read", "write"}}                \* synth: after acquisition until the callback settles
Load(i, r) ==                                                             \* src: const view = await progressViewAt(root);
    /\ jobs[i].pc = "view"                                                \* synth: resolve the view and original command if any
    /\ (jobs[i].call.kind = "status-line" \/ r = "absent" \/ Held = {})     \* src: return await holdingProgressLock(files, root, async () => {
    /\ LET c == jobs[i].call IN                                           \* synth: both paths use this snapshot
       IF c.kind = "status-line"                                          \* synth: runAgentProgress dispatch
       THEN jobs' = [jobs EXCEPT ![i].record = r, ![i].pc = "done",        \* synth: io.out appends a nonempty result and the CLI returns 0
                         ![i].out = Status(c.agent, c.own, View(r))]       \* src: return shown.map(line => `${line}\n`).join("");
       ELSE jobs' = [jobs EXCEPT ![i].before = shown, ![i].record = r,     \* synth: observe memory as the lock is acquired
                  ![i].line = Chat(View(r)),                               \* src: const line = chatLine(view.line);
                  ![i].pc = IF View(r) = "" THEN "emit" ELSE "read"]       \* src: if (view === undefined) return undefined;
    /\ UNCHANGED shown                                                    \* synth: the view reads no shown file
Read(i, j, k) ==                                                          \* src: const shown = await files.read(join(stateFolder(root), "shown", name));
    /\ j.pc = "read"                                                      \* synth: this worker holds the lock
    /\ IF j.call.io = "readError"                                        \* synth: a failed read is not an absent file
       THEN jobs' = [jobs EXCEPT ![i].pc = "emit"]                       \* src: const line = await changedLine(agent, session, folder).catch(() => undefined);
       ELSE jobs' = [jobs EXCEPT ![i].prior = shown[k],                   \* synth: compare under the lock, release for a repeat
                 ![i].pc = IF shown[k] = j.line THEN "emit" ELSE "write"]  \* src: if (shown?.text === line) return undefined;
    /\ UNCHANGED shown                                                    \* synth: a separate await precedes the replace
Write(i, j, k) ==                                                         \* src: return await writeState(root, join("shown", name), line);
    /\ j.pc = "write"                                                     \* synth: remember runs after the comparison
    /\ LET ok == j.call.io # "writeError" IN                              \* synth: unsuccessful remember or exception before replace
       /\ shown' = IF ok THEN [shown EXCEPT ![k] = j.line] ELSE shown     \* src: await files.replace(join(stateFolder(root), name), Buffer.from(text));
       /\ jobs' = [jobs EXCEPT ![i].stored = ok, ![i].pc = "emit"]         \* src: return await remember(files, root, name, line) ? line : undefined;
Emit(i, j) ==                                                             \* src: const line = await changedLine(agent, session, folder).catch(() => undefined);
    /\ j.pc = "emit"                                                      \* synth: changedLine has settled
    /\ jobs' = [jobs EXCEPT ![i].pc = "done",                             \* src: if (printed !== "") io.out(printed);
          ![i].out = Hook(j.call.agent, IF j.stored THEN j.line ELSE "")]  \* synth: a skipped or failed save gives no payload
    /\ UNCHANGED shown                                                    \* synth: output has no effect on storage
Step(i) ==                                                                \* synth: one enabled operation per worker
    LET j == jobs[i] IN                                                   \* synth: worker's private fields
    \/ \E c \in StatusCalls \cup HookCalls : Begin(i, c)                   \* synth: a valid call
    \/ \E r \in Records : Load(i, r)                                       \* synth: the record can change before each view
    \/ /\ j.pc \in {"read", "write", "emit"}                               \* synth: a hook already started
       /\ LET k == <<j.call.agent, j.call.session>> IN                    \* src: const name = shownName(agent, session);
          Read(i, j, k) \/ Write(i, j, k) \/ Emit(i, j)                    \* synth: release before output, not before replace
Next == \E i \in Workers : Step(i)                                        \* synth: interleave workers
Spec == Init /\ [][Next]_vars                                             \* synth: stuttering, no fairness
=============================================================================
