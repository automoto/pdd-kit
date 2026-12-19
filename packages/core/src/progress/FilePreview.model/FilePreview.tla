---------------------------- MODULE FilePreview ----------------------------
(***************************************************************************
 progressPanel in view.ts, after loading two fixed non-quick steps. The
 second is selected. A completed watcher load starts another list request
 for the same opening. No chat, layout, scroll, plan changes, host reentry
 or keys after disposal. One editor press, with an editor available.

 Sequence positions are fresh IDs up to MaxLists and MaxReads. The first
 list ID of each opening stands for the open object's identity. The last
 list ID is the sole unexpired controller while open. accepted is observation
 history, not a file cache: only open.files supplies paths to the panel.

 Each request runs to the first await. Import, root and disk continuations
 have no intermediate visible effects. One completion retires each job,
 including an early return before I/O. Replies may fail or come in any order,
 even after disposal. Each list gives zero to two existing paths in fixed
 order. Each path has one fixed anchor and firstLine. Root is resolved at
 first load; synchronous inputs may precede the editor microtask, which
 runs before the next I/O event. No fairness or progress assumption.
***************************************************************************)
EXTENDS Integers, Sequences                                                 \* synth: arithmetic and request histories
CONSTANTS MaxLists, MaxReads                                                \* synth: bound new requests, never their replies
VARIABLE s                                                                  \* synth: one panel, pending promises and observations

Init == s = [closed |-> FALSE,                                              \* src: let closed = false;
             selected |-> 2, open |-> 0, file |-> 0, files |-> <<>>,         \* synth: last step selected, no preview
             readRequest |-> 0, reading |-> 0,                              \* src: let readRequest = 0;
             accepted |-> [t \in 1..2 |-> [id |-> 0, files |-> <<>>]],       \* synth: last accepted list per step
             lists |-> <<>>, reads |-> <<>>,                                \* synth: no requests; zero denotes absent ID
             editor |-> 0, dispatched |-> FALSE, sent |-> ""]               \* synth: read ID at keypress and observed editor argument

Target(p) == p.lists[p.open].target                                        \* src: const { target } = current;
Results(t) == LET a == IF t = 1 THEN "a" ELSE "c"                          \* synth: disjoint representative paths per step
                  b == IF t = 1 THEN "b" ELSE "d"                          \* synth: either or both files can exist
              IN {<<>>, <<a>>, <<b>>, <<a,b>>}                             \* synth: openableFiles excludes missing files
Clamp(i, n) == IF i < 0 \/ n = 0 THEN 0 ELSE IF i >= n THEN n-1 ELSE i     \* synth: zero-based index in n entries, or 0 when empty

Show ==                                                                     \* src: const show = async (target: Openable) => {
    /\ Len(s.lists) < MaxLists                                              \* synth: bound fresh opens only
    /\ s' = [s EXCEPT !.readRequest = @ + 1,                               \* src: readRequest++;
                      !.open = Len(s.lists) + 1, !.file = 0, !.files = <<>>, \* src: open = { target, preview: initial, scroll: 0, file: 0, files: undefined };
                      !.lists = Append(@, [target |-> s.selected, pending |-> TRUE])]  \* src: void loadFiles(open);

Refresh ==                                                                  \* src: if (open !== undefined) void loadFiles(open);
    /\ ~s.closed /\ s.open # 0 /\ Len(s.lists) < MaxLists                  \* synth: a watcher load for the same opening
    /\ s' = [s EXCEPT !.lists = Append(@, [target |-> Target(s), pending |-> TRUE])]  \* src: current.request = new AbortController();

Pick(p, fs) ==                                                              \* synth: path equality includes the fixed anchor
  LET found == {j \in DOMAIN fs : p.file + 1 \in DOMAIN p.files /\ fs[j] = p.files[p.file + 1]}  \* src: const chosen = openableFiles(current.files)[current.file];
  IN IF found = {} THEN Clamp(p.file, Len(fs)) ELSE (CHOOSE j \in found : TRUE) - 1  \* src: current.file = index >= 0 ? index : Math.max(0, Math.min(current.file, next.length - 1));

ListReply(i, ok, files) ==                                                  \* src: const files = await stepFiles(at, target, signal).catch(() => undefined);
    /\ s.lists[i].pending                                                   \* synth: settle once
    /\ LET t == s.lists[i].target                                           \* synth: step captured at invocation
           p == [s EXCEPT !.lists[i].pending = FALSE]                       \* synth: retired even if ignored
           fs == IF ok THEN files ELSE <<>>                                 \* src: const next = openableFiles(files);
       IN s' = IF s.closed \/ s.open = 0 \/ i # Len(s.lists) THEN p         \* src: if (closed || current !== open || signal.aborted) return;
               ELSE [p EXCEPT !.files = fs,                                 \* src: current.files = files;
                              !.file = Pick(s, fs),                         \* synth: preserve the selected path where possible
                              !.accepted[t] = [id |-> i, files |-> fs]]    \* synth: record provenance of this assignment

