--------------------------- MODULE ReceiptUpdates ---------------------------
(***************************************************************************
 receipts.ts issueReceipt, progress-record.ts writeState and holdingStateLock.
 Two gate completions in one project share a valid version-3 receipt and a
 stable lock file. Keys 1 and 2 stand for normalized target sets; 3 is never
 requested. All three start with a pass. Project to a map: no order, parse
 errors, duplicates or eviction (three keys, below the 64-run limit).

 Each completion samples an independent timestamp, 1 or 2, before any await.
 Both orders and ties are possible, irrespective of scheduling. Valid exits,
 no cancellation. before is omitted or the starting fingerprint (current,
 other, or empty). Each pass's lookup is current or unreadable; a failure
 bypasses the lookup. Prepare takes the environment's lookup result before
 requesting the lock. No model of Git, hash collisions or file changes
 after sampling. Private awaits before lock acquisition are one delay. Lock
 contention can stutter; no timeout, crash, external writer or fairness.
 Model a replace that succeeds or throws BEFORE publication. Not read errors,
 post-publication errors or durability. A failed write can leave an old pass.
***************************************************************************)
EXTENDS Naturals, Sequences                                                \* synth: finite numbers and publication order
VARIABLES jobs, disk, published                                             \* synth: issuers, one receipt and an observer's log
vars == <<jobs, disk, published>>                                          \* synth: all state
Writers == 1..2                                                           \* synth: two independent issueReceipt calls
Inputs == [key : 1..2, exitCode : 0..1, at : 1..2,                         \* synth: pass or failure, two timestamp ranks
           before : {"omitted", "current", "other", ""}, now : {"current", ""}] \* synth: abstract starting and ending fingerprints
Calls == {c \in Inputs : c.exitCode = 0 \/ c.now = ""}                   \* src: const now = completedFailure ? "" : await worktreeState(root, signal) ?? "";
Init ==                                                                   \* synth: all three targets previously passed
    /\ disk = [k \in 1..3 |-> [exitCode |-> 0, at |-> 0, proof |-> TRUE]] \* synth: prior runs carry fingerprints
    /\ jobs = [i \in Writers |-> [pc |-> "start", result |-> "pending",   \* synth: no completion yet
          call |-> [key |-> 0, exitCode |-> 0, at |-> 0],                 \* synth: key zero is not a target
          stable |-> FALSE, skip |-> FALSE, next |-> <<>>, reply |-> "pending"]] \* synth: private fields populated on continuation
    /\ published = <<>>                                                   \* synth: successful replacements since Init

Complete(i, c) ==                                                         \* src: const at = new Date().toISOString();
    /\ jobs' = [jobs EXCEPT ![i].call = c, ![i].pc = "prepare"]           \* synth: remember the original invocation and timestamp
    /\ UNCHANGED <<disk, published>>                                      \* synth: not yet a writer
Prepare(i) ==                                                             \* src: const now = completedFailure ? "" : await worktreeState(root, signal) ?? "";
    /\ jobs[i].pc = "prepare"                                              \* synth: no shared receipt access during fingerprinting
    /\ LET c == jobs[i].call                                              \* synth: lookup has settled or was bypassed
           matches == c.exitCode = 0 /\ c.before # "" /\ c.before = c.now \* synth: currentProof requires a pass and equal nonempty fingerprints
       IN jobs' = [jobs EXCEPT ![i].pc = "wait",                          \* src: const written = await writeState(root, receiptName(backend, tool), text => {
            ![i].stable = c.before = "omitted" \/ matches]                 \* src: const stable = before === undefined || currentProof(exitCode, before, now);
    /\ UNCHANGED <<disk, published>>                                      \* synth: ready to try the receipt lock
