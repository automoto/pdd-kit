----------------------------- MODULE ChatLookup -----------------------------
(* One findChatPlace invocation. Claim numbers identify attempts, not unique agents.
   Each reader either supplies a promise outcome or runs findInFiles on the listed
   candidates. File sizes are lstat units, not guaranteed read lengths. An item
   stands for one decoded message or file-level miss. A named claim asks for c2.
   Parsing, enumeration, folder binding, excerpt windows, identity and reason text
   are outside this machine. No concurrent budget owner, synchronous reader throws,
   or malformed reply. Abort may race awaits; no promise must eventually settle. *)
EXTENDS Naturals, Sequences                                       \* synth: indices and ordered observations
CONSTANT Inputs                                                  \* synth: requests enumerated by the checking module
Request(p, cs, f, b) == [present |-> p, claims |-> cs, files |-> f, bytes |-> b]  \* synth: input snapshot
Direct(k) == [kind |-> k, candidates |-> <<>>]                    \* synth: reader promise boundary
ReadFiles(fs, named) == [kind |-> "search", candidates |-> fs, named |-> named]  \* synth: JSONL search with or without a call ID
Search(fs) == ReadFiles(fs, TRUE)                                \* synth: a named call
File(size, item) == [size |-> size, item |-> item]                \* synth: metadata and content supplied separately
Reply(i, k) == [claim |-> i, kind |-> k]                          \* synth: zero for no reader
CallID(x) == CASE x = "other-call" -> "c1"                       \* synth: another result's ID
               [] x \in {"no-id", "shell", "shell-quote", "command", "user", "error"} -> ""  \* synth: no output ID
               [] OTHER -> "c2"                                   \* synth: matching ID still requires output
