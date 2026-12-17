--------------------- MODULE StatusLineEligibility ---------------------
\* synth: One serial offer on a fresh profile (possibly a remembered no), or one OpenCode call.
\* synth: Stable, distinct paths. A link has one fixed target. No JSONC siblings, crashes or failed writes.
\* synth: A read includes resolution and link inspection. An interactive answer is yes; the reread sees the same file.
\* synth: Only Copilot varies platform. Commands reduce to percent presence, files to link and body, records to kind.
EXTENDS Naturals, Sequences                                              \* synth: file order
VARIABLES req, entry, disk, phase, i, fault, asked, rec, result          \* synth: call, read cursor and observations
vars == <<req, entry, disk, phase, i, fault, asked, rec, result>>       \* synth: all state

Settings == [link : BOOLEAN, body : {"gone", "empty", "invalid", "unreadable"}]  \* synth: gone through a link is not an absent path
Plugins == Settings \cup [link : BOOLEAN, body : {"kit"}]             \* synth: plugin list can already contain the URL
Offers == [route : {"claude", "copilot", "droid", "winCopilot"},       \* synth: three sh routes and one cmd route
           percent : BOOLEAN, mode : {"yes", "no", "prior", "skip", "ask"}, dry : BOOLEAN]  \* synth: status line options
OpenCode == [route : {"install", "uninstall"}, percent : {FALSE}, mode : {"none"}, dry : BOOLEAN]  \* synth: no command or consent
Count == CASE req.route = "install" -> 2                               \* src: const files = [openCodeConfig(machine, "opencode"), openCodeConfig(machine, "tui")];
           [] req.route = "uninstall" -> 3                             \* src: const files = [openCodeConfig(machine, "opencode"), openCodeConfig(machine, "tui"), openCodeConfig(machine, "cli")];
           [] OTHER -> 1                                                \* src: const file = agent.statusLine.settings(machine);

Start(r, files) ==                                                      \* synth: replay supplies one request and observation
    /\ req = r /\ entry = files /\ disk = files                         \* synth: no outside edits
    /\ phase = "start" /\ i = 1 /\ fault = 0                           \* synth: zero means no read error
    /\ asked = FALSE /\ result = "pending"                              \* synth: no reply yet
    /\ rec = IF r.mode = "prior" THEN "declined" ELSE "none"           \* src: const record = state.statusLine?.[agent.id];
Init == /\ req \in Offers \cup OpenCode                                \* synth: choose a single call
        /\ entry \in (IF req \in Offers THEN [1..1 -> Settings] ELSE [1..3 -> Plugins])  \* synth: observe cli.json even for install
        /\ Start(req, entry)                                             \* synth: initialize the call

Reply(r) == phase' = "done" /\ result' = r                             \* synth: result category, not a write flag
Go(p) == phase' = p /\ UNCHANGED result                                 \* synth: internal step
Begin == /\ phase = "start"                                             \* synth: editFor builds the command before reading
         /\ IF req.route = "winCopilot" /\ req.percent                 \* src: if (shell === "cmd") return machine.command.includes("%") ? undefined : `"${machine.command}"${words}`;
            THEN Reply("percent")                                       \* src: if (command === undefined) return { keep: noCommand(agent, machine) };
            ELSE Go("read")                                             \* src: const settings = readSettings(file);
         /\ UNCHANGED <<i, fault, asked, rec, disk>>                      \* synth: no I/O yet

Problem(f) == IF f.body = "gone" THEN f.link ELSE f.body \in {"invalid", "unreadable"}  \* src: if (lstatSync(path, { throwIfNoEntry: false })?.isSymbolicLink() !== true || existsSync(path)) return undefined;
Read == /\ phase = "read"                                               \* synth: one settings file per step
        /\ fault' = IF fault = 0 /\ Problem(disk[i]) THEN i ELSE fault  \* src: const problem = files.find(file => "ok" in file);
        /\ IF i < Count THEN i' = i + 1 /\ Go("read")                  \* synth: OpenCode evaluates the whole array
           ELSE i' = 1 /\ Go("decide")                                 \* synth: start edits at the first file
        /\ UNCHANGED <<asked, rec, disk>>                                 \* synth: preflight only