Read(n) ==                                                                  \* synth: n = 0 for Enter, otherwise one-based digit
    /\ Len(s.reads) < MaxReads                                              \* synth: bound fresh reads only
    /\ LET fs == s.files                                                    \* src: const files = openableFiles(open.files);
           k == IF n = 0 THEN Clamp(s.file, Len(fs)) ELSE n-1               \* src: const chosen = files[Math.min(open.file, files.length - 1)];
           job == [open |-> s.open, path |-> fs[k+1],                       \* src: const read = async (file: StepFile) => {
                   request |-> s.readRequest + 1, pending |-> TRUE]         \* src: const request = ++readRequest;
       IN /\ k+1 \in DOMAIN fs                                              \* synth: chosen file exists
          /\ s' = [s EXCEPT !.file = IF n = 0 THEN @ ELSE k,                \* src: open.file = files.indexOf(file);
                            !.readRequest = job.request, !.reads = Append(@, job)]  \* src: const view = await readFileView(at, file);

ReadReply(i, ok) ==                                                         \* synth: file view or undefined
    /\ s.reads[i].pending                                                   \* synth: settle once
    /\ LET p == [s EXCEPT !.reads[i].pending = FALSE]                       \* synth: retired even if ignored
       IN s' = IF s.closed \/ ~ok \/ s.open = 0 \/ s.reads[i].request # s.readRequest THEN p  \* src: if (closed || view === undefined || open === undefined || request !== readRequest) return;
               ELSE [p EXCEPT !.reading = i]                               \* synth: read ID identifies the installed view

Back == IF s.reading # 0 THEN s' = [s EXCEPT !.reading = 0]                \* src: reading = undefined;
        ELSE s' = [s EXCEPT !.readRequest = @ + 1,                          \* src: readRequest++;
                            !.open = 0, !.file = 0, !.files = <<>>]         \* src: open = undefined;
Move(d) == IF s.open = 0 THEN s' = [s EXCEPT !.selected = 1 + Clamp(@ - 1 + d, 2)]  \* src: selected = keys[Math.max(0, Math.min(keys.length - 1, at + by))];
           ELSE s' = [s EXCEPT !.file = Clamp(@ + d, Len(s.files))]        \* src: open.file = Math.max(0, Math.min(files.length - 1, open.file + (key === "down" ? 1 : -1)));
PressEditor == s.editor = 0 /\ s' = [s EXCEPT !.editor = s.reading]         \* src: const { path, firstLine } = reading.view;
Keys ==                                                                     \* src: handleInput(data) {
    \/ s' = [s EXCEPT !.closed = TRUE]                                      \* src: closed = true;
    \/ CASE s.reading # 0 -> Back \/ PressEditor                            \* src: if (reading !== undefined) {
         [] s.open # 0 ->                                                   \* src: if (open !== undefined) {
              \/ Back                                                       \* src: if (host.isClose(data)) {
              \/ \E d \in {-1,1} : Move(d)                                 \* synth: scroll instead when no files, invisible here
              \/ \E n \in 0..Len(s.files) : Read(n)                         \* synth: Enter or an available digit
         [] OTHER ->                                                        \* synth: checklist
              \/ Show                                                       \* src: void show(target);
              \/ \E d \in {-1,1} : Move(d)                                 \* src: move(key === "down" ? 1 : -1);

EditorPending == s.editor # 0 /\ ~s.dispatched                              \* src: void root.then(at => {
Dispatch == s' = [s EXCEPT !.dispatched = TRUE,                             \* synth: observe host call even if disposed
                  !.sent = s.reads[s.editor].path]                          \* src: openInEditor(join(at, path), firstLine);
Next ==                                                                     \* synth: no fairness
    \/ IF s.closed THEN UNCHANGED s ELSE Keys                               \* synth: synchronous inputs can precede the callback
    \/ IF EditorPending THEN Dispatch                                       \* synth: microtask before next I/O event
       ELSE \/ Refresh                                                      \* synth: completed watcher load
            \/ \E i \in DOMAIN s.lists :                                    \* synth: asynchronous file-list completion
                    \/ ListReply(i, FALSE, <<>>)                            \* synth: undefined or rejected
                    \/ \E fs \in Results(s.lists[i].target) : ListReply(i, TRUE, fs)  \* synth: successful list
            \/ \E i \in DOMAIN s.reads, ok \in BOOLEAN : ReadReply(i, ok)   \* synth: asynchronous file completion
=============================================================================
