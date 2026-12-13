--------------------------- MODULE StatusLine ---------------------------
(***************************************************************************
 packages/setup/src/status-line.ts. One agent off Windows. A is the first
 settings path, B a distinct path, absent or a copy of A. At most one retry after
 an addition, then one restore. Each file is absent, unreadable as JSON,
 empty, or holds one of four commands. padded1 and padded2 are kit1 and kit2
 with user-edited options. extra marks a theme added before or after renewal.
 written is the whole file as a fingerprint; no formatting-only edits or
 collisions. Only mine matches the single original saved command. link is a
 link at that file, not a linked parent. A mismatched listing is
 an input, not a model of path resolution, JSON serialization or links.
 A later offer for another pdd-kit command renews setup's own line without
 asking, carrying the record's created, before and original forward.
 Calls run alone. A saved command can appear during either prompt reply;
 the line may change on yes. Record and profile stay fixed during a call.
 No other interference, I/O failures, thrown exceptions or crashes.
 Writes succeed separately. The record is the state argument: saveState
 persists it on offer. The caller's save after restore is outside this unit.
 Replies classify the main outcome, not message text or cleanup suffixes.
***************************************************************************)
VARIABLES disk, initial, entry, req, phase, asked, result  \* synth: live state, initial and latest snapshots, arguments, control and reply
vars == <<disk, initial, entry, req, phase, asked, result>>  \* synth: state tuple
File(line) == [line |-> line, extra |-> FALSE]  \* synth: settings with no later edit
NoRecord(kind) == [kind |-> kind, file |-> "A", created |-> FALSE, before |-> "empty", wrote |-> "empty", written |-> File("missing"), original |-> FALSE]  \* synth: absent or declined
Request(file, mode, dry, cmd, again, bound) ==  \* synth: mode distinguishes flags, no terminal and two prompt replies
    [file |-> file, mode |-> mode, dry |-> dry, cmd |-> cmd, again |-> again, bound |-> bound]  \* synth: bound abstracts listed === bindingOf(record)
Modes == {"yes", "no", "skip", "askYes", "askNo"}  \* synth: offer arguments
Start(d, r) ==  \* synth: one call on the supplied state
    /\ disk = d /\ initial = d /\ entry = d /\ req = r /\ asked = FALSE /\ result = "pending"  \* synth: read snapshot
    /\ phase = IF r.mode = "restore" THEN "binding" ELSE "offer"  \* synth: dispatch
Init ==  \* synth: first offer, no managed setting yet
    \E line \in {"missing", "empty", "mine", "bad"}, kind \in {"none", "declined"}, saved \in {"missing", "changed"}, mode \in Modes, dry \in BOOLEAN :  \* synth: inputs
        Start([A |-> File(line), B |-> File("missing"), rec |-> NoRecord(kind), saved |-> saved],  \* synth: state at first setup
              Request("A", mode, dry, "kit1", FALSE, FALSE))  \* synth: original command path

Call(d, r) ==  \* synth: start the next call with fresh arguments and read snapshot
    /\ disk' = d /\ initial' = d /\ entry' = d /\ req' = r /\ asked' = FALSE /\ result' = "pending"  \* synth: environment at entry
    /\ phase' = IF r.mode = "restore" THEN "binding" ELSE "offer"  \* synth: dispatch
Retry ==  \* synth: second offer after an addition
    /\ phase = "offered" /\ result = "added" /\ ~req.again  \* synth: at most two offers
    /\ \E file \in {"A", "B"}, mode \in Modes, cmd \in {"kit1", "kit2"}, dry \in BOOLEAN,  \* synth: same or changed command path
          current \in {disk.A, File("empty"), File("padded1"), [disk.A EXCEPT !.extra = TRUE]},  \* synth: clear the line, change its padding or add a theme
          saved \in {disk.saved, "missing", "changed", "link"} :  \* synth: removal, replacement or a newly appeared command
        \E other \in (IF file = "B" THEN {disk.B, disk.A} ELSE {disk.B}) :  \* synth: another profile can have an identical setting
            Call([disk EXCEPT !.A = current, !.B = other, !.saved = saved], Request(file, mode, dry, cmd, TRUE, FALSE))  \* synth: edits precede the new call

