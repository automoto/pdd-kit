Status: draft

# `findChatPlace` Specification

| Author(s) | Tags |
| --- | --- |
| Disa Mhembere (design) | `progress`, `chat`, `readers`, `TLA+` |

# Summary

- **What it does:** Lookup tries the listed sessions in order and returns an excerpt, a reason, or an error when cancelled.
- **Entrypoints:**
  - `findChatPlace`: Lookup tries the listed sessions in order and returns an excerpt, a reason, or an error when cancelled.

[Module](__plan__.md) · [Research](../../../../../research/packages/core/progress/chat-find/find-chat-place.md) · [Proof strategy](../../../../../research/packages/core/progress/chat-find/find-chat-place.md#proof-strategy) · [Source](../../../../../packages/core/src/progress/chat-find.ts)

[PDD Kit: show where verification stands, in every agent's terminal](../../../../../research/packages/core/progress/verification-progress.md) · [PDD Kit: open the chat behind each step and decision from /pdd-status](../../../../../research/packages/core/progress/status-chat-links.md) · [Chat sources by agent](../../../../../research/packages/core/progress/agent-observations.md) · [ChatLookup correspondence](../../../../../research/packages/core/progress/chat-find/lookup-order-model.md)

**Conditions and security:** Use ordered session claims. Do not accept a marker merely because it appears in a user message.

## Decisions

### Intent review

**Matches my intent.** The maintainer confirmed the following scope for [#648](https://github.com/githubnext/pdd-kit/pull/648).

Accept a complete marker only in actual tool output. When the link names a call, require the same ID in that output. Continue searching if the evidence is missing.

### Limits

Try claims in order and report the first failure when none succeeds. Cancellation stops new attempts but need not discard a pending success. The model assumes readers classify the source data correctly.

# Entrypoints

## 1. [`findChatPlace`](https://github.com/githubnext/pdd-kit/blob/3cffeb1dedfe1562598e62233df096c96ce3ff60/packages/core/src/progress/chat-find.ts#L46-L60)

- **Description:** Lookup tries the listed sessions in order and returns an excerpt, a reason, or an error when cancelled.

### Formal Model

<details>
<summary>Formal model</summary>

[`ChatLookupSpec.tla:1-71`](https://github.com/githubnext/pdd-kit/blob/3cffeb1dedfe1562598e62233df096c96ce3ff60/models/tla/ChatLookup/ChatLookupSpec.tla#L1-L71)

```tla
--------------------------- MODULE ChatLookupSpec ---------------------------
EXTENDS Naturals, Sequences
VARIABLES job, pc, answer, calls, reports, stop, charges, files, bytes

Attempts == Len(calls)
Count == Len(job.claims)
Wins == {k \in DOMAIN reports : reports[k].kind = "excerpt"}

\* In the checked model, readers start in claim order and no reader starts after cancellation or an excerpt.
Ordered ==
    /\ Attempts <= Count
    /\ Attempts \in Len(reports)..(Len(reports) + 1)
    /\ calls = [k \in 1..Attempts |-> k]
    /\ \A k \in DOMAIN reports : reports[k].claim = calls[k]
    /\ Wins \subseteq {Attempts}
    /\ stop # 0 => Attempts = stop - 1

\* On normal return, the model distinguishes missing places from empty lists and returns the first excerpt or the first failure, counting rejected promises as refusals.
Selection ==
    pc = "done" /\ answer.kind \notin {"abort", "reject"} =>
        /\ Len(reports) = Attempts
        /\ CASE ~job.present -> Attempts = 0 /\ answer.kind = "no-place"
             [] job.present /\ Count = 0 -> Attempts = 0 /\ answer.kind = "no-agent"
             [] Wins # {} -> answer = reports[Attempts] /\ answer.kind = "excerpt"
             [] OTHER -> /\ Attempts = Count /\ answer.claim = 1
                         /\ answer.kind = IF reports[1].kind = "reject" THEN "read-refused" ELSE reports[1].kind

\* The model throws only for cancellation before a remaining claim or a reader rejection observed during cancellation.
Exceptions ==
    pc = "done" /\ answer.kind \in {"abort", "reject"} =>
        /\ stop # 0 /\ Wins = {} /\ job.present
        /\ IF answer.kind = "abort" THEN Attempts < Count
           ELSE Attempts > 0 /\ reports[Attempts] = answer /\ answer.kind = "reject"

At(pos) == job.claims[pos[1]].candidates[pos[2]]
RECURSIVE Cost(_)
Cost(ps) == IF ps = <<>> THEN 0 ELSE At(Head(ps)).size + Cost(Tail(ps))
Earlier(a, b) == a[1] < b[1] \/ (a[1] = b[1] /\ a[2] < b[2])

\* Model file searches share one budget and charge each attempted read once in order, including failed reads, without overspending reported sizes.
Accounting ==
    /\ files + Len(charges) = job.files /\ bytes + Cost(charges) = job.bytes
    /\ files >= 0 /\ bytes >= 0
    /\ \A k \in DOMAIN charges :
        /\ charges[k][1] <= Attempts /\ At(charges[k]).item # "gone"
        /\ k > 1 => Earlier(charges[k-1], charges[k])

Blocked(q, j) ==
    LET prior == SelectSeq(charges, LAMBDA pos : Earlier(pos, <<q, j>>))
        f == At(<<q, j>>)
    IN Len(prior) = job.files \/ (f.item # "gone" /\ Cost(prior) + f.size > job.bytes)

SearchResult(q) ==
    LET fs == job.claims[q].candidates
        accepted == IF job.claims[q].named THEN {"mark", "link"} ELSE {"mark", "link", "no-id", "other-call", "shell"}
        hits == {j \in DOMAIN fs : fs[j].item \in accepted}
        stops == hits \cup {j \in DOMAIN fs : Blocked(q, j) \/ fs[j].item = "denied"}
        last == IF stops = {} THEN Len(fs) ELSE CHOOSE j \in stops : \A t \in stops : j <= t
        seen == {fs[j].item : j \in DOMAIN fs}
        result == CASE fs = <<>> -> "history-not-found"
                    [] stops # {} -> IF last \in hits /\ ~Blocked(q, last) THEN "excerpt" ELSE "read-refused"
                    [] OTHER -> IF "unread" \in seen /\ seen \subseteq {"gone", "absent", "unread"}
                                THEN "read-refused" ELSE "marker-not-found"
    IN /\ reports[q].kind = result
       /\ \A j \in DOMAIN fs : (\E k \in DOMAIN charges : charges[k] = <<q,j>>) <=>
                               (j <= last /\ fs[j].item # "gone" /\ ~Blocked(q, j))

\* Without cancellation, the model searches until a complete marker in tool output, refusal or exhaustion; a named call requires the same output ID.
FileSearch ==
    stop = 0 => \A q \in DOMAIN reports : job.claims[q].kind = "search" => SearchResult(q)
=============================================================================
```

[`ChatLookup.tla:1-117`](https://github.com/githubnext/pdd-kit/blob/d869e4cd07da44fee252f9c02de158a4bbbd2dec/models/tla/ChatLookup/ChatLookup.tla#L1-L117)

```tla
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
```

[`MCChatLookup.tla:1-21`](https://github.com/githubnext/pdd-kit/blob/d869e4cd07da44fee252f9c02de158a4bbbd2dec/models/tla/ChatLookup/MCChatLookup.tla#L1-L21)

```tla
--------------------------- MODULE MCChatLookup ---------------------------
EXTENDS ChatLookup

DirectReplies == {Direct(k) : k \in {"history-not-found", "marker-not-found", "online", "read-refused", "excerpt", "reject"}}
Items == {"gone", "absent", "denied", "unread", "user", "inline", "other-call", "mark", "link", "command", "prefix", "no-id",
          "shell", "shell-quote", "error", "link-prefix", "quoted-link", "output-label", "invalid-reference", "wrong-label"}
One(x) == Search(<<File(1, x)>>)
Cases ==
    {Request(FALSE, <<>>, 0, 0), Request(TRUE, <<Search(<<>>)>>, 0, 0)}
    \cup UNION {{Request(TRUE, cs, 0, 0) : cs \in [1..d -> DirectReplies]} : d \in 0..3}
    \cup {Request(TRUE, <<ReadFiles(<<File(1, x)>>, named), One(y)>>, f, b) : x, y \in Items, named \in BOOLEAN, f, b \in 0..2}
    \cup {Request(TRUE, <<ReadFiles(<<File(1, x), File(2, y)>>, named), Direct("online")>>, f, b) :
                x, y \in Items, named \in BOOLEAN, f \in 1..2, b \in 1..3}

Intent == INSTANCE ChatLookupSpec
Ordered == Intent!Ordered
Selection == Intent!Selection
Exceptions == Intent!Exceptions
Accounting == Intent!Accounting
FileSearch == Intent!FileSearch
=============================================================================
```

[`MCChatLookup.cfg:1-5`](https://github.com/githubnext/pdd-kit/blob/3cffeb1dedfe1562598e62233df096c96ce3ff60/models/tla/ChatLookup/MCChatLookup.cfg#L1-L5)

```tla
CONSTANT Inputs <- Cases
INIT Init
NEXT Next
INVARIANTS Ordered Selection Exceptions Accounting FileSearch
CHECK_DEADLOCK TRUE
```

</details>

### Invariants

<details>
<summary>In the checked model, readers start in claim order and no reader starts after cancellation or an excerpt.</summary>

```mermaid
flowchart LR
    A["Claim 1"] --> B["Excerpt"] --> C["Return without calling reader 2"]
```

**Caption:** An excerpt from reader 1 ends the search. Reader 2 never starts.

**Formal models**

[`ChatLookupSpec.tla:1-71`](https://github.com/githubnext/pdd-kit/blob/3cffeb1dedfe1562598e62233df096c96ce3ff60/models/tla/ChatLookup/ChatLookupSpec.tla#L1-L71)

```tla
--------------------------- MODULE ChatLookupSpec ---------------------------
EXTENDS Naturals, Sequences
VARIABLES job, pc, answer, calls, reports, stop, charges, files, bytes

Attempts == Len(calls)
Count == Len(job.claims)
Wins == {k \in DOMAIN reports : reports[k].kind = "excerpt"}

\* In the checked model, readers start in claim order and no reader starts after cancellation or an excerpt.
Ordered ==
    /\ Attempts <= Count
    /\ Attempts \in Len(reports)..(Len(reports) + 1)
    /\ calls = [k \in 1..Attempts |-> k]
    /\ \A k \in DOMAIN reports : reports[k].claim = calls[k]
    /\ Wins \subseteq {Attempts}
    /\ stop # 0 => Attempts = stop - 1

Selection ==
    pc = "done" /\ answer.kind \notin {"abort", "reject"} =>
        /\ Len(reports) = Attempts
        /\ CASE ~job.present -> Attempts = 0 /\ answer.kind = "no-place"
             [] job.present /\ Count = 0 -> Attempts = 0 /\ answer.kind = "no-agent"
             [] Wins # {} -> answer = reports[Attempts] /\ answer.kind = "excerpt"
             [] OTHER -> /\ Attempts = Count /\ answer.claim = 1
                         /\ answer.kind = IF reports[1].kind = "reject" THEN "read-refused" ELSE reports[1].kind

Exceptions ==
    pc = "done" /\ answer.kind \in {"abort", "reject"} =>
        /\ stop # 0 /\ Wins = {} /\ job.present
        /\ IF answer.kind = "abort" THEN Attempts < Count
           ELSE Attempts > 0 /\ reports[Attempts] = answer /\ answer.kind = "reject"

At(pos) == job.claims[pos[1]].candidates[pos[2]]
RECURSIVE Cost(_)
Cost(ps) == IF ps = <<>> THEN 0 ELSE At(Head(ps)).size + Cost(Tail(ps))
Earlier(a, b) == a[1] < b[1] \/ (a[1] = b[1] /\ a[2] < b[2])

Accounting ==
    /\ files + Len(charges) = job.files /\ bytes + Cost(charges) = job.bytes
    /\ files >= 0 /\ bytes >= 0
    /\ \A k \in DOMAIN charges :
        /\ charges[k][1] <= Attempts /\ At(charges[k]).item # "gone"
        /\ k > 1 => Earlier(charges[k-1], charges[k])

Blocked(q, j) ==
    LET prior == SelectSeq(charges, LAMBDA pos : Earlier(pos, <<q, j>>))
        f == At(<<q, j>>)
    IN Len(prior) = job.files \/ (f.item # "gone" /\ Cost(prior) + f.size > job.bytes)

SearchResult(q) ==
    LET fs == job.claims[q].candidates
        accepted == IF job.claims[q].named THEN {"mark", "link"} ELSE {"mark", "link", "no-id", "other-call", "shell"}
        hits == {j \in DOMAIN fs : fs[j].item \in accepted}
        stops == hits \cup {j \in DOMAIN fs : Blocked(q, j) \/ fs[j].item = "denied"}
        last == IF stops = {} THEN Len(fs) ELSE CHOOSE j \in stops : \A t \in stops : j <= t
        seen == {fs[j].item : j \in DOMAIN fs}
        result == CASE fs = <<>> -> "history-not-found"
                    [] stops # {} -> IF last \in hits /\ ~Blocked(q, last) THEN "excerpt" ELSE "read-refused"
                    [] OTHER -> IF "unread" \in seen /\ seen \subseteq {"gone", "absent", "unread"}
                                THEN "read-refused" ELSE "marker-not-found"
    IN /\ reports[q].kind = result
       /\ \A j \in DOMAIN fs : (\E k \in DOMAIN charges : charges[k] = <<q,j>>) <=>
                               (j <= last /\ fs[j].item # "gone" /\ ~Blocked(q, j))

FileSearch ==
    stop = 0 => \A q \in DOMAIN reports : job.claims[q].kind = "search" => SearchResult(q)
=============================================================================
```

[`ChatLookup.tla:1-117`](https://github.com/githubnext/pdd-kit/blob/d869e4cd07da44fee252f9c02de158a4bbbd2dec/models/tla/ChatLookup/ChatLookup.tla#L1-L117)

```tla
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
```

[`MCChatLookup.tla:1-21`](https://github.com/githubnext/pdd-kit/blob/d869e4cd07da44fee252f9c02de158a4bbbd2dec/models/tla/ChatLookup/MCChatLookup.tla#L1-L21)

```tla
--------------------------- MODULE MCChatLookup ---------------------------
EXTENDS ChatLookup

DirectReplies == {Direct(k) : k \in {"history-not-found", "marker-not-found", "online", "read-refused", "excerpt", "reject"}}
Items == {"gone", "absent", "denied", "unread", "user", "inline", "other-call", "mark", "link", "command", "prefix", "no-id",
          "shell", "shell-quote", "error", "link-prefix", "quoted-link", "output-label", "invalid-reference", "wrong-label"}
One(x) == Search(<<File(1, x)>>)
Cases ==
    {Request(FALSE, <<>>, 0, 0), Request(TRUE, <<Search(<<>>)>>, 0, 0)}
    \cup UNION {{Request(TRUE, cs, 0, 0) : cs \in [1..d -> DirectReplies]} : d \in 0..3}
    \cup {Request(TRUE, <<ReadFiles(<<File(1, x)>>, named), One(y)>>, f, b) : x, y \in Items, named \in BOOLEAN, f, b \in 0..2}
    \cup {Request(TRUE, <<ReadFiles(<<File(1, x), File(2, y)>>, named), Direct("online")>>, f, b) :
                x, y \in Items, named \in BOOLEAN, f \in 1..2, b \in 1..3}

Intent == INSTANCE ChatLookupSpec
Ordered == Intent!Ordered
Selection == Intent!Selection
Exceptions == Intent!Exceptions
Accounting == Intent!Accounting
FileSearch == Intent!FileSearch
=============================================================================
```

[`MCChatLookup.cfg:1-5`](https://github.com/githubnext/pdd-kit/blob/3cffeb1dedfe1562598e62233df096c96ce3ff60/models/tla/ChatLookup/MCChatLookup.cfg#L1-L5)

```tla
CONSTANT Inputs <- Cases
INIT Init
NEXT Next
INVARIANTS Ordered Selection Exceptions Accounting FileSearch
CHECK_DEADLOCK TRUE
```

**Tests**

<details>
<summary>Scenario: An excerpt ends the search</summary>

```gherkin
@test @checked @spot_lookup_first
Scenario: An excerpt ends the search
  Given an excerpt reader followed by an online reader
  When the first reader returns without cancellation
  Then only claim 1 runs and its excerpt wins
```

</details>

<details>
<summary>Scenario: A call after an initial cancellation breaks the rule</summary>

```gherkin
@test @checked @NoDispatchAfterStop
Scenario: A call after an initial cancellation breaks the rule
  Given cancellation before claim 1
  When a proposed history starts reader 1
  Then the order rule rejects that history
```

</details>

<details>
<summary>Scenario: Synthetic lookup traces agree with the model</summary>

```gherkin
@differential @passed
Scenario: Synthetic lookup traces agree with the model
  Given 100 generated traces with seed 648 and 32 fixed examples
  When TLC replays the observed claim and reply sequences
  Then all 132 traces reach a matching result and remaining budget
```

</details>

</details>

<details>
<summary>On normal return, the model distinguishes missing places from empty lists and returns the first excerpt or the first failure, counting rejected promises as refusals.</summary>

```mermaid
flowchart LR
    P["Pi: quote only"] --> A["Amp: online"] --> F["Pi: marker not found"]
```

**Caption:** The first failure wins here, even though the design ranks an online chat first.

**Formal models**

[`ChatLookupSpec.tla:1-71`](https://github.com/githubnext/pdd-kit/blob/3cffeb1dedfe1562598e62233df096c96ce3ff60/models/tla/ChatLookup/ChatLookupSpec.tla#L1-L71)

```tla
--------------------------- MODULE ChatLookupSpec ---------------------------
EXTENDS Naturals, Sequences
VARIABLES job, pc, answer, calls, reports, stop, charges, files, bytes

Attempts == Len(calls)
Count == Len(job.claims)
Wins == {k \in DOMAIN reports : reports[k].kind = "excerpt"}

Ordered ==
    /\ Attempts <= Count
    /\ Attempts \in Len(reports)..(Len(reports) + 1)
    /\ calls = [k \in 1..Attempts |-> k]
    /\ \A k \in DOMAIN reports : reports[k].claim = calls[k]
    /\ Wins \subseteq {Attempts}
    /\ stop # 0 => Attempts = stop - 1

\* On normal return, the model distinguishes missing places from empty lists and returns the first excerpt or the first failure, counting rejected promises as refusals.
Selection ==
    pc = "done" /\ answer.kind \notin {"abort", "reject"} =>
        /\ Len(reports) = Attempts
        /\ CASE ~job.present -> Attempts = 0 /\ answer.kind = "no-place"
             [] job.present /\ Count = 0 -> Attempts = 0 /\ answer.kind = "no-agent"
             [] Wins # {} -> answer = reports[Attempts] /\ answer.kind = "excerpt"
             [] OTHER -> /\ Attempts = Count /\ answer.claim = 1
                         /\ answer.kind = IF reports[1].kind = "reject" THEN "read-refused" ELSE reports[1].kind

Exceptions ==
    pc = "done" /\ answer.kind \in {"abort", "reject"} =>
        /\ stop # 0 /\ Wins = {} /\ job.present
        /\ IF answer.kind = "abort" THEN Attempts < Count
           ELSE Attempts > 0 /\ reports[Attempts] = answer /\ answer.kind = "reject"

At(pos) == job.claims[pos[1]].candidates[pos[2]]
RECURSIVE Cost(_)
Cost(ps) == IF ps = <<>> THEN 0 ELSE At(Head(ps)).size + Cost(Tail(ps))
Earlier(a, b) == a[1] < b[1] \/ (a[1] = b[1] /\ a[2] < b[2])

Accounting ==
    /\ files + Len(charges) = job.files /\ bytes + Cost(charges) = job.bytes
    /\ files >= 0 /\ bytes >= 0
    /\ \A k \in DOMAIN charges :
        /\ charges[k][1] <= Attempts /\ At(charges[k]).item # "gone"
        /\ k > 1 => Earlier(charges[k-1], charges[k])

Blocked(q, j) ==
    LET prior == SelectSeq(charges, LAMBDA pos : Earlier(pos, <<q, j>>))
        f == At(<<q, j>>)
    IN Len(prior) = job.files \/ (f.item # "gone" /\ Cost(prior) + f.size > job.bytes)

SearchResult(q) ==
    LET fs == job.claims[q].candidates
        accepted == IF job.claims[q].named THEN {"mark", "link"} ELSE {"mark", "link", "no-id", "other-call", "shell"}
        hits == {j \in DOMAIN fs : fs[j].item \in accepted}
        stops == hits \cup {j \in DOMAIN fs : Blocked(q, j) \/ fs[j].item = "denied"}
        last == IF stops = {} THEN Len(fs) ELSE CHOOSE j \in stops : \A t \in stops : j <= t
        seen == {fs[j].item : j \in DOMAIN fs}
        result == CASE fs = <<>> -> "history-not-found"
                    [] stops # {} -> IF last \in hits /\ ~Blocked(q, last) THEN "excerpt" ELSE "read-refused"
                    [] OTHER -> IF "unread" \in seen /\ seen \subseteq {"gone", "absent", "unread"}
                                THEN "read-refused" ELSE "marker-not-found"
    IN /\ reports[q].kind = result
       /\ \A j \in DOMAIN fs : (\E k \in DOMAIN charges : charges[k] = <<q,j>>) <=>
                               (j <= last /\ fs[j].item # "gone" /\ ~Blocked(q, j))

FileSearch ==
    stop = 0 => \A q \in DOMAIN reports : job.claims[q].kind = "search" => SearchResult(q)
=============================================================================
```

[`ChatLookup.tla:1-117`](https://github.com/githubnext/pdd-kit/blob/d869e4cd07da44fee252f9c02de158a4bbbd2dec/models/tla/ChatLookup/ChatLookup.tla#L1-L117)

```tla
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
```

[`MCChatLookup.tla:1-21`](https://github.com/githubnext/pdd-kit/blob/d869e4cd07da44fee252f9c02de158a4bbbd2dec/models/tla/ChatLookup/MCChatLookup.tla#L1-L21)

```tla
--------------------------- MODULE MCChatLookup ---------------------------
EXTENDS ChatLookup

DirectReplies == {Direct(k) : k \in {"history-not-found", "marker-not-found", "online", "read-refused", "excerpt", "reject"}}
Items == {"gone", "absent", "denied", "unread", "user", "inline", "other-call", "mark", "link", "command", "prefix", "no-id",
          "shell", "shell-quote", "error", "link-prefix", "quoted-link", "output-label", "invalid-reference", "wrong-label"}
One(x) == Search(<<File(1, x)>>)
Cases ==
    {Request(FALSE, <<>>, 0, 0), Request(TRUE, <<Search(<<>>)>>, 0, 0)}
    \cup UNION {{Request(TRUE, cs, 0, 0) : cs \in [1..d -> DirectReplies]} : d \in 0..3}
    \cup {Request(TRUE, <<ReadFiles(<<File(1, x)>>, named), One(y)>>, f, b) : x, y \in Items, named \in BOOLEAN, f, b \in 0..2}
    \cup {Request(TRUE, <<ReadFiles(<<File(1, x), File(2, y)>>, named), Direct("online")>>, f, b) :
                x, y \in Items, named \in BOOLEAN, f \in 1..2, b \in 1..3}

Intent == INSTANCE ChatLookupSpec
Ordered == Intent!Ordered
Selection == Intent!Selection
Exceptions == Intent!Exceptions
Accounting == Intent!Accounting
FileSearch == Intent!FileSearch
=============================================================================
```

[`MCChatLookup.cfg:1-5`](https://github.com/githubnext/pdd-kit/blob/3cffeb1dedfe1562598e62233df096c96ce3ff60/models/tla/ChatLookup/MCChatLookup.cfg#L1-L5)

```tla
CONSTANT Inputs <- Cases
INIT Init
NEXT Next
INVARIANTS Ordered Selection Exceptions Accounting FileSearch
CHECK_DEADLOCK TRUE
```

**Tests**

<details>
<summary>Scenario: The first miss survives a later online answer</summary>

```gherkin
@test @checked @spot_lookup_priority
Scenario: The first miss survives a later online answer
  Given one file containing a user quote and a second online claim
  When both readers finish without cancellation
  Then lookup returns marker-not-found for claim 1
```

</details>

<details>
<summary>Scenario: Online does not always take priority</summary>

```gherkin
@test @refuted @refuted_lookup_rank
Scenario: Online does not always take priority
  Given the quote precedes the online claim
  When a proposed rule demands online for claim 2
  Then TLC finds marker-not-found for claim 1 instead
```

</details>

<details>
<summary>Scenario: A rejected promise counts as a refusal</summary>

```gherkin
@test @checked @spot_lookup_rejected
Scenario: A rejected promise counts as a refusal
  Given claim 1 rejects and claim 2 reports online
  When the search completes without cancellation
  Then lookup reports read-refused for claim 1
```

</details>

<details>
<summary>Scenario: Pi and Amp exchange places</summary>

```gherkin
@integration @passed
Scenario: Pi and Amp exchange places
  Given session S contains a user quote and Amp thread T is online
  When the same two claims run in both orders
  Then Pi first gives marker-not-found for S and Amp first gives online for T
```

</details>

<details>
<summary>Scenario: Missing place and empty claims are different</summary>

```gherkin
@differential @passed
Scenario: Missing place and empty claims are different
  Given one absent place and one place with zero claims
  When the two synthetic edge cases run
  Then the former gives no-place and the latter no-agent
```

</details>

<details>
<summary>Scenario: Atomic outside its host starts no export</summary>

```gherkin
@integration @passed
Scenario: Atomic outside its host starts no export
  Given session a1 and a fake Atomic program first on the program path
  When the core reader searches outside Atomic
  Then it refuses without starting the program and the preview names atomic --session a1
```

</details>

<details>
<summary>Scenario: A host can supply the Atomic result</summary>

```gherkin
@differential @passed
Scenario: A host can supply the Atomic result
  Given a synthetic host supplies a tool result from call c2 in session s2
  When the first reader rejects and the host returns that result
  Then the second claim supplies the excerpt
```

</details>

</details>

<details>
<summary>The model throws only for cancellation before a remaining claim or a reader rejection observed during cancellation.</summary>

```mermaid
flowchart LR
    A["Cancel"] --> B["Before first claim: throw"]
    A --> C["Pending reader returns an excerpt: keep it"]
```

**Caption:** Cancellation before the first claim stops it. A reader already running can still return its excerpt.

**Formal models**

[`ChatLookupSpec.tla:1-71`](https://github.com/githubnext/pdd-kit/blob/3cffeb1dedfe1562598e62233df096c96ce3ff60/models/tla/ChatLookup/ChatLookupSpec.tla#L1-L71)

```tla
--------------------------- MODULE ChatLookupSpec ---------------------------
EXTENDS Naturals, Sequences
VARIABLES job, pc, answer, calls, reports, stop, charges, files, bytes

Attempts == Len(calls)
Count == Len(job.claims)
Wins == {k \in DOMAIN reports : reports[k].kind = "excerpt"}

Ordered ==
    /\ Attempts <= Count
    /\ Attempts \in Len(reports)..(Len(reports) + 1)
    /\ calls = [k \in 1..Attempts |-> k]
    /\ \A k \in DOMAIN reports : reports[k].claim = calls[k]
    /\ Wins \subseteq {Attempts}
    /\ stop # 0 => Attempts = stop - 1

Selection ==
    pc = "done" /\ answer.kind \notin {"abort", "reject"} =>
        /\ Len(reports) = Attempts
        /\ CASE ~job.present -> Attempts = 0 /\ answer.kind = "no-place"
             [] job.present /\ Count = 0 -> Attempts = 0 /\ answer.kind = "no-agent"
             [] Wins # {} -> answer = reports[Attempts] /\ answer.kind = "excerpt"
             [] OTHER -> /\ Attempts = Count /\ answer.claim = 1
                         /\ answer.kind = IF reports[1].kind = "reject" THEN "read-refused" ELSE reports[1].kind

\* The model throws only for cancellation before a remaining claim or a reader rejection observed during cancellation.
Exceptions ==
    pc = "done" /\ answer.kind \in {"abort", "reject"} =>
        /\ stop # 0 /\ Wins = {} /\ job.present
        /\ IF answer.kind = "abort" THEN Attempts < Count
           ELSE Attempts > 0 /\ reports[Attempts] = answer /\ answer.kind = "reject"

At(pos) == job.claims[pos[1]].candidates[pos[2]]
RECURSIVE Cost(_)
Cost(ps) == IF ps = <<>> THEN 0 ELSE At(Head(ps)).size + Cost(Tail(ps))
Earlier(a, b) == a[1] < b[1] \/ (a[1] = b[1] /\ a[2] < b[2])

Accounting ==
    /\ files + Len(charges) = job.files /\ bytes + Cost(charges) = job.bytes
    /\ files >= 0 /\ bytes >= 0
    /\ \A k \in DOMAIN charges :
        /\ charges[k][1] <= Attempts /\ At(charges[k]).item # "gone"
        /\ k > 1 => Earlier(charges[k-1], charges[k])

Blocked(q, j) ==
    LET prior == SelectSeq(charges, LAMBDA pos : Earlier(pos, <<q, j>>))
        f == At(<<q, j>>)
    IN Len(prior) = job.files \/ (f.item # "gone" /\ Cost(prior) + f.size > job.bytes)

SearchResult(q) ==
    LET fs == job.claims[q].candidates
        accepted == IF job.claims[q].named THEN {"mark", "link"} ELSE {"mark", "link", "no-id", "other-call", "shell"}
        hits == {j \in DOMAIN fs : fs[j].item \in accepted}
        stops == hits \cup {j \in DOMAIN fs : Blocked(q, j) \/ fs[j].item = "denied"}
        last == IF stops = {} THEN Len(fs) ELSE CHOOSE j \in stops : \A t \in stops : j <= t
        seen == {fs[j].item : j \in DOMAIN fs}
        result == CASE fs = <<>> -> "history-not-found"
                    [] stops # {} -> IF last \in hits /\ ~Blocked(q, last) THEN "excerpt" ELSE "read-refused"
                    [] OTHER -> IF "unread" \in seen /\ seen \subseteq {"gone", "absent", "unread"}
                                THEN "read-refused" ELSE "marker-not-found"
    IN /\ reports[q].kind = result
       /\ \A j \in DOMAIN fs : (\E k \in DOMAIN charges : charges[k] = <<q,j>>) <=>
                               (j <= last /\ fs[j].item # "gone" /\ ~Blocked(q, j))

FileSearch ==
    stop = 0 => \A q \in DOMAIN reports : job.claims[q].kind = "search" => SearchResult(q)
=============================================================================
```

[`ChatLookup.tla:1-117`](https://github.com/githubnext/pdd-kit/blob/d869e4cd07da44fee252f9c02de158a4bbbd2dec/models/tla/ChatLookup/ChatLookup.tla#L1-L117)

```tla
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
```

[`MCChatLookup.tla:1-21`](https://github.com/githubnext/pdd-kit/blob/d869e4cd07da44fee252f9c02de158a4bbbd2dec/models/tla/ChatLookup/MCChatLookup.tla#L1-L21)

```tla
--------------------------- MODULE MCChatLookup ---------------------------
EXTENDS ChatLookup

DirectReplies == {Direct(k) : k \in {"history-not-found", "marker-not-found", "online", "read-refused", "excerpt", "reject"}}
Items == {"gone", "absent", "denied", "unread", "user", "inline", "other-call", "mark", "link", "command", "prefix", "no-id",
          "shell", "shell-quote", "error", "link-prefix", "quoted-link", "output-label", "invalid-reference", "wrong-label"}
One(x) == Search(<<File(1, x)>>)
Cases ==
    {Request(FALSE, <<>>, 0, 0), Request(TRUE, <<Search(<<>>)>>, 0, 0)}
    \cup UNION {{Request(TRUE, cs, 0, 0) : cs \in [1..d -> DirectReplies]} : d \in 0..3}
    \cup {Request(TRUE, <<ReadFiles(<<File(1, x)>>, named), One(y)>>, f, b) : x, y \in Items, named \in BOOLEAN, f, b \in 0..2}
    \cup {Request(TRUE, <<ReadFiles(<<File(1, x), File(2, y)>>, named), Direct("online")>>, f, b) :
                x, y \in Items, named \in BOOLEAN, f \in 1..2, b \in 1..3}

Intent == INSTANCE ChatLookupSpec
Ordered == Intent!Ordered
Selection == Intent!Selection
Exceptions == Intent!Exceptions
Accounting == Intent!Accounting
FileSearch == Intent!FileSearch
=============================================================================
```

[`MCChatLookup.cfg:1-5`](https://github.com/githubnext/pdd-kit/blob/3cffeb1dedfe1562598e62233df096c96ce3ff60/models/tla/ChatLookup/MCChatLookup.cfg#L1-L5)

```tla
CONSTANT Inputs <- Cases
INIT Init
NEXT Next
INVARIANTS Ordered Selection Exceptions Accounting FileSearch
CHECK_DEADLOCK TRUE
```

**Tests**

<details>
<summary>Scenario: The first claim never starts</summary>

```gherkin
@test @checked @spot_lookup_abort
Scenario: The first claim never starts
  Given an excerpt reader followed by an online reader
  When cancellation precedes the lookup
  Then the lookup throws before any reader starts
```

</details>

<details>
<summary>Scenario: A pending result can still win</summary>

```gherkin
@test @refuted @refuted_lookup_late
Scenario: A pending result can still win
  Given reader 1 has started
  When cancellation arrives while its excerpt is pending
  Then TLC finds a return with the excerpt despite cancellation
```

</details>

<details>
<summary>Scenario: A failure alone cannot signal cancellation</summary>

```gherkin
@test @checked @NoInventedAbort
Scenario: A failure alone cannot signal cancellation
  Given no cancellation and a first failure with another claim available
  When a proposed history ends in an abort
  Then the exception rule rejects that history
```

</details>

<details>
<summary>Scenario: A rejection during cancellation escapes</summary>

```gherkin
@differential @passed
Scenario: A rejection during cancellation escapes
  Given reader 1 cancels before rejecting with a synthetic error
  When the dispatcher handles that rejection
  Then it propagates the error instead of trying the online claim
```

</details>

</details>

<details>
<summary>Model file searches share one budget and charge each attempted read once in order, including failed reads, without overspending reported sizes.</summary>

```mermaid
flowchart LR
    A["1 file and 3 size units"] --> B["Quote costs 1 file and 1 unit"] --> C["0 files and 2 units: refuse"]
```

**Caption:** The first file spends the last file allowance. Two remaining size units cannot pay for a second file.

**Formal models**

[`ChatLookupSpec.tla:1-71`](https://github.com/githubnext/pdd-kit/blob/3cffeb1dedfe1562598e62233df096c96ce3ff60/models/tla/ChatLookup/ChatLookupSpec.tla#L1-L71)

```tla
--------------------------- MODULE ChatLookupSpec ---------------------------
EXTENDS Naturals, Sequences
VARIABLES job, pc, answer, calls, reports, stop, charges, files, bytes

Attempts == Len(calls)
Count == Len(job.claims)
Wins == {k \in DOMAIN reports : reports[k].kind = "excerpt"}

Ordered ==
    /\ Attempts <= Count
    /\ Attempts \in Len(reports)..(Len(reports) + 1)
    /\ calls = [k \in 1..Attempts |-> k]
    /\ \A k \in DOMAIN reports : reports[k].claim = calls[k]
    /\ Wins \subseteq {Attempts}
    /\ stop # 0 => Attempts = stop - 1

Selection ==
    pc = "done" /\ answer.kind \notin {"abort", "reject"} =>
        /\ Len(reports) = Attempts
        /\ CASE ~job.present -> Attempts = 0 /\ answer.kind = "no-place"
             [] job.present /\ Count = 0 -> Attempts = 0 /\ answer.kind = "no-agent"
             [] Wins # {} -> answer = reports[Attempts] /\ answer.kind = "excerpt"
             [] OTHER -> /\ Attempts = Count /\ answer.claim = 1
                         /\ answer.kind = IF reports[1].kind = "reject" THEN "read-refused" ELSE reports[1].kind

Exceptions ==
    pc = "done" /\ answer.kind \in {"abort", "reject"} =>
        /\ stop # 0 /\ Wins = {} /\ job.present
        /\ IF answer.kind = "abort" THEN Attempts < Count
           ELSE Attempts > 0 /\ reports[Attempts] = answer /\ answer.kind = "reject"

At(pos) == job.claims[pos[1]].candidates[pos[2]]
RECURSIVE Cost(_)
Cost(ps) == IF ps = <<>> THEN 0 ELSE At(Head(ps)).size + Cost(Tail(ps))
Earlier(a, b) == a[1] < b[1] \/ (a[1] = b[1] /\ a[2] < b[2])

\* Model file searches share one budget and charge each attempted read once in order, including failed reads, without overspending reported sizes.
Accounting ==
    /\ files + Len(charges) = job.files /\ bytes + Cost(charges) = job.bytes
    /\ files >= 0 /\ bytes >= 0
    /\ \A k \in DOMAIN charges :
        /\ charges[k][1] <= Attempts /\ At(charges[k]).item # "gone"
        /\ k > 1 => Earlier(charges[k-1], charges[k])

Blocked(q, j) ==
    LET prior == SelectSeq(charges, LAMBDA pos : Earlier(pos, <<q, j>>))
        f == At(<<q, j>>)
    IN Len(prior) = job.files \/ (f.item # "gone" /\ Cost(prior) + f.size > job.bytes)

SearchResult(q) ==
    LET fs == job.claims[q].candidates
        accepted == IF job.claims[q].named THEN {"mark", "link"} ELSE {"mark", "link", "no-id", "other-call", "shell"}
        hits == {j \in DOMAIN fs : fs[j].item \in accepted}
        stops == hits \cup {j \in DOMAIN fs : Blocked(q, j) \/ fs[j].item = "denied"}
        last == IF stops = {} THEN Len(fs) ELSE CHOOSE j \in stops : \A t \in stops : j <= t
        seen == {fs[j].item : j \in DOMAIN fs}
        result == CASE fs = <<>> -> "history-not-found"
                    [] stops # {} -> IF last \in hits /\ ~Blocked(q, last) THEN "excerpt" ELSE "read-refused"
                    [] OTHER -> IF "unread" \in seen /\ seen \subseteq {"gone", "absent", "unread"}
                                THEN "read-refused" ELSE "marker-not-found"
    IN /\ reports[q].kind = result
       /\ \A j \in DOMAIN fs : (\E k \in DOMAIN charges : charges[k] = <<q,j>>) <=>
                               (j <= last /\ fs[j].item # "gone" /\ ~Blocked(q, j))

FileSearch ==
    stop = 0 => \A q \in DOMAIN reports : job.claims[q].kind = "search" => SearchResult(q)
=============================================================================
```

[`ChatLookup.tla:1-117`](https://github.com/githubnext/pdd-kit/blob/d869e4cd07da44fee252f9c02de158a4bbbd2dec/models/tla/ChatLookup/ChatLookup.tla#L1-L117)

```tla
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
```

[`MCChatLookup.tla:1-21`](https://github.com/githubnext/pdd-kit/blob/d869e4cd07da44fee252f9c02de158a4bbbd2dec/models/tla/ChatLookup/MCChatLookup.tla#L1-L21)

```tla
--------------------------- MODULE MCChatLookup ---------------------------
EXTENDS ChatLookup

DirectReplies == {Direct(k) : k \in {"history-not-found", "marker-not-found", "online", "read-refused", "excerpt", "reject"}}
Items == {"gone", "absent", "denied", "unread", "user", "inline", "other-call", "mark", "link", "command", "prefix", "no-id",
          "shell", "shell-quote", "error", "link-prefix", "quoted-link", "output-label", "invalid-reference", "wrong-label"}
One(x) == Search(<<File(1, x)>>)
Cases ==
    {Request(FALSE, <<>>, 0, 0), Request(TRUE, <<Search(<<>>)>>, 0, 0)}
    \cup UNION {{Request(TRUE, cs, 0, 0) : cs \in [1..d -> DirectReplies]} : d \in 0..3}
    \cup {Request(TRUE, <<ReadFiles(<<File(1, x)>>, named), One(y)>>, f, b) : x, y \in Items, named \in BOOLEAN, f, b \in 0..2}
    \cup {Request(TRUE, <<ReadFiles(<<File(1, x), File(2, y)>>, named), Direct("online")>>, f, b) :
                x, y \in Items, named \in BOOLEAN, f \in 1..2, b \in 1..3}

Intent == INSTANCE ChatLookupSpec
Ordered == Intent!Ordered
Selection == Intent!Selection
Exceptions == Intent!Exceptions
Accounting == Intent!Accounting
FileSearch == Intent!FileSearch
=============================================================================
```

[`MCChatLookup.cfg:1-5`](https://github.com/githubnext/pdd-kit/blob/3cffeb1dedfe1562598e62233df096c96ce3ff60/models/tla/ChatLookup/MCChatLookup.cfg#L1-L5)

```tla
CONSTANT Inputs <- Cases
INIT Init
NEXT Next
INVARIANTS Ordered Selection Exceptions Accounting FileSearch
CHECK_DEADLOCK TRUE
```

**Tests**

<details>
<summary>Scenario: One file cannot reach the older output</summary>

```gherkin
@test @checked @spot_lookup_short
Scenario: One file cannot reach the older output
  Given a quote of size 1 followed by a mark of size 2
  When lookup has one file and three size units without cancellation
  Then it refuses with zero files and two units left
```

</details>

<details>
<summary>Scenario: The exact allowance reaches the mark</summary>

```gherkin
@test @checked @spot_lookup_full
Scenario: The exact allowance reaches the mark
  Given a quote of size 1 followed by a mark of size 2
  When lookup has two files and three size units without cancellation
  Then the excerpt wins with both allowances at zero
```

</details>

<details>
<summary>Scenario: A read must cost its reported size</summary>

```gherkin
@test @checked @NoFreeRead
Scenario: A read must cost its reported size
  Given one file and one size unit available
  When a proposed history reads the unit but retains both allowances
  Then the accounting rule rejects that history
```

</details>

<details>
<summary>Scenario: A Pi quote consumes a file before the matching result</summary>

```gherkin
@integration @passed
Scenario: A Pi quote consumes a file before the matching result
  Given a newer user quote and an older file with outputs for c1 and c2
  When lookup requests c2 with enough bytes and first one file then two
  Then one file gives read-refused and two give message index 1 with zero bytes left
```

</details>

</details>

<details>
<summary>Without cancellation, the model searches until a complete marker in tool output, refusal or exhaustion; a named call requires the same output ID.</summary>

```mermaid
flowchart LR
    A["Claim 1: wrong call ID"] --> B["Claim 2: matching tool link"] --> C["Return claim 2"]
```

**Caption:** Claim 1 names a call. A different ID or no ID on its output excludes that line.

**Formal models**

[`ChatLookupSpec.tla:1-71`](https://github.com/githubnext/pdd-kit/blob/3cffeb1dedfe1562598e62233df096c96ce3ff60/models/tla/ChatLookup/ChatLookupSpec.tla#L1-L71)

```tla
--------------------------- MODULE ChatLookupSpec ---------------------------
EXTENDS Naturals, Sequences
VARIABLES job, pc, answer, calls, reports, stop, charges, files, bytes

Attempts == Len(calls)
Count == Len(job.claims)
Wins == {k \in DOMAIN reports : reports[k].kind = "excerpt"}

Ordered ==
    /\ Attempts <= Count
    /\ Attempts \in Len(reports)..(Len(reports) + 1)
    /\ calls = [k \in 1..Attempts |-> k]
    /\ \A k \in DOMAIN reports : reports[k].claim = calls[k]
    /\ Wins \subseteq {Attempts}
    /\ stop # 0 => Attempts = stop - 1

Selection ==
    pc = "done" /\ answer.kind \notin {"abort", "reject"} =>
        /\ Len(reports) = Attempts
        /\ CASE ~job.present -> Attempts = 0 /\ answer.kind = "no-place"
             [] job.present /\ Count = 0 -> Attempts = 0 /\ answer.kind = "no-agent"
             [] Wins # {} -> answer = reports[Attempts] /\ answer.kind = "excerpt"
             [] OTHER -> /\ Attempts = Count /\ answer.claim = 1
                         /\ answer.kind = IF reports[1].kind = "reject" THEN "read-refused" ELSE reports[1].kind

Exceptions ==
    pc = "done" /\ answer.kind \in {"abort", "reject"} =>
        /\ stop # 0 /\ Wins = {} /\ job.present
        /\ IF answer.kind = "abort" THEN Attempts < Count
           ELSE Attempts > 0 /\ reports[Attempts] = answer /\ answer.kind = "reject"

At(pos) == job.claims[pos[1]].candidates[pos[2]]
RECURSIVE Cost(_)
Cost(ps) == IF ps = <<>> THEN 0 ELSE At(Head(ps)).size + Cost(Tail(ps))
Earlier(a, b) == a[1] < b[1] \/ (a[1] = b[1] /\ a[2] < b[2])

Accounting ==
    /\ files + Len(charges) = job.files /\ bytes + Cost(charges) = job.bytes
    /\ files >= 0 /\ bytes >= 0
    /\ \A k \in DOMAIN charges :
        /\ charges[k][1] <= Attempts /\ At(charges[k]).item # "gone"
        /\ k > 1 => Earlier(charges[k-1], charges[k])

Blocked(q, j) ==
    LET prior == SelectSeq(charges, LAMBDA pos : Earlier(pos, <<q, j>>))
        f == At(<<q, j>>)
    IN Len(prior) = job.files \/ (f.item # "gone" /\ Cost(prior) + f.size > job.bytes)

SearchResult(q) ==
    LET fs == job.claims[q].candidates
        accepted == IF job.claims[q].named THEN {"mark", "link"} ELSE {"mark", "link", "no-id", "other-call", "shell"}
        hits == {j \in DOMAIN fs : fs[j].item \in accepted}
        stops == hits \cup {j \in DOMAIN fs : Blocked(q, j) \/ fs[j].item = "denied"}
        last == IF stops = {} THEN Len(fs) ELSE CHOOSE j \in stops : \A t \in stops : j <= t
        seen == {fs[j].item : j \in DOMAIN fs}
        result == CASE fs = <<>> -> "history-not-found"
                    [] stops # {} -> IF last \in hits /\ ~Blocked(q, last) THEN "excerpt" ELSE "read-refused"
                    [] OTHER -> IF "unread" \in seen /\ seen \subseteq {"gone", "absent", "unread"}
                                THEN "read-refused" ELSE "marker-not-found"
    IN /\ reports[q].kind = result
       /\ \A j \in DOMAIN fs : (\E k \in DOMAIN charges : charges[k] = <<q,j>>) <=>
                               (j <= last /\ fs[j].item # "gone" /\ ~Blocked(q, j))

\* Without cancellation, the model searches until a complete marker in tool output, refusal or exhaustion; a named call requires the same output ID.
FileSearch ==
    stop = 0 => \A q \in DOMAIN reports : job.claims[q].kind = "search" => SearchResult(q)
=============================================================================
```

[`ChatLookup.tla:1-117`](https://github.com/githubnext/pdd-kit/blob/d869e4cd07da44fee252f9c02de158a4bbbd2dec/models/tla/ChatLookup/ChatLookup.tla#L1-L117)

```tla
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
```

[`MCChatLookup.tla:1-21`](https://github.com/githubnext/pdd-kit/blob/d869e4cd07da44fee252f9c02de158a4bbbd2dec/models/tla/ChatLookup/MCChatLookup.tla#L1-L21)

```tla
--------------------------- MODULE MCChatLookup ---------------------------
EXTENDS ChatLookup

DirectReplies == {Direct(k) : k \in {"history-not-found", "marker-not-found", "online", "read-refused", "excerpt", "reject"}}
Items == {"gone", "absent", "denied", "unread", "user", "inline", "other-call", "mark", "link", "command", "prefix", "no-id",
          "shell", "shell-quote", "error", "link-prefix", "quoted-link", "output-label", "invalid-reference", "wrong-label"}
One(x) == Search(<<File(1, x)>>)
Cases ==
    {Request(FALSE, <<>>, 0, 0), Request(TRUE, <<Search(<<>>)>>, 0, 0)}
    \cup UNION {{Request(TRUE, cs, 0, 0) : cs \in [1..d -> DirectReplies]} : d \in 0..3}
    \cup {Request(TRUE, <<ReadFiles(<<File(1, x)>>, named), One(y)>>, f, b) : x, y \in Items, named \in BOOLEAN, f, b \in 0..2}
    \cup {Request(TRUE, <<ReadFiles(<<File(1, x), File(2, y)>>, named), Direct("online")>>, f, b) :
                x, y \in Items, named \in BOOLEAN, f \in 1..2, b \in 1..3}

Intent == INSTANCE ChatLookupSpec
Ordered == Intent!Ordered
Selection == Intent!Selection
Exceptions == Intent!Exceptions
Accounting == Intent!Accounting
FileSearch == Intent!FileSearch
=============================================================================
```

[`MCChatLookup.cfg:1-5`](https://github.com/githubnext/pdd-kit/blob/3cffeb1dedfe1562598e62233df096c96ce3ff60/models/tla/ChatLookup/MCChatLookup.cfg#L1-L5)

```tla
CONSTANT Inputs <- Cases
INIT Init
NEXT Next
INVARIANTS Ordered Selection Exceptions Accounting FileSearch
CHECK_DEADLOCK TRUE
```

**Tests**

<details>
<summary>Scenario: A conflicting call ID does not win</summary>

```gherkin
@test @checked @spot_lookup_fallback
Scenario: A conflicting call ID does not win
  Given two files of size 1 with a conflicting call then a tool link
  When lookup has two files and two size units without cancellation
  Then both reads count and claim 2 supplies the excerpt
```

</details>

<details>
<summary>Scenario: A matching line cannot turn into a miss</summary>

```gherkin
@test @checked @NoMissOnMark
Scenario: A matching line cannot turn into a miss
  Given one paid file containing a matching tool line
  When a proposed reader reports marker-not-found
  Then the file search rule rejects that report
```

</details>

<details>
<summary>Scenario: A named call requires an identified result</summary>

```gherkin
@test @checked @spot_lookup_call
Scenario: A named call requires an identified result
  Given two marked outputs, one with no ID and one with c2
  When both claims name c2 without cancellation
  Then the second claim supplies the excerpt
```

</details>

<details>
<summary>Scenario: No call requirement permits an unidentified output</summary>

```gherkin
@test @checked @spot_lookup_unnamed
Scenario: No call requirement permits an unidentified output
  Given a complete marker in a tool result with no ID
  When the only claim names no call and the search continues without cancellation
  Then that result supplies the excerpt
```

</details>

<details>
<summary>Scenario: A command cannot supply an excerpt</summary>

```gherkin
@test @checked @spot_lookup_command
Scenario: A command cannot supply an excerpt
  Given a command containing the marker and another claim with matching output
  When the first claim names no call and lookup continues without cancellation
  Then only the second claim supplies the excerpt
```

</details>

<details>
<summary>Scenario: A longer marker is not the same mark</summary>

```gherkin
@test @checked @spot_lookup_prefix
Scenario: A longer marker is not the same mark
  Given a longer marker followed by the requested marker on a second claim
  When both results name c2 and lookup proceeds without cancellation
  Then the second claim supplies the excerpt
```

</details>

<details>
<summary>Scenario: Missing evidence does not satisfy c2</summary>

```gherkin
@test @refuted @refuted_lookup_call
Scenario: Missing evidence does not satisfy c2
  Given a named claim and an unidentified marked result before an identified match
  When a proposed rule accepts the first result
  Then TLC finds the second excerpt instead
```

</details>

<details>
<summary>Scenario: A command containing the line is not output</summary>

```gherkin
@test @refuted @refuted_lookup_output
Scenario: A command containing the line is not output
  Given a tool command contains a matching line before the true output
  When a proposed rule accepts the command
  Then TLC finds the subsequent output instead
```

</details>

<details>
<summary>Scenario: A shared prefix does not win</summary>

```gherkin
@test @refuted @refuted_lookup_prefix
Scenario: A shared prefix does not win
  Given a longer marker before the complete marker
  When a proposed rule accepts the longer marker
  Then TLC finds the second result instead
```

</details>

<details>
<summary>Scenario: Three earlier messages leave the named output selected</summary>

```gherkin
@integration @passed
Scenario: Three earlier messages leave the named output selected
  Given a stored session with a c2 output on its second row
  When the first row lacks an ID, quotes the line in a command, or prints pk1234abcd12 for pk1234abcd
  Then each of the three runs marks the c2 output at index 1
```

</details>

<details>
<summary>Scenario: Claude Code and Droid keep a refund answer beside the tool output</summary>

```gherkin
@integration @passed
Scenario: Claude Code and Droid keep a refund answer beside the tool output
  Given synthetic sessions c1 and d1 with the answer Store credit
  When each reader opens its own session
  Then both show the answer and mark the output at index 5
```

</details>

<details>
<summary>Scenario: Codex and Kiro distinguish a missing marker from missing history</summary>

```gherkin
@integration @passed
Scenario: Codex and Kiro distinguish a missing marker from missing history
  Given a synthetic Codex rollout and a Kiro messages file
  When each reader searches for pk99999999 in that session and also tries an absent session
  Then each reports marker-not-found for the existing session and history-not-found for the absent one
```

</details>

<details>
<summary>Scenario: Copilot reads the recorded answer before the output</summary>

```gherkin
@integration @passed
Scenario: Copilot reads the recorded answer before the output
  Given synthetic Copilot session e682d050 with a rounding question
  When the reader finds the marked output
  Then the excerpt shows Answered: Yes and marks the output at index 5
```

</details>

<details>
<summary>Scenario: A newer Gemini quote does not replace an older result</summary>

```gherkin
@integration @passed
Scenario: A newer Gemini quote does not replace an older result
  Given a user quote in a chat edited at 01:40 and tool output in one edited at 01:35
  When Gemini searches without a project
  Then the older tool output wins and removing that chat leaves marker-not-found
```

</details>

<details>
<summary>Scenario: OpenCode reports the matching call from its database</summary>

```gherkin
@integration @passed
Scenario: OpenCode reports the matching call from its database
  Given a temporary database with session ses_1 and call call_b1
  When the OpenCode reader searches for pk3c91e07a
  Then the database reader marks that call's output at index 5
```

</details>

<details>
<summary>Scenario: An unidentified output cannot satisfy a named call by itself</summary>

```gherkin
@integration @passed
Scenario: An unidentified output cannot satisfy a named call by itself
  Given session p1 holds a matching result without its ID
  When the reader searches for c2 before and after the identified result arrives
  Then it first reports marker-not-found and then marks index 1
```

</details>

<details>
<summary>Scenario: A line must contain only a complete mark or link</summary>

```gherkin
@integration @passed
Scenario: A line must contain only a complete mark or link
  Given a suffix, trailing prose, a quoted link and two links on one line
  When a stored session first contains those four rows and then gains a complete mark or link
  Then the original rows give no match and either complete line wins at index 4
```

</details>

<details>
<summary>Scenario: A combined shell entry separates its command and output</summary>

```gherkin
@integration @passed
Scenario: A combined shell entry separates its command and output
  Given both a tool call and a shell command quoting the mark and link
  When a third shell entry returns the link in output
  Then only that entry at index 2 qualifies and the preview retains the command and link
```

</details>

<details>
<summary>Scenario: Codex distinguishes a copied shell block from an identified output</summary>

```gherkin
@integration @passed
Scenario: Codex distinguishes a copied shell block from an identified output
  Given a pasted shell block and a command quoting a link
  When the reader checks those rows and then two results with only the second carrying c2
  Then the first search misses and the named search marks index 1
```

</details>

<details>
<summary>Scenario: Gemini needs the response ID rather than a command ID</summary>

```gherkin
@integration @passed
Scenario: Gemini needs the response ID rather than a command ID
  Given a displayed copy and an unidentified result for the named shell call
  When the reader checks before and after the identified response arrives
  Then it first reports marker-not-found and then marks the response at index 5
```

</details>

<details>
<summary>Scenario: OpenCode separates completed output from errors and commands</summary>

```gherkin
@integration @passed
Scenario: OpenCode separates completed output from errors and commands
  Given a failed tool, an unidentified result and a result carrying c2
  When the reader searches with and without c2
  Then the named search marks index 5 and the unnamed search marks index 3
```

</details>

</details>

# Glossary

<details>
<summary>Glossary</summary>

Shared vocabulary for humans and agents.

## Lookup

**Place**:
A recorded marker, time and ordered list of session claims. A claim can name a tool call.

**Failure priority**:
The design ranks online above missing history, missing marker and refusal. The model follows the confirmed rule: report the first failure instead.

**Reader**:
An agent-specific function that looks for a place. Its answer is an excerpt or a failure reason.

**Excerpt**:
A short sequence of messages with one marked index. A reported excerpt does not prove who printed the line.

**Marker**:
The letters pk and eight lowercase hexadecimal digits, such as pk1234abcd. A longer marker with that prefix is different.

**Matching tool line**:
A decoded output line must equal the printed mark or the whole link that pdd-kit would print for the parsed reference, including its UTC label. The marker must match. A claim that names a call requires that ID on the output. Only the Gemini shell reader removes an initial Output label. → [`reader.ts:15-33`](https://github.com/githubnext/pdd-kit/blob/d869e4cd07da44fee252f9c02de158a4bbbd2dec/packages/core/src/progress/chat-readers/reader.ts#L15-L33) and [`gemini.ts:83-115`](https://github.com/githubnext/pdd-kit/blob/d869e4cd07da44fee252f9c02de158a4bbbd2dec/packages/core/src/progress/chat-readers/gemini.ts#L83-L115)

**Budget**:
An allowance of files and reported sizes. The default is eight files and 64 MiB. → [`reader.ts:52-64`](https://github.com/githubnext/pdd-kit/blob/d869e4cd07da44fee252f9c02de158a4bbbd2dec/packages/core/src/progress/chat-readers/reader.ts#L52-L64)

## Model reading

**Request**:
A job records whether the place exists, the claim sequence and the initial budget. Inputs names the set of jobs.

**Direct**:
An opaque reader supplies one of six outcomes. They are excerpt, online, missing history, missing marker, refusal and rejection.

**Search**:
A reader examines ordered File candidates. Each candidate has a size and a category rather than text.

**Prints**:
The model receives categories, not text. It rejects a malformed reference, a wrong link label and an extra Output label. Without a requested ID, an otherwise matching output qualifies regardless of its ID.

**Reply**:
A claim number and outcome kind. Zero means no claim supplied the answer.

**Calls and reports**:
Ordered reader starts and raw replies. Attempts counts starts, Count counts claims, and Wins lists excerpt positions.

**Control**:
The program position is pc. The indices i and j count claims and files from one. Pending stores an outcome until the caller resumes.

**Stop**:
Zero before cancellation, then one plus the number of started readers.

**Charges**:
The ordered claim and file positions of attempted reads. At retrieves a file, Earlier compares positions and Cost adds reported sizes.

**Blocked**:
Earlier reads exhaust the file limit or leave too few size units for this known size.

**SearchResult**:
The expected result from the first decisive candidate. With no candidates the history is missing. An unreadable marker alone gives a refusal. A quote takes precedence over an unreadable marker on exhaustion.

**Cases**:
TLC checks all zero-to-three direct reply lists and two one-file claims with independent categories and budgets from zero to two. It also checks two files of sizes one and two followed by an online claim. Those jobs allow one or two files and one to three size units. Each file search family varies whether the first claim names c2. The second file claim, when present, always names c2. The model includes a missing place and an empty file list. → [`MCChatLookup.tla:4-14`](https://github.com/githubnext/pdd-kit/blob/d869e4cd07da44fee252f9c02de158a4bbbd2dec/models/tla/ChatLookup/MCChatLookup.tla#L4-L14)

## Checking

**Invariant**:
A rule checked in every reachable state for the listed jobs. Ordered, Selection, Exceptions, Accounting and FileSearch name the five rules.

**Formal model**:
A TLA+ description of the lookup. TLC explores its possible states. It does not prove the TypeScript or eventual return.

**Test**:
A concrete example. Checked examples use TLC. Refuted examples show a stronger reading that fails, not a proof of its opposite for every input. → [`ChatLookupSpots.tla:4-35`](https://github.com/githubnext/pdd-kit/blob/3cffeb1dedfe1562598e62233df096c96ce3ff60/models/tla/ChatLookup/ChatLookupSpots.tla#L4-L35)

**Client check**:
An artificial history that a rule must reject. These checks do not assert that real code produced those histories. → [`ChatLookupClients.tla:4-13`](https://github.com/githubnext/pdd-kit/blob/3cffeb1dedfe1562598e62233df096c96ce3ff60/models/tla/ChatLookup/ChatLookupClients.tla#L4-L13)

**Differential test**:
A replay compares the real calls, reply kinds, returned claim and final budget with model steps. The file fixtures use synthetic Pi messages, including malformed references, wrong labels and Gemini-style prefixes. This replay does not exercise the other agents' file formats or SQLite. → [`replay.mjs:13-55`](https://github.com/githubnext/pdd-kit/blob/d869e4cd07da44fee252f9c02de158a4bbbd2dec/models/tla/ChatLookup/crosscheck/replay.mjs#L13-L55) and [`TraceChatLookup.tla:1-21`](https://github.com/githubnext/pdd-kit/blob/3cffeb1dedfe1562598e62233df096c96ce3ff60/models/tla/ChatLookup/crosscheck/TraceChatLookup.tla#L1-L21)

**Reader fixtures**:
Separate synthetic tests check [Pi link and marker syntax](https://github.com/githubnext/pdd-kit/blob/d869e4cd07da44fee252f9c02de158a4bbbd2dec/packages/core/test/chat-place.test.ts#L147-L162), [Claude Code errors, interruptions and stdout](https://github.com/githubnext/pdd-kit/blob/d869e4cd07da44fee252f9c02de158a4bbbd2dec/packages/core/test/chat-reader-claude-droid.test.ts#L87-L105), [Codex shell status and output IDs](https://github.com/githubnext/pdd-kit/blob/d869e4cd07da44fee252f9c02de158a4bbbd2dec/packages/core/test/chat-reader-codex-kiro.test.ts#L84-L123) and [Gemini response IDs, failures and shell labels](https://github.com/githubnext/pdd-kit/blob/d869e4cd07da44fee252f9c02de158a4bbbd2dec/packages/core/test/chat-reader-copilot-gemini.test.ts#L179-L212). These examples do not establish that every agent reports failures the same way.

**SQLite fixtures**:
Synthetic OpenCode 1.19.6 tests exercise a named hit past twenty other calls, missing history and the exact byte and file limits. → [`chat-reader-opencode.test.ts:120-179`](https://github.com/githubnext/pdd-kit/blob/2fd74662808086e16f507d302842fbd41d6d3258/packages/core/test/chat-reader-opencode.test.ts#L120-L179)

## Relationships

- One place can lead to several readers. They share the same budget object.
- The first excerpt ends lookup. If no reader succeeds, the first failure survives a later, different failure.
- An absent file marker costs the file read. A missing size costs no read. A failed read still counts.

## Flagged ambiguities

- The design ranks failure kinds. The implementation keeps the first failure. → [`2026-12-12-status-chat-links.md:263-272`](https://github.com/githubnext/pdd-kit/blob/3cffeb1dedfe1562598e62233df096c96ce3ff60/specs/2026-12-12-status-chat-links.md#L263-L272) and [`chat-find.ts:50-59`](https://github.com/githubnext/pdd-kit/blob/3cffeb1dedfe1562598e62233df096c96ce3ff60/packages/core/src/progress/chat-find.ts#L50-L59)
- A command alone cannot supply the marker. A genuine output that reproduces a whole marker line can still match when no call was named. This is content matching, not authentication. → [`chat-lookup.test.ts:45-60`](https://github.com/githubnext/pdd-kit/blob/3cffeb1dedfe1562598e62233df096c96ce3ff60/packages/core/test/chat-lookup.test.ts#L45-L60)
- The dispatcher checks cancellation before dispatch and on rejection, not on every successful return. → [`chat-find.ts:50-59`](https://github.com/githubnext/pdd-kit/blob/3cffeb1dedfe1562598e62233df096c96ce3ff60/packages/core/src/progress/chat-find.ts#L50-L59)

## Trusted Computing Base

**Translation to TLA+** *(assumed)*:
The hand translation preserves one lookup with fixed claim order and one budget owner. It reduces identities to positions and omits times, error details and message bodies. It models cancellation at waits, not internal promise scheduling or progress. → [`ChatLookup.tla:1-117`](https://github.com/githubnext/pdd-kit/blob/d869e4cd07da44fee252f9c02de158a4bbbd2dec/models/tla/ChatLookup/ChatLookup.tla#L1-L117)

**Reader promises** *(assumed)*:
Each reader returns a promise with a well-formed answer or rejects. A synchronous throw before a promise exists, an invalid answer and mutation of claims are outside the model. The dispatcher does not validate excerpts. → [`reader.ts:66-80`](https://github.com/githubnext/pdd-kit/blob/d869e4cd07da44fee252f9c02de158a4bbbd2dec/packages/core/src/progress/chat-readers/reader.ts#L66-L80)

**File search** *(assumed)*:
The file list and folder binding come from outside the model. Sizes are nonnegative integers. Accounting uses metadata, not physical bytes read during concurrent growth. The model does not check path containment, sorting or cleanup. → [`reader.ts:119-149`](https://github.com/githubnext/pdd-kit/blob/d869e4cd07da44fee252f9c02de158a4bbbd2dec/packages/core/src/progress/chat-readers/reader.ts#L119-L149)

**Message decoding** *(assumed)*:
A candidate represents one decoded message or a file-level miss. Parsing, failure detection, call extraction, line windows, message order, trimming and the six-before, four-after excerpt are not proven. → [`reader.ts:152-201`](https://github.com/githubnext/pdd-kit/blob/d869e4cd07da44fee252f9c02de158a4bbbd2dec/packages/core/src/progress/chat-readers/reader.ts#L152-L201)

**Reader selection** *(assumed)*:
Host readers replace matching defaults. Pi, Claude, Droid, Codex, Kiro and Copilot supply file lists and decoded messages. Their format and discovery rules are outside the checks. → [`chat-find.ts:26-33`](https://github.com/githubnext/pdd-kit/blob/3cffeb1dedfe1562598e62233df096c96ce3ff60/packages/core/src/progress/chat-find.ts#L26-L33)

**OpenCode** *(assumed)*:
The model takes the SQLite reader's result as input. It does not check session sizes, file allowance or queries. → [`opencode.ts:121-173`](https://github.com/githubnext/pdd-kit/blob/2fd74662808086e16f507d302842fbd41d6d3258/packages/core/src/progress/chat-readers/opencode.ts#L121-L173)

**Gemini** *(assumed)*:
The model takes the reader's result as input. It does not check discovery, conversation reconstruction or project registry costs. → [`gemini.ts:165-194`](https://github.com/githubnext/pdd-kit/blob/d869e4cd07da44fee252f9c02de158a4bbbd2dec/packages/core/src/progress/chat-readers/gemini.ts#L165-L194)

**Amp** *(assumed)*:
The local reader reports an online thread without reading chat files. → [`chat-find.ts:15-22`](https://github.com/githubnext/pdd-kit/blob/3cffeb1dedfe1562598e62233df096c96ce3ff60/packages/core/src/progress/chat-find.ts#L15-L22)

**Atomic and hosted sessions** *(assumed)*:
Outside Atomic the core reader refuses without exporting. The host can provide entries without charging this file budget. These checks never read real sessions. → [`session-format.ts:105-136`](https://github.com/githubnext/pdd-kit/blob/3cffeb1dedfe1562598e62233df096c96ce3ff60/packages/core/src/progress/chat-readers/session-format.ts#L105-L136)

</details>
