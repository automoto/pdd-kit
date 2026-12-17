----------------------------- MODULE StatusPanel -----------------------------
(***************************************************************************
 progressPanel in packages/core/src/progress/view.ts:250-351. One mounted
 Atomic or Pi overlay. Inputs are decoded keys, completed loads and async
 continuations. A load supplies the openable rows after all its awaits;
 overlapping loads may complete in any order. No claim about disk freshness,
 the watcher, parsing, text layout, scroll offset or the contents of a chat.

 Each string names a whole serialized Openable. first and second are two
 recordings of quick, with different notes and places. old and plan are
 steps without a place. answer is a linked decision. Each list has unique
 row keys. Requests are numbered by creation order; a ticket represents the
 identity of a fresh loading Preview. At most MaxReads cache misses with a
 place. Hits and unlinked opens have no such bound. A reader returns found,
 unreachable, or rejects. Imports and host callbacks succeed without
 re-entering the panel. The host sends no keys after dispose. Render observes
 the current state, not the count or timing of render requests.
***************************************************************************)
EXTENDS Integers, Sequences, FiniteSets                                      \* synth: standard modules
CONSTANT MaxReads                                                          \* synth: bound on fresh loading previews
VARIABLE s                                                                 \* synth: one panel and its pending continuations

Lists == {<<>>, <<"first">>, <<"second">>, <<"answer">>, <<"plan">>,       \* synth: completed loads, including empty and decision-only
          <<"old", "plan">>, <<"plan", "answer">>, <<"old", "plan", "answer">>}  \* synth: a step can be added before an existing selection
Linked == {"first", "second", "answer"}                                    \* synth: rows that carry a place
Key(t) == IF t \in {"first", "second"} THEN "quick" ELSE t                 \* src: const keys = openables().map(entry => entry.key);
Keys(ls) == {Key(ls[i]) : i \in DOMAIN ls}                                \* src: const keys = openables().map(entry => entry.key);
Index(ls, k) == CHOOSE i \in DOMAIN ls : Key(ls[i]) = k                   \* src: const at = selected === undefined ? -1 : keys.indexOf(selected);
Target(p) == p.rows[Index(p.rows, p.selected)]                              \* src: const target = openables().find(entry => entry.key === selected);
Card(t, status, id) == [card |-> t, chat |-> status, ticket |-> id]         \* synth: card and place, chat state, object identity while loading
Empty == Card("", "none", 0)                                               \* synth: no preview
Initial == [rows |-> <<>>, selected |-> "", closed |-> FALSE,              \* src: let content: PanelContent = { groups: [] };
            target |-> "", visible |-> Empty, pasted |-> "",                \* src: let open: { preview: Preview; scroll: number } | undefined;
            cache |-> [t \in Linked |-> Empty], jobs |-> <<>>]            \* src: const previews = new Map<string, Preview>();
Init == s = Initial                                                        \* synth: constructed, waiting for the first load