ListAndRestore ==  \* synth: settings and saved command may have changed since the offer
    /\ phase = "offered"  \* synth: restore takes the current record
    /\ \E now \in {disk.A, File("missing"), File("empty"), File("theirs"), File("bad"), [disk.A EXCEPT !.extra = ~@],  \* synth: edit a setting, toggle a theme, remove or break the file
               IF disk.A.line = "kit2" THEN [disk.A EXCEPT !.line = "padded2"] ELSE disk.A},  \* synth: change only the new line's options
          saved \in {disk.saved, "missing", "changed", "link"}, dry \in BOOLEAN, bound \in BOOLEAN :  \* synth: changed command, linked file, dry run, listing mismatch
        /\ (now.line \notin {"missing", "bad"} \/ ~now.extra)  \* synth: unrelated edits to readable settings only
        /\ Call([disk EXCEPT !.A = now, !.saved = saved], Request(disk.rec.file, "restore", dry, "", FALSE, bound))  \* synth: call with the listing comparison

Current == disk[req.file]  \* src: const current = settings.config.statusLine;
Before == IF Current.line = "missing" THEN "empty" ELSE Current.line  \* src: if ((error as NodeJS.ErrnoException).code === "ENOENT") return { path, text: null, config: {} };
Go(p) == phase' = p /\ UNCHANGED result  \* synth: no reply yet
Finish(p, r) == phase' = p /\ result' = r  \* synth: classify the return
Return(r) == Finish("offered", r) /\ UNCHANGED disk  \* synth: setup returns without a write
ReadOffer ==  \* src: let edit = editFor(agent, machine, file);
    /\ phase \in {"offer", "reread"} /\ UNCHANGED asked  \* src: edit = editFor(agent, machine, file);
    /\ CASE Current.line = req.cmd \/ (Current.line = "padded1" /\ req.cmd = "kit1") -> Return("set")  \* src: if (isObject(current) && current.command === command) return { set: true };
         [] OTHER ->  \* synth: preserve early return order
             IF phase = "offer" /\ disk.rec.kind = "live" /\ disk.rec.file = req.file /\ Current.line = disk.rec.wrote /\ req.mode # "no"  \* src: if (!("problem" in edit) && edit.renews !== undefined && choice !== "no") return renewStatusLine(agent, machine, state, file, edit, edit.renews);
                THEN Go("renew") /\ UNCHANGED disk  \* synth: setup's own earlier line, for another pdd-kit
             ELSE IF req.mode = "no" \/ (req.mode # "yes" /\ disk.rec.kind = "declined") THEN Return("declined")  \* src: if (choice === "no" || (choice === undefined && record !== undefined && "declined" in record)) return { ok: true, done: "no status line, as you chose" };
             ELSE IF req.mode = "skip" THEN Return("skip")  \* src: if (choice === undefined && ask === undefined) return { ok: true, done: undefined };
             ELSE IF Current.line = "bad" THEN Return("problem")  \* src: if ("problem" in edit) return { ok: false, why: edit.problem };
             ELSE IF asked /\ Before # (IF initial[req.file].line = "missing" THEN "empty" ELSE initial[req.file].line)  \* src: if (!same(offered.before, edit.before)) {
                  THEN Return("stale")  \* synth: no consent to a different setting
             ELSE Go(IF asked THEN "save" ELSE "profile") /\ UNCHANGED disk  \* synth: rechecked the saved command before rereading
Profile ==  \* synth: compare the two resolved paths
    /\ phase = "profile" /\ UNCHANGED asked  \* synth: before the prompt
    /\ IF disk.rec.kind = "live" /\ disk.rec.file # req.file THEN Return("other")  \* src: if (record !== undefined && "settings" in record && realPath(record.settings) !== realPath(file)) {
       ELSE Go("present") /\ UNCHANGED disk  \* synth: continue to saved file check
Present ==  \* synth: check the agent's single saved command
    /\ phase = "present" /\ UNCHANGED disk  \* synth: no changes here
    /\ IF disk.saved # "missing" THEN Return("saved") /\ UNCHANGED asked  \* src: if (present(saved)) return { ok: true, done: keepSaved };
       ELSE IF req.dry THEN Return("dry") /\ UNCHANGED asked  \* src: if (machine.dryRun) {
       ELSE IF req.mode = "yes" THEN Go("save") /\ UNCHANGED asked  \* src: if (choice === undefined) {
       ELSE Go("ask") /\ asked' = TRUE  \* src: const answer = await ask!(question(agent, file, edit.kept !== undefined));
Answer ==  \* synth: environment while waiting for the answer
    /\ phase = "ask" /\ UNCHANGED <<initial, req, asked>>  \* synth: retain the offer for comparison
    /\ \E now \in (IF req.mode = "askYes" THEN {Current, File("mine"), File("empty"), File("bad"), File(req.cmd)} ELSE {Current}),  \* synth: line at reread
          saved \in {"missing", "changed"} : disk' = [disk EXCEPT ![req.file] = now, !.saved = saved]  \* synth: a command may have appeared
    /\ entry' = disk' /\ Go("recheck")  \* synth: no setup writes yet
Recheck ==  \* synth: the profile and record are stable in this model
    /\ phase = "recheck" /\ UNCHANGED asked  \* synth: one prompt only
    /\ IF disk.saved # "missing" THEN Return("saved")  \* src: if (present(saved)) return { ok: true, done: keepSaved };
       ELSE IF req.mode = "askNo" THEN  \* src: if (!/^y(es)?$/i.test(answer.trim())) {
           /\ disk' = IF disk.rec.kind = "none" THEN [disk EXCEPT !.rec = NoRecord("declined")] ELSE disk  \* src: if (record === undefined) {
           /\ Finish("offered", "declined")  \* src: return { ok: true, done: "no status line, as you chose" };
       ELSE Go("reread") /\ UNCHANGED disk  \* src: edit = editFor(agent, machine, file);
SaveCommand ==  \* src: if (edit.kept) {
    /\ phase = "save" /\ UNCHANGED asked /\ Go("record")  \* synth: only a personal command is wrapped
    /\ disk' = IF Current.line = "mine" THEN [disk EXCEPT !.saved = "mine"] ELSE disk  \* src: writeAtomically(saved, edit.kept, ownerOnly);
Record ==  \* src: state.statusLine = {
    /\ phase = "record" /\ UNCHANGED asked /\ Go("write")  \* src: saveState(machine, state);
    /\ disk' = [disk EXCEPT !.rec = [kind |-> "live", file |-> req.file,  \* src: settings: file,
                     created |-> Current.line = "missing", before |-> Before,  \* src: created: edit.created,
                     wrote |-> req.cmd, written |-> File(req.cmd), original |-> Current.line = "mine"]]  \* src: ...(edit.kept ? { original: sha256(edit.kept) } : {}),
Write ==  \* synth: file hash represented by File(req.cmd)
    /\ phase = "write" /\ UNCHANGED asked /\ Finish("offered", "added")  \* src: return { ok: true, done: "status line added" };
    /\ disk' = [disk EXCEPT ![req.file] = File(req.cmd)]  \* src: writeAtomically(edit.path, edit.after);

CheckRenewal ==  \* src: const saved = originalFile(machine, agent);
    /\ phase = "renew" /\ UNCHANGED asked  \* synth: no prompt for setup's own line
    /\ IF ~disk.rec.original /\ disk.saved # "missing" THEN Return("saved")  \* src: if (earlier.original === undefined && present(saved)) {
       ELSE IF disk.rec.original /\ disk.saved # "mine" THEN Return("saved")  \* src: if (bytes === undefined || sha256(bytes) !== earlier.original) return { ok: true, done: `kept your status line: the saved command in ${printedPath(saved)} changed since setup wrote it` };
       ELSE IF req.dry THEN Return("dry")  \* src: if (machine.dryRun) {
       ELSE Go("renewRecord") /\ UNCHANGED disk  \* synth: the record goes first
RenewRecord ==  \* src: state.statusLine = { ...state.statusLine, [agent.id]: { ...earlier, wrote: edit.setting, written: sha256(edit.after) } };
    /\ phase = "renewRecord" /\ UNCHANGED asked /\ Go("renewWrite")  \* src: saveState(machine, state);
    /\ disk' = [disk EXCEPT !.rec.wrote = req.cmd, !.rec.written = [Current EXCEPT !.line = req.cmd]]  \* synth: hash the new bytes; created, before and original carry over
RenewWrite ==  \* src: writeAtomically(edit.path, edit.after);
    /\ phase = "renewWrite" /\ UNCHANGED asked /\ Finish("offered", "renewed")  \* src: return { ok: true, done: "status line updated for this pdd-kit" };
    /\ disk' = [disk EXCEPT ![req.file].line = req.cmd]  \* synth: the file's other settings stay

Binding ==  \* src: const record = recorded(agent, state);
    /\ phase = "binding" /\ UNCHANGED disk  \* synth: no read of settings before the binding check
    /\ IF disk.rec.kind # "live" THEN Finish("restored", "none")  \* src: if (record === undefined) return undefined;
       ELSE IF ~req.bound THEN Finish("restored", "unbound")  \* src: if (listed !== bindingOf(record)) return { ok: true, done: `kept ${printedPath(record.settings)} as it is: setup's record of it, or the file it names, changed after uninstall listed it` };
       ELSE Go("read")  \* src: const now = readSettings(path);
ReadRestore ==  \* synth: canonical equality on the finite settings
    /\ phase = "read" /\ UNCHANGED disk  \* src: const now = readSettings(path);
    /\ IF Current.line = "bad" THEN Finish("restored", "problem")  \* src: if ("problem" in now) return { ok: false, why: `couldn't put back ${agent.label}'s status line: ${now.problem}` };
       ELSE IF Current.line = disk.rec.wrote THEN  \* src: } else if (same(now.config.statusLine, wrote)) {
           IF disk.rec.created /\ ~Current.extra /\ Current = disk.rec.written THEN Go("remove") ELSE Go("put")  \* src: if (same(now.config.statusLine, wrote) && created && onlyStatusLine && now.text !== null && sha256(now.text) === written) {
       ELSE Finish("cleanup", IF Before = disk.rec.before THEN "same" ELSE "changed")  \* src: } else if (same(now.config.statusLine, before)) {
RestoreFile ==  \* synth: dry runs report the same primary outcome
    /\ phase \in {"remove", "put"} /\ phase' = "cleanup"  \* synth: one filesystem mutation
    /\ result' = IF phase = "remove" THEN "removed" ELSE "put"  \* synth: outcome classes
    /\ disk' = IF req.dry THEN disk ELSE IF phase = "remove" THEN [disk EXCEPT ![req.file] = File("missing")]  \* src: if (!machine.dryRun) rmSync(now.path, { force: true });
               ELSE [disk EXCEPT ![req.file].line = disk.rec.before]  \* src: writeAtomically(now.path, jsonLike(now.text ?? "", before === undefined ? rest : { ...now.config, statusLine: before }));
Cleanup ==  \* src: if (original !== undefined && present(saved)) {
    /\ phase = "cleanup" /\ Go("forget")  \* synth: link, changed and missing fail the regular file or hash check
    /\ disk' = IF disk.rec.original /\ disk.saved = "mine" /\ ~req.dry THEN [disk EXCEPT !.saved = "missing"] ELSE disk  \* src: } else if (bytes !== undefined && sha256(bytes) === original) {
Forget ==  \* src: if (!machine.dryRun) {
    /\ phase = "forget" /\ Go("restored")  \* src: return { ok: true, done };
    /\ disk' = IF req.dry THEN disk ELSE [disk EXCEPT !.rec = NoRecord("none")]  \* src: const others = Object.fromEntries(Object.entries(state.statusLine ?? {}).filter(([id]) => id !== agent.id));

OfferStep == (ReadOffer \/ Profile \/ Present \/ Recheck \/ SaveCommand \/ Record \/ Write \/ CheckRenewal \/ RenewRecord \/ RenewWrite) /\ UNCHANGED <<initial, entry, req>>  \* synth: no environment changes
RestoreStep == (Binding \/ ReadRestore \/ RestoreFile \/ Cleanup \/ Forget) /\ UNCHANGED <<initial, entry, req, asked>>  \* synth: uninstall steps
Next == OfferStep \/ Answer \/ Retry \/ ListAndRestore \/ RestoreStep \/ (phase = "restored" /\ UNCHANGED vars)  \* synth: terminal self-loop
Spec == Init /\ [][Next]_vars  \* synth: no fairness
=============================================================================
