----------------------------- MODULE ChatLinks -----------------------------
\* synth: Synchronous calls on synthetic inputs, with a log of their observable projections.
\* synth: The wire is pdd-chat:pk00000001 with one ISO time, then ordered URLSearchParams
\* synth: triples (agent, part or empty, value). No escaping, time or marker parsing here.
\* synth: Claims are (agent, session or empty, call or empty); only the IDs below occur.
\* synth: Markdown atoms A/B/X include ]( and the entire URI, followed by ) or space or EOF.
\* synth: No nested destinations. One list item; observe inclusion and marker, not its words.
\* synth: Record projection: one slug, one backend, quick, otherwise valid fields. Each chat
\* synth: is A/B (a place), X (bad marker), or - (missing). No checks before applyClaim or I/O.
EXTENDS Integers, Sequences   \* synth: signed offsets and ordered entries

RECURSIVE Encode(_)   \* synth: iterate over claims
Encode(cs) ==   \* src: export function chatReference(place: ChatPlace): string {
    IF cs = <<>> THEN <<>>   \* synth: the fixed at header has no following pairs
    ELSE LET c == Head(cs) IN   \* src: for (const { agent, session, call } of place.sessions) {
      << <<c[1], "", c[2]>> >>   \* src: query.append(agent, session ?? "");
      \o (IF c[3] = "" THEN <<>> ELSE << <<c[1], "call", c[3]>> >>)   \* src: if (call !== undefined) query.append(`${agent}.call`, call);
      \o Encode(Tail(cs))   \* synth: remaining claims

Id(v) == v \in {"s", "c:1", "y"}   \* synth: the other inputs, empty and .., fail isChatId
Rejected == [accepted |-> FALSE, sessions |-> <<>>]   \* synth: undefined
RECURSIVE ReadPairs(_, _)   \* synth: URLSearchParams iteration after the fixed at field
ReadPairs(q, cs) ==   \* src: export function parseChatReference(reference: string): ChatPlace | undefined {
    IF q = <<>> THEN [accepted |-> TRUE, sessions |-> cs]   \* src: return { marker, at: new Date(at).toISOString(), sessions };
    ELSE LET k == Head(q)   \* src: for (const [key, value] of params) {
             a == k[1]   \* src: const [agent = "", part] = key.split(".", 2);
             v == k[3]   \* synth: decoded parameter value
             n == Len(cs) IN   \* src: const last = sessions.at(-1);
      IF a \notin {"pi", "codex"} THEN Rejected   \* src: if (!isAgent(agent)) return undefined;
      ELSE IF k[2] = "call" THEN   \* src: if (part === "call") {
        IF n = 0 \/ cs[n][1] # a \/ ~Id(v) THEN Rejected   \* src: if (last?.agent !== agent || !isChatId(value)) return undefined;
        ELSE ReadPairs(Tail(q), [cs EXCEPT ![n][3] = v])   \* src: last.call = value;
      ELSE IF k[2] = "" /\ (v = "" \/ Id(v))   \* src: } else if (part === undefined && (value === "" || isChatId(value))) sessions.push({ agent, ...value === "" ? {} : { session: value } });
        THEN ReadPairs(Tail(q), Append(cs, <<a, v, "">>))   \* synth: a fresh claim has no call
        ELSE Rejected   \* src: else return undefined;
Parse(q) == ReadPairs(q, <<>>)   \* src: const sessions: SessionClaim[] = [];

Width(t) == CASE t \in {"A", "B"} -> 53 [] t = "X" -> 12   \* synth: ](pdd-chat:pk00000001?at=2026-12-12T00%3A00%3A00.000Z or ](pdd-chat:x
              [] t = "63" -> 63 [] t = "64" -> 64 [] OTHER -> 1   \* synth: repeated x or a single ASCII character
RECURSIVE Scan(_, _, _, _)   \* synth: unread tokens, UTF-16 offset, from, last [ offset
Scan(s, i, from, text) ==   \* src: export function chatLinkSpans(markdown: string): ChatLinkSpan[] {
    IF s = <<>> THEN <<>>   \* src: if (at < 0) return spans;
    ELSE LET t == Head(s)   \* synth: current token
             rest == Tail(s)   \* synth: after this token
             stop == i + Width(t) IN   \* src: while (end < markdown.length && markdown[end] !== ")" && !/\s/.test(markdown[end]!)) end++;
      IF t \notin {"A", "B", "X"}   \* src: const at = markdown.indexOf(opener, from);
      THEN Scan(rest, stop, from, IF t = "[" THEN i ELSE text)   \* src: const text = markdown.lastIndexOf("[", at);
      ELSE LET start == IF text >= from /\ text >= i - 64 THEN text ELSE i   \* src: const start = text >= Math.max(from, at - longestLinkText) ? text : at;
               span == [start |-> start, end |-> stop + 1, reference |-> t] IN   \* src: spans.push({ start, end: end + 1, reference: markdown.slice(at + 2, end) });
        (IF rest # <<>> /\ Head(rest) = ")" THEN <<span>> ELSE <<>>)   \* src: if (markdown[end] === ")") {
        \o Scan(rest, stop, stop, text)   \* src: from = end;
Spans(s) == Scan(s, 0, 0, -1)   \* src: for (let from = 0; ;) {
Decision(spans, answer) ==   \* src: export function decisionsIn(markdown: string): Decision[] {
    LET places == SelectSeq(spans, LAMBDA p : p.reference # "X") IN   \* src: const places = chatPlacesIn(item);
    IF places = <<>> /\ ~answer THEN "omit"   \* src: if (places.length === 0 && !item.includes("**Answer:**")) return [];
    ELSE IF places = <<>> THEN "-" ELSE places[Len(places)].reference   \* src: return [{ title, text: bold?.rest ?? plain, ...places.length === 0 ? {} : { place: places.at(-1)! } }];

Empty == [plan |-> <<>>, setup |-> "none", quick |-> "none"]   \* synth: no rows
Apply(r, event) ==   \* src: export function applyClaim(record: ProgressRecord, claim: StepClaim, at: string): ProgressRecord {
    LET chat == event[2] IN   \* src: const chat = claim.chat === undefined ? {} : { chat: structuredClone(claim.chat) };
    CASE event[1] = "plan" -> [r EXCEPT !.plan = Append(@, chat)]   \* src: plan.history.push({ step, at, ...claim.try === undefined ? {} : { try: claim.try }, ...claim.backend === undefined ? {} : { backend: claim.backend }, ...claim.note === undefined ? {} : { note: claim.note }, ...chat });
      [] event[1] = "setup" -> [r EXCEPT !.setup = chat]   \* src: if (claim.chat === undefined) delete entry.chat;
      [] event[1] = "done" -> [r EXCEPT !.quick = "none"]   \* src: delete next.quick;
      [] event[1] = "quick" -> [r EXCEPT !.quick = chat]   \* src: next.quick = { step: step as QuickStep, at, ...claim.note === undefined ? {} : { note: claim.note }, ...chat };
Readable(r) ==   \* src: export function parseRecord(text: string, path: string): ProgressRecord {
    /\ r.setup # "X" /\ r.quick # "X"   \* synth: optionalPlace on both live rows
    /\ \A k \in DOMAIN r.plan : r.plan[k] # "X"   \* src: && Array.isArray(value.history) && value.history.every(isHistoryEntry);

VARIABLES job, log   \* synth: a request and observations after each synchronous call
Init(tasks) == job \in tasks /\ log = <<>>   \* synth: choose a script
Count(j) == CASE j.kind = "record" -> Len(j.args) [] j.kind = "parse" -> 1 [] OTHER -> 2   \* synth: observations per script
Observe(j, seen) ==   \* synth: one call, with the result of its predecessor where needed
    CASE j.kind = "round" -> IF seen = <<>> THEN Encode(j.args) ELSE Parse(seen[1])   \* synth: write and read
      [] j.kind = "parse" -> Parse(j.args)   \* synth: directly supplied reference
      [] j.kind = "links" -> IF seen = <<>> THEN Spans(j.args.tokens) ELSE Decision(seen[1], j.args.answer)   \* synth: spans and their use in decisionsIn
      [] j.kind = "record" ->   \* synth: applyClaim followed by reading its JSON without touching disk
           LET n == Len(seen)   \* synth: event index
               r == Apply(IF n = 0 THEN Empty ELSE seen[n].rows, j.args[n+1]) IN   \* synth: in-memory record, even after a read refusal
             [rows |-> r, readable |-> Readable(r)]   \* synth: chat fields and parse outcome
Next ==   \* synth: terminal scripts stutter
    /\ UNCHANGED job   \* synth: requests do not change
    /\ log' = IF Len(log) < Count(job) THEN Append(log, Observe(job, log)) ELSE log   \* synth: advance one observation
=============================================================================