Held == {i \in Writers : jobs[i].pc \in {"read", "write", "release"}}     \* synth: from successful installLockTry until closeSync
Acquire(i) ==                                                             \* src: return await holdingStateLock(files, `${path}.lock`, async () => {
    /\ jobs[i].pc = "wait"                                                 \* synth: either contender may win
    /\ Held = {}                                                          \* src: held = native.installLockTry(fd);
    /\ jobs' = [jobs EXCEPT ![i].pc = "read"]                             \* src: if (held) return await work();
    /\ UNCHANGED <<disk, published>>                                      \* synth: no read until acquired

Read(i) ==                                                                \* src: const current = await files.read(path);
    /\ jobs[i].pc = "read"                                                 \* synth: read completes and runs the synchronous callback
    /\ LET c == jobs[i].call                                              \* src: const key = targetsKey(run.targets);
           old == disk[c.key]                                             \* src: const earlier = parseReceipt(text, backend, tool)?.runs ?? [];
           skip == c.exitCode = 0 /\ old.exitCode # 0 /\ old.at > c.at    \* src: if (exitCode === 0 && earlier.some(other => other.exitCode !== 0 && other.at > at && targetsKey(other.targets) === key)) return undefined;
           run == [exitCode |-> c.exitCode, at |-> c.at,                  \* src: const run: ReceiptRun = { exitCode, worktree, targets: [...targets], at };
                   proof |-> c.exitCode = 0 /\ jobs[i].stable /\ c.now # ""] \* src: const worktree = recordedWorktree(exitCode, stable ? now : "") || undefined;
           updated == [disk EXCEPT ![c.key] = run]                        \* src: const runs = [run, ...earlier.filter(other => targetsKey(other.targets) !== key)].slice(0, keptRuns);
       IN jobs' = [jobs EXCEPT ![i].pc = "write",                         \* synth: private replacement based on this snapshot
            ![i].skip = skip, ![i].next = updated]                       \* src: const updated = text(current?.text);
    /\ UNCHANGED <<disk, published>>                                      \* synth: not published yet
Write(i, ok) ==                                                           \* src: if (updated === undefined) return false;
    /\ jobs[i].pc = "write"                                                \* synth: callback has settled
    /\ LET j == jobs[i] IN                                                \* synth: consume the private result
       /\ ok \/ ~j.skip                                                   \* synth: only an attempted replace can fail here
       /\ disk' = IF ok /\ ~j.skip THEN j.next ELSE disk                  \* src: await files.replace(path, Buffer.from(updated));
       /\ published' = IF ok /\ ~j.skip THEN Append(published, i) ELSE published \* synth: record the successful file operation, not its contents
       /\ jobs' = [jobs EXCEPT ![i].pc = "release",                       \* synth: work settles before the lock is released
             ![i].result = IF j.skip THEN "skipped" ELSE IF ok THEN "written" ELSE "error"] \* synth: writeState returns false or true, or throws
Release(i) ==                                                             \* src: closeSync(fd);
    /\ jobs[i].pc = "release"                                              \* synth: finally runs on all three paths
    /\ LET j == jobs[i] IN                                                \* synth: keep the publication separate from the caller's reply
       jobs' = [jobs EXCEPT ![i].pc = "done",                             \* synth: the issueReceipt promise settles
            ![i].reply = IF j.result = "error" THEN "threw"               \* synth: exceptions propagate
                         ELSE j.result = "written" /\ j.stable]           \* src: return written && stable;
    /\ UNCHANGED <<disk, published>>                                      \* synth: lock release does not change the file

Step(i) ==                                                                \* synth: one issuer advances
    \/ /\ jobs[i].pc = "start"                                            \* synth: only choose new inputs on entry
       /\ \E c \in Calls : Complete(i, c)                                 \* synth: sample at the gate's completion, not at replacement
    \/ Prepare(i) \/ Acquire(i) \/ Read(i) \/ Release(i)                     \* synth: independently scheduled continuations
    \/ \E ok \in BOOLEAN : Write(i, ok)                                   \* synth: a pre-publication failure is possible
Done == \A i \in Writers : jobs[i].pc = "done"                            \* synth: both calls settled
Next == (\E i \in Writers : Step(i)) \/ (Done /\ UNCHANGED vars)          \* synth: idle only at the end for deadlock checking
Spec == Init /\ [][Next]_vars                                             \* synth: no fairness
=============================================================================