Prints(x, named) ==                                               \* src: export function printsMarker(message: ReaderMessage, marker: string, call?: string): boolean {
    /\ x \notin {"user", "command", "error", "unread"}            \* synth: user text, command, error or no decoded message has no searchable output
    /\ (~named \/ CallID(x) = "c2")                              \* src: if (message.who !== "tool" || message.output === undefined || (call !== undefined && message.call !== call)) return false;
    /\ \/ x \in {"user", "command", "error", "mark", "no-id", "other-call", "shell"}  \* src: if (line === `Chat mark: ${marker}`) return true;
       \/ x = "link"                                             \* src: return place?.marker === marker && line === chatLink(place);

VARIABLES job, pc, i, j, first, missed, pending, answer, calls, reports, files, bytes, charges, stop   \* synth: control, locals, observations and cancellation
scan == <<j, missed, files, bytes, charges>>                       \* synth: search state
outer == <<i, first, answer, calls, reports>>                      \* synth: dispatcher state
vars == <<job, pc, outer, scan, pending, stop>>                     \* synth: complete state
n == Len(job.claims)                                              \* src: if (place.sessions.length === 0) return { unreachable: { kind: "no-agent" } };
reader == job.claims[i]                                           \* src: for (const claim of place.sessions) {
candidates == reader.candidates                                   \* synth: fixed ordered file list
file == candidates[j]                                             \* src: for (const file of files) {
Init ==                                                          \* synth: before entry, possibly already aborted
    /\ job \in Inputs /\ stop \in 0..1                          \* synth: stop = 0 until abort, then one plus attempts started
    /\ pc = "start" /\ i = 1 /\ j = 1 /\ pending = ""           \* synth: one-based cursors
    /\ first = Reply(0, "") /\ answer = Reply(0, "")             \* src: let first: ChatUnreachable | undefined;
    /\ calls = <<>> /\ reports = <<>> /\ charges = <<>>           \* synth: observations
    /\ missed = "" /\ files = job.files /\ bytes = job.bytes      \* synth: one shared budget

Finish(k) == pc' = "done" /\ answer' = Reply(0, k) /\ UNCHANGED calls  \* synth: no new invocation
Start ==                                                         \* synth: synchronous dispatch through reader invocation
    /\ pc = "start"                                              \* synth: first or next attempt
    /\ IF ~job.present THEN Finish("no-place")                   \* src: if (place === undefined) return { unreachable: { kind: "no-place" } };
       ELSE IF n = 0 THEN Finish("no-agent")                     \* src: if (place.sessions.length === 0) return { unreachable: { kind: "no-agent" } };
       ELSE IF stop # 0 THEN Finish("abort")                     \* src: context.signal?.throwIfAborted();
       ELSE /\ calls' = Append(calls, i) /\ pc' = "load"         \* src: const found = await readers[claim.agent].find(claim, place, context).catch((error: unknown): ChatFound => {
            /\ UNCHANGED answer                                  \* synth: waiting for a reader
    /\ UNCHANGED <<job, i, first, reports, scan, pending, stop>>    \* synth: unchanged locals

Supply(k) ==                                                     \* synth: result awaits the caller's continuation
    /\ pending' = k /\ pc' = "deliver"                          \* synth: rejected and fulfilled promises both return control
    /\ UNCHANGED <<j, missed>>                                   \* synth: no further scanning
Load ==                                                          \* synth: reader boundary or bound folder
    /\ pc = "load"                                               \* synth: one reader in flight
    /\ IF reader.kind # "search" THEN Supply(reader.kind)         \* synth: promise from an opaque reader
       ELSE IF candidates = <<>> THEN Supply("history-not-found") \* src: if (files.length === 0) return { unreachable: { kind: "history-not-found", agent, ...session } };
       ELSE /\ j' = 1 /\ missed' = "" /\ pc' = "scan"            \* src: let missed: "quoted" | "unread" | undefined;
            /\ UNCHANGED pending                                 \* synth: no reply yet
    /\ UNCHANGED <<job, outer, files, bytes, charges, stop>>       \* synth: begin with remaining budget

Scan ==                                                          \* synth: before each lstat
    /\ pc = "scan"                                               \* synth: searchFiles
    /\ IF j > Len(candidates)                                    \* src: return missed;
       THEN Supply(IF missed = "unread" THEN "read-refused" ELSE "marker-not-found")  \* src: return notFound(agent, claim, searched, checkedAt);
       ELSE IF stop # 0 THEN Supply("reject")                    \* src: signal?.throwIfAborted();
       ELSE IF files = 0 THEN Supply("read-refused")              \* src: if (budget.files <= 0) return { refused: "the search read as many files as it may" };
       ELSE /\ pc' = "stat" /\ UNCHANGED <<pending, j, missed>>   \* src: const size = (await lstat(file).catch(() => undefined))?.size;
    /\ UNCHANGED <<job, outer, files, bytes, charges, stop>>       \* synth: not yet charged
Stat ==                                                          \* synth: metadata arrives
    /\ pc = "stat"                                               \* synth: lstat pending
    /\ IF file.item = "gone"                                     \* src: if (size === undefined) continue;
       THEN /\ pc' = "scan" /\ j' = j + 1                       \* synth: continue without charging
            /\ UNCHANGED <<pending, files, bytes, charges>>        \* synth: no read
       ELSE IF file.size > bytes                                 \* src: if (size > budget.bytes) return { refused: `${printedPath(file)} is larger than the search may read` };
       THEN /\ Supply("read-refused") /\ UNCHANGED <<files, bytes, charges>>  \* synth: oversized
       ELSE /\ files' = files - 1                                \* src: budget.files -= 1;
            /\ bytes' = bytes - file.size                         \* src: budget.bytes -= size;
            /\ charges' = Append(charges, <<i, j>>)               \* synth: attempted read, even if it fails
            /\ pc' = "read" /\ UNCHANGED <<j, pending>>          \* src: read = await folder.read(file);
    /\ UNCHANGED <<job, outer, missed, stop>>                     \* synth: no decoder yet
Read ==                                                          \* synth: read completes
    /\ pc = "read"                                               \* synth: charged this candidate
    /\ IF file.item = "denied" THEN Supply("read-refused")       \* src: return { refused: `${printedPath(file)} is a link, or leads through one, so it isn't read` };
       ELSE IF Prints(file.item, reader.named) THEN Supply("excerpt")  \* src: else return { found: found as T };
       ELSE /\ pc' = "scan" /\ j' = j + 1 /\ UNCHANGED pending  \* src: if (read === undefined || !read.text.includes(marker)) continue;
            /\ missed' = CASE file.item = "absent" -> missed      \* synth: marker absent
                            [] file.item = "unread" -> IF missed = "" THEN "unread" ELSE missed  \* src: else if (found === "unread") missed ??= "unread";
                            [] OTHER -> "quoted"                 \* src: if (found === "quoted") missed = "quoted";
    /\ UNCHANGED <<job, outer, files, bytes, charges, stop>>       \* synth: charges stand

Deliver ==                                                       \* synth: observe promise outcome
    /\ pc = "deliver"                                            \* synth: catch or fulfillment
    /\ reports' = Append(reports, Reply(i, pending))              \* synth: raw outcome before catch
    /\ IF pending = "reject" /\ stop # 0                         \* src: if (context.signal?.aborted) throw error;
       THEN /\ pc' = "done" /\ answer' = Reply(i, "reject")      \* synth: propagate the reader error
            /\ UNCHANGED pending                                 \* synth: no next await
       ELSE /\ pc' = "resume"                                   \* synth: after catch and before await resumes
            /\ pending' = IF pending = "reject" THEN "read-refused" ELSE pending   \* src: return { unreachable: { kind: "read-refused", agent: claim.agent, ...claim.session === undefined ? {} : { session: claim.session }, reason: error instanceof Error ? error.message : String(error) } };
            /\ UNCHANGED answer                                  \* synth: not returned
    /\ UNCHANGED <<job, i, calls, first, scan, stop>>             \* synth: no further reads
Resume ==                                                        \* synth: synchronous continuation
    /\ pc = "resume"                                             \* synth: found is available
    /\ IF pending = "excerpt"                                    \* src: if ("excerpt" in found) return found;
       THEN /\ answer' = Reply(i, pending) /\ pc' = "done"        \* synth: return the excerpt
            /\ UNCHANGED <<first, i>>                             \* synth: no later reader
       ELSE /\ first' = IF first.claim = 0 THEN Reply(i, pending) ELSE first  \* src: first ??= found.unreachable;
            /\ IF i = n                                          \* src: for (const claim of place.sessions) {
               THEN /\ pc' = "done" /\ answer' = first' /\ UNCHANGED i    \* src: return { unreachable: first! };
               ELSE /\ pc' = "start" /\ i' = i + 1 /\ UNCHANGED answer   \* synth: directly re-enter guard
    /\ UNCHANGED <<job, scan, calls, reports, pending, stop>>      \* synth: shared budget survives iteration
Abort ==                                                         \* synth: external cancellation at an await
    /\ pc \in {"load", "stat", "read", "deliver", "resume"} /\ stop = 0  \* synth: no cancellation inside synchronous steps
    /\ stop' = Len(calls) + 1                                    \* synth: save dispatch count
    /\ UNCHANGED <<job, pc, outer, scan, pending>>                \* synth: no implicit result change
Next == Start \/ Load \/ Scan \/ Stat \/ Read \/ Deliver \/ Resume \/ Abort \/ (pc = "done" /\ UNCHANGED vars)  \* synth: terminal self-loop only
=============================================================================