Decide == /\ phase = "decide"                                            \* synth: status-line.ts:174-192 and agents.ts:612-625
          /\ IF req.mode = "no" \/ (req.mode # "yes" /\ rec = "declined") THEN Reply("declined")  \* src: if (choice === "no" || (choice === undefined && record !== undefined && "declined" in record)) return { ok: true, done: "no status line, as you chose" };
             ELSE IF req.mode = "skip" THEN Reply("skip")                \* src: if (choice === undefined && ask === undefined) return { ok: true, done: undefined };
             ELSE IF fault # 0 THEN Reply(IF disk[fault].body = "gone" THEN "dangling" ELSE disk[fault].body)  \* src: if ("problem" in edit) return { ok: false, why: edit.problem };
             ELSE IF req.mode = "none" THEN Go("plugin")                 \* src: const added = files.map(file => "path" in file && addOpenCodePlugin(machine, file));
             ELSE IF req.dry THEN Reply(IF req.mode = "yes" THEN "wouldAdd" ELSE "wouldAsk")  \* src: return { ok: true, done: choice === "yes" ? "status line would be added" : "would ask about the status line" };
             ELSE Go(IF req.mode = "ask" THEN "ask" ELSE "record")       \* src: if (choice === undefined) {
          /\ UNCHANGED <<i, fault, asked, rec, disk>>                      \* synth: no edits yet
Ask == /\ phase = "ask" /\ asked' = TRUE /\ Go("record")               \* src: const answer = await ask!(question(agent, file, edit.kept !== undefined));
       /\ UNCHANGED <<i, fault, disk, rec>>                               \* synth: stable profile, affirmative answer
Record == /\ phase = "record" /\ Go("write")                            \* src: saveState(machine, state);
          /\ rec' = IF disk[1].body = "gone" THEN "created" ELSE "edited"  \* src: created: settings.text === null,
          /\ UNCHANGED <<i, fault, asked, disk>>                           \* synth: record first
Write == /\ phase = "write" /\ Reply("added")                           \* src: return { ok: true, done: "status line added" };
         /\ disk' = [disk EXCEPT ![1].body = "kit"]                      \* src: writeAtomically(edit.path, edit.after);
         /\ UNCHANGED <<i, fault, asked, rec>>                             \* synth: write through resolved path

Change(f) == (f.body = "kit") = (req.route = "uninstall")              \* synth: add if absent, remove if present
Plugin == /\ phase = "plugin"                                            \* synth: one OpenCode list per step
          /\ disk' = IF req.dry \/ ~Change(disk[i]) THEN disk            \* src: if (!machine.dryRun) writeAtomically(file.path, jsonLike(file.text, { ...file.config, [file.key]: [...plugins, entry] }));
                     ELSE [disk EXCEPT ![i].body = IF req.route = "install" THEN "kit" ELSE "empty"]  \* synth: edit the list at the resolved path
          /\ IF i < Count THEN i' = i + 1 /\ Go("plugin")               \* synth: next list
             ELSE /\ UNCHANGED i                                          \* synth: all lists visited
                  /\ LET changed == \E j \in 1..Count : Change(entry[j])  \* synth: includes changes previewed only
                     IN Reply(IF req.route = "install"                   \* synth: each method has its own replies
                              THEN IF changed THEN "installed" ELSE "already"  \* src: return done(added.includes(true) ? "installed" : "already in the plugin list");
                              ELSE IF changed THEN "removed" ELSE "nothing")   \* src: return done(removed.includes(true) ? "removed" : "nothing to remove");
          /\ UNCHANGED <<fault, asked, rec>>                              \* synth: no status line offer
Next == /\ UNCHANGED <<req, entry>>                                       \* synth: immutable call inputs
        /\ (Begin \/ Read \/ Decide \/ Ask \/ Record \/ Write \/ Plugin      \* synth: one step of one call
            \/ (phase = "done" /\ UNCHANGED vars))                        \* synth: only a returned call can stop
Spec == Init /\ [][Next]_vars                                            \* synth: safety only
=========================================================================