Load(p, ls) ==                                                             \* src: const load = async () => {
    LET steps == SelectSeq(ls, LAMBDA t : t # "answer")                    \* synth: only answer is a decision
        pick == IF p.selected \in Keys(ls) THEN p.selected                 \* src: if (selected === undefined || !keys.includes(selected)) selected = keys.findLast((key, index) => openables()[index]!.kind === "step") ?? keys[0];
                ELSE IF steps # <<>> THEN Key(steps[Len(steps)])           \* synth: the last step
                ELSE IF ls = <<>> THEN "" ELSE Key(ls[1])                  \* synth: otherwise the first row, or undefined
    IN IF p.closed THEN p ELSE [p EXCEPT !.rows = ls, !.selected = pick]  \* src: if (closed) return;

Move(p, delta) ==                                                          \* src: const move = (by: number) => {
    IF p.target # "" \/ p.rows = <<>> THEN p                               \* synth: preview scroll is invisible in this projection
    ELSE LET i == Index(p.rows, p.selected) + delta                         \* src: const at = selected === undefined ? -1 : keys.indexOf(selected);
             j == IF i < 1 THEN 1 ELSE IF i > Len(p.rows) THEN Len(p.rows) ELSE i  \* synth: one-based clamping
         IN [p EXCEPT !.selected = Key(p.rows[j])]                         \* src: selected = keys[Math.max(0, Math.min(keys.length - 1, at + by))];

Miss(p, t) == IF t \in Linked THEN p.cache[t].chat \in {"none", "loading"} ELSE FALSE  \* src: const initial = cached === undefined || cached.chat.state === "loading" ? previewOf(target) : cached;
Show(p, t) ==                                                              \* src: const show = async (target: Openable) => {
    LET fresh == Miss(p, t)                                                \* src: const cached = previews.get(key);
        initial == IF fresh THEN Card(t, "loading", Len(p.jobs) + 1)      \* synth: allocate a new identity even on a repeated opening
                   ELSE IF t \in Linked THEN p.cache[t] ELSE Card(t, "unreachable", 0)  \* synth: previewOf on a step with no place
        job == [target |-> t, stage |-> "import"]                          \* src: const { findChatPlace, readerContext, withHostReaders } = await import("./chat-find.ts");
    IN [p EXCEPT !.target = t, !.visible = initial,                         \* src: open = { preview: initial, scroll: 0 };
                 !.cache = IF fresh THEN [@ EXCEPT ![t] = initial] ELSE @,  \* src: if (initial.chat.state === "loading") previews.set(key, initial);
                 !.jobs = IF fresh THEN Append(@, job) ELSE @]            \* synth: asynchronous show calls can overlap

Resume(p, i, outcome) ==                                                   \* synth: one continuation for job i
    LET job == p.jobs[i]                                                   \* synth: the closure retains its own target and initial Preview
        t == job.target                                                    \* src: const key = JSON.stringify(target);
        stage == CASE job.stage = "import" ->                              \* synth: return from dynamic import
                           IF p.closed \/ p.visible.ticket # i THEN "done" ELSE "root"  \* src: if (closed || open?.preview !== initial) return;
                   [] job.stage = "root" -> "read"                         \* src: const result = await findChatPlace(initial.place, readerContext(await root, aborter.signal), readers).catch(() => undefined);
                   [] OTHER -> "done"                                     \* synth: the read finished
        q == [p EXCEPT !.jobs[i].stage = stage]                            \* synth: advance the continuation
        preview == Card(t, outcome, 0)                                     \* src: const preview = previewFound(initial, result, readers);
    IN IF job.stage # "read" \/ p.closed \/ outcome = "error" \/ p.cache[t].ticket # i THEN q  \* src: if (closed || result === undefined || previews.get(key) !== initial) return;
       ELSE [q EXCEPT !.cache[t] = preview,                                \* src: previews.set(key, preview);
                      !.visible = IF @.ticket # i THEN @ ELSE preview]     \* src: if (open?.preview !== initial) return;

Input(p, k) ==                                                             \* src: handleInput(data) {
    CASE k = "dispose" -> [p EXCEPT !.closed = TRUE]                       \* src: closed = true;
      [] k = "esc" -> IF p.target = "" THEN [p EXCEPT !.closed = TRUE]     \* src: if (host.isClose(data)) {
                      ELSE [p EXCEPT !.target = "", !.visible = Empty]     \* src: open = undefined;
      [] k = "up" -> Move(p, -1)                                         \* src: move(key === "down" ? 1 : -1);
      [] k = "down" -> Move(p, 1)                                        \* src: move(key === "down" ? 1 : -1);
      [] k = "enter" /\ p.target = "" /\ p.selected # "" -> Show(p, Target(p))  \* src: void show(target);
      [] k = "p" /\ p.visible.card \in Linked ->                            \* src: if (data === "p" && host.putInPrompt !== undefined && open.preview.place !== undefined) {
             [p EXCEPT !.pasted = p.visible.card, !.closed = TRUE]         \* src: host.putInPrompt(chatLink(open.preview.place));
      [] OTHER -> p                                                       \* src: return false;

CanEnter(p) == IF p.target # "" \/ p.selected = "" THEN TRUE              \* synth: no extra read on ignored Enter
               ELSE Len(p.jobs) < MaxReads \/ ~Miss(p, Target(p))         \* synth: stop admitting new misses at the bound
Outcomes(j) == CASE j.stage = "read" -> {"found", "unreachable", "error"}  \* synth: success, reason, or rejected search
                 [] j.stage = "done" -> {}                                \* synth: each promise settles at most once
                 [] OTHER -> {j.stage}                                    \* synth: import and root each have one continuation
Events(p) ==                                                               \* synth: each event has a kind and argument
    (IF p.closed THEN {<<"idle", 0>>}                                     \* synth: the panel can remain disposed
     ELSE {<<"load", ls>> : ls \in Lists}                                  \* src: if (!closed) unwatch = watchProgress(at, () => void load());
        \cup {<<k, 0>> : k \in {"up", "down", "esc", "p", "dispose"}}    \* synth: host keys and external disposal
        \cup (IF CanEnter(p) THEN {<<"enter", 0>>} ELSE {}))               \* synth: input within the read bound
    \cup UNION {{<<a, i>> : a \in Outcomes(p.jobs[i])} : i \in DOMAIN p.jobs}  \* synth: callbacks may finish after disposal
Step(p, e) == CASE e[1] = "load" -> Load(p, e[2])                         \* synth: load completion
                [] e[1] \in {"root", "import", "found", "unreachable", "error"} -> Resume(p, e[2], e[1])  \* synth: asynchronous show continuation
                [] OTHER -> Input(p, e[1])                                \* synth: key, dispose or idle
Next == \E e \in Events(s) : s' = Step(s, e)                              \* synth: no fairness or ordering assumption between requests
Spec == Init /\ [][Next]_s                                                 \* synth: allow stuttering
=============================================================================
