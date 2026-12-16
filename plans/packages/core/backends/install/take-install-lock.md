Status: draft

# `takeInstallLock` Specification

| Author(s) | Tags |
| --- | --- |
| Alex Lavaee | `installer`, `cli`, `mcp`, `proof-backends`, `security` |

# Summary

- **What it does:** Takes the lock of installing one tool at one version, and on Windows ends what a killed holder's commands left in its job, before an install runs its own commands.
- **Entrypoints:**
  - `takeInstallLock` → `takeInstallLock`, `jobRecordOf`, `takeover`, `took_lock`, `created`, `opened`, `live`, `ends`, `member`, `limited`, `job_named`, `session_exists`, `opened_pids`, `create_job`, `set_kill_on_close`, `open_job`, `open_process`, `assign`, `active`, `list`, `in_job`, `terminate`, `close`, `query_session`, `list_step`, `add`, `take`, `end_each`: Takes the lock of installing one tool at one version, and on Windows ends what a killed holder's commands left in its job, before an install runs its own commands.

[Module](__plan__.md) · [Research](../../../../../research/packages/core/backends/install/take-install-lock.md) · [Proof strategy](../../../../../research/packages/core/backends/install/take-install-lock.md#proof-strategy) · [Source](../../../../../packages/core/src/backends/install.ts)

[PDD Kit scope and limits](../../../../../research/verification-scope.md) · [InstallLock correspondence](../../../../../research/packages/core/backends/install/installer-exclusion-model.md)

**Conditions and security:** Serialize installers for the same tool and version. Treat an unreadable owner record as unknown, not as permission to proceed.

Related operations: [`pdd-kit tool <backend> <tool>`](../tool-cli/run-tool.md).

## Decisions

[Review: PDD Kit](../../../../../research/verification-scope.md#intent-review).

# Entrypoints

## 1. `takeInstallLock` → [`takeInstallLock`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/install.ts#L559-L833), [`jobRecordOf`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/install-lock-rules.ts#L141-L145), `takeover`, `took_lock`, `created`, `opened`, `live`, `ends`, `member`, `limited`, `job_named`, `session_exists`, `opened_pids`, `create_job`, `set_kill_on_close`, `open_job`, `open_process`, `assign`, `active`, `list`, `in_job`, `terminate`, `close`, `query_session`, `list_step`, `add`, `take`, `end_each`

- **Description:** Takes the lock of installing one tool at one version, and on Windows ends what a killed holder's commands left in its job, before an install runs its own commands.

### Formal Spec

<details>
<summary>Formal spec</summary>

[`install-lock-rules.ts:141-145`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/install-lock-rules.ts#L141-L145)

```typescript
export function jobRecordOf(text: string): JobRecord {
  // The install lock reads a job record as a job only when it has the form an install writes, and anything else but an empty file as unknown
  //@ ensures (\result.kind === 0 <==> text === "") && (\result.kind === 0 || \result.kind === 1 || \result.kind === 2)
  //@ ensures \result.kind === 2 ==> \result.session >= 0 && \result.session <= maxSession() && isJobName(\result.name) && text === decimal(\result.session) + " " + \result.name + "\n"
  //@ ensures forall(s: nat, forall(n: string, s <= maxSession() && isJobName(n) && text === decimal(s) + " " + n + "\n" ==> \result.kind === 2))
```

[`install-lock-rules.ts:166-171`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/install-lock-rules.ts#L166-L171)

```typescript
export function takeover(record: JobRecord, lockPrefix: string, session: number, live: boolean): number {
  // The takeover decision goes on only when no job is recorded or its session is reported gone, asks to end and wait for a same-session job of this lock file, and stops on any other record
  //@ ensures \result === 2 <==> record.kind !== 0 && (record.kind !== 2 || record.name.slice(0, lockPrefix.length) !== lockPrefix)
  //@ ensures \result === 3 <==> record.kind === 2 && record.name.slice(0, lockPrefix.length) === lockPrefix && record.session !== session && live
  //@ ensures \result === 1 <==> record.kind === 2 && record.name.slice(0, lockPrefix.length) === lockPrefix && record.session === session
  //@ ensures \result === 0 <==> record.kind === 0 || record.kind === 2 && record.name.slice(0, lockPrefix.length) === lockPrefix && record.session !== session && !live
```

[`InstallLockSpec.tla:23-24`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/models/tla/InstallLock/InstallLockSpec.tla#L23-L24)

```tla
\* At most one install of a tool at one version writes its folder at a time: a later install starts its command only once nothing an earlier one started runs
OneInstallWrites == Cardinality({q \in Procs : cmd[q]}) <= 1
```

[`install_lock.rs:50-57`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/natives/kernel/src/install_lock.rs#L50-L57)

```rust
pub fn took_lock(answer: LockTry) -> (r: Option<bool>)
    ensures
        // The install lock is reported taken only when the system granted it, and held elsewhere only when the system said another open file holds it
        r == match answer {
            LockTry::Taken => Some(true),
            LockTry::Held => Some(false),
            LockTry::Failed => None::<bool>,
        },
```

[`install_lock.rs:289-292`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/natives/kernel/src/install_lock.rs#L289-L292)

```rust
pub fn created(handle: usize, error: u32) -> (r: JobAnswer)
    ensures
        // A job is reported made by this install only when Windows made it, and there already only when Windows said so
        r == if handle == 0 { JobAnswer::Failed(error) } else if error == ERROR_ALREADY_EXISTS { JobAnswer::There(handle) } else { JobAnswer::Made(handle) },
```

[`install_lock.rs:304-307`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/natives/kernel/src/install_lock.rs#L304-L307)

```rust
pub fn opened(handle: usize, error: u32) -> (r: JobAnswer)
    ensures
        // A recorded job is reported gone only when Windows says no job has its name, and any other failure is an error
        r == if handle != 0 { JobAnswer::There(handle) } else if error == ERROR_FILE_NOT_FOUND { JobAnswer::Missing } else { JobAnswer::Failed(error) },
```

[`install_lock.rs:319-322`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/natives/kernel/src/install_lock.rs#L319-L322)

```rust
pub fn live(answer: Result<(), u32>) -> (r: bool)
    ensures
        // A Windows session is reported gone only when Windows says no session has its id, and live when Windows can't tell
        r == (answer != Err::<(), u32>(ERROR_CTX_WINSTATION_NOT_FOUND)),
```

[`install_lock.rs:331-334`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/natives/kernel/src/install_lock.rs#L331-L334)

```rust
pub fn ends(inside: Option<bool>) -> (r: bool)
    ensures
        // A listed process is ended only when Windows says the process its handle names is in the install's job
        r == (inside == Some(true)),
```

[`install_lock.rs:100-186`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/natives/kernel/src/install_lock.rs#L100-L186)

```rust
pub trait JobSystem {
    /// Whether process handle `process` names a process that is in job `job`, as the system has it now.
    spec fn member(&self, process: usize, job: usize) -> bool;

    /// Whether job `job` has the limit KILL_ON_JOB_CLOSE as the system has it now.
    spec fn limited(&self, job: usize) -> bool;

    /// Whether a job named `name` is there, as the system has it now: some process holds a handle of it.
    spec fn job_named(&self, name: Seq<char>) -> bool;

    /// Whether a Windows session has id `id`, as the system has it now.
    spec fn session_exists(&self, id: u32) -> bool;

    /// The process ids OpenProcess has been called with here, in order.
    spec fn opened_pids(&self) -> Seq<u32>;

    /// CreateJobObjectW of `name`, not inheritable: its handle, 0 when it failed, and GetLastError read right after.
    fn create_job(&mut self, name: &str) -> (r: (usize, u32))
        ensures
            // Note: Making or opening a job changes no job's limits.
            forall|job: usize| #[trigger] final(self).limited(job) == old(self).limited(job),
    ;

    /// SetInformationJobObject of `job`: KILL_ON_JOB_CLOSE as its only limit. `Err` with the error it set when it failed.
    fn set_kill_on_close(&mut self, job: usize) -> (r: Result<(), u32>)
        ensures
            // Note: Once it succeeded, the job is limited.
            r is Ok ==> final(self).limited(job),
    ;

    /// OpenJobObjectW of `name` with JOB_OBJECT_QUERY, not inheritable: its handle, 0 when it failed, and GetLastError
    /// read right after.
    fn open_job(&mut self, name: &str) -> (r: (usize, u32))
        ensures
            // Note: Windows answers ERROR_FILE_NOT_FOUND only when no job has the name.
            r.0 == 0 && r.1 == ERROR_FILE_NOT_FOUND ==> !final(self).job_named(name@),
    ;

    /// OpenProcess of `pid` with `rights`, not inheritable: its handle, `Err` with the error it set when it failed.
    fn open_process(&mut self, pid: u32, rights: u32) -> (r: Result<usize, u32>)
        ensures
            // Note: Each OpenProcess is recorded, in order.
            final(self).opened_pids() == old(self).opened_pids().push(pid),
    ;

    /// AssignProcessToJobObject of `process` into `job`. `Err` with the error it set when it failed.
    fn assign(&mut self, job: usize, process: usize) -> (r: Result<(), u32>);

    /// QueryInformationJobObject's JobObjectBasicAccountingInformation of `job`: its ActiveProcesses, `Err` with the error
    /// it set when it failed.
    fn active(&mut self, job: usize) -> (r: Result<u32, u32>);

    /// QueryInformationJobObject's JobObjectBasicProcessIdList of `job`, in a buffer with room for `room` ids.
    fn list(&mut self, job: usize, room: usize) -> (r: Listed);

    /// IsProcessInJob of `process` and `job`: whether the process is in the job, `None` when the call failed.
    fn in_job(&self, process: usize, job: usize) -> (r: Option<bool>)
        ensures
            // Note: Windows says a process is in a job only when it is.
            r == Some(true) ==> self.member(process, job),
    ;

    /// TerminateProcess of `process`, exit code 1, once the system has said it is in `job`.
    fn terminate(&mut self, process: usize, job: usize)
        requires
            // Note: A process is ended only while it is known to be in the job.
            old(self).member(process, job),
        ensures
            // Note: Ending a process records no open.
            final(self).opened_pids() == old(self).opened_pids(),
    ;

    /// CloseHandle of `handle`, a handle this process opened and hasn't closed.
    fn close(&mut self, handle: usize)
        ensures
            // Note: Closing a handle records no open.
            final(self).opened_pids() == old(self).opened_pids(),
    ;

    /// WTSQuerySessionInformationW of session `id`'s WTSConnectState on the local server, freeing what it allocated:
    /// `Ok` when it answered, `Err` with the error it set when it didn't.
    fn query_session(&mut self, id: u32) -> (r: Result<(), u32>)
        ensures
            // Note: Windows answers ERROR_CTX_WINSTATION_NOT_FOUND only when no session has the id.
            r == Err::<(), u32>(ERROR_CTX_WINSTATION_NOT_FOUND) ==> !final(self).session_exists(id),
    ;
}
```

[`install_lock.rs:472-486`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/natives/kernel/src/install_lock.rs#L472-L486)

```rust
pub fn list_step(listed: &Listed, room: usize) -> (r: ListStep)
    requires
        // The read had room for at least one id.
        room > 0,
    ensures
        // A job's process list is used only when it holds every process the job had at that read, and is read again with more room while it doesn't
        r == if complete(*listed) {
            ListStep::Use
        } else if !listed.read && listed.error != ERROR_MORE_DATA {
            ListStep::Fail(listed.error)
        } else if room == usize::MAX {
            ListStep::Fail(ERROR_MORE_DATA)
        } else {
            ListStep::Grow(more_room(room, listed.assigned))
        },
```

[`install_lock.rs:224-235`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/natives/kernel/src/install_lock.rs#L224-L235)

```rust
    pub fn add(&mut self, handle: usize) -> (r: Option<u32>)
        requires
            // The table is as its functions keep it.
            old(self).wf(),
        ensures
            final(self).wf(),
            // A job opened here gets an id no job opened here has had, which names its handle until it is closed
            r matches Some(id) ==> !old(self)@.contains_key(id) && id == old(self).issued() && final(self).issued() == id + 1 && final(self)@
                == old(self)@.insert(id, handle),
            // Note: no id is given only once every id has been.
            r is None <==> old(self).issued() == u32::MAX,
            r is None ==> final(self)@ == old(self)@ && final(self).issued() == old(self).issued(),
```

[`install_lock.rs:261-270`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/natives/kernel/src/install_lock.rs#L261-L270)

```rust
    pub fn take(&mut self, id: u32) -> (r: Option<usize>)
        requires
            // The table is as its functions keep it.
            old(self).wf(),
        ensures
            final(self).wf(),
            // Closing a job id gives its handle once: the id names no job after
            r == if old(self)@.contains_key(id) { Some(old(self)@[id]) } else { None::<usize> },
            final(self)@ == old(self)@.remove(id),
            final(self).issued() == old(self).issued(),
```

[`install_lock.rs:345-355`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/natives/kernel/src/install_lock.rs#L345-L355)

```rust
pub fn open_job<S: JobSystem>(system: &mut S, table: &mut JobTable, name: &str) -> (r: Result<(u32, bool), JobFail>)
    requires
        // The table is as its functions keep it.
        old(table).wf(),
    ensures
        final(table).wf(),
        // A job this install made is killed with its last handle, and a job that was there keeps the limits it has
        r matches Ok((id, existed)) ==> id == old(table).issued() && final(table)@ == old(table)@.insert(id, final(table)@[id])
            && (existed ==> final(system).limited(final(table)@[id]) == old(system).limited(final(table)@[id]))
            && (!existed ==> final(system).limited(final(table)@[id])),
        r is Err ==> final(table)@ == old(table)@,
```

[`install_lock.rs:522-525`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/natives/kernel/src/install_lock.rs#L522-L525)

```rust
pub fn end_each<S: JobSystem>(system: &mut S, job: usize, ids: &Vec<u32>)
    ensures
        // Every process a complete list names is looked at, once each, in the list's order
        final(system).opened_pids() == old(system).opened_pids() + ids@,
```

</details>

### Formal Model

<details>
<summary>Formal model</summary>

[`InstallLockSpec.tla:23-24`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/models/tla/InstallLock/InstallLockSpec.tla#L23-L24)

```tla
\* At most one install of a tool at one version writes its folder at a time: a later install starts its command only once nothing an earlier one started runs
OneInstallWrites == Cardinality({q \in Procs : cmd[q]}) <= 1
```

[`InstallLockSpec.tla:26-27`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/models/tla/InstallLock/InstallLockSpec.tla#L26-L27)

```tla
\* An install starts its command only while no other install's processes run.
StartsOnlyWhenQuiet == [][\A p \in Procs : ~ran[p] /\ ran'[p] => \A q \in Procs \ {p} : ~cmd[q]]_<<cmd, ran>>
```

[`InstallLockSpec.tla:29-30`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/models/tla/InstallLock/InstallLockSpec.tla#L29-L30)

```tla
\* At most one install holds the lock.
OneHolder == Cardinality({q \in Procs : holdsM[q]}) <= 1
```

[`InstallLockSpec.tla:32-33`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/models/tla/InstallLock/InstallLockSpec.tla#L32-L33)

```tla
\* Once the tool is finished, nothing an install started writes it.
FinishedIsQuiet == folder = "finished" => \A q \in Procs : ~cmd[q]
```

</details>

### Invariants

<details>
<summary>The install lock reads a job record as a job only when it has the form an install writes, and anything else but an empty file as unknown</summary>

```mermaid
flowchart LR
  A["7 Local\\pdd-kit-install-ab-cd-0123456789abcdef + newline"] --> J["job: session 7, that name"]
  B["07 Local\\pdd-kit-install-ab-cd-0123456789abcdef + newline"] --> U["unknown"]
  C["(empty)"] --> N["no job"]
```

**Caption:** A record with the exact form an install writes reads as its job; a leading zero, a session past 4294967295 or a wrong name reads as unknown. Value domain: sessions are the whole numbers Windows gives; strings are proved as Unicode characters, Node reads UTF-16 code units, and every character the rules compare against is ASCII. packages/core/test/install-lock-rules-domain.test.ts reads each contract as JavaScript on astral characters, lone surrogates, a kind-3 record and sessions that aren't whole numbers. The committed test: [`install-lock-rules-domain.test.ts:1-56`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/test/install-lock-rules-domain.test.ts#L1-L56).

**Formal spec**

[`install-lock-rules.ts:141-145`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/install-lock-rules.ts#L141-L145)

```typescript
export function jobRecordOf(text: string): JobRecord {
  // The install lock reads a job record as a job only when it has the form an install writes, and anything else but an empty file as unknown
  //@ ensures (\result.kind === 0 <==> text === "") && (\result.kind === 0 || \result.kind === 1 || \result.kind === 2)
  //@ ensures \result.kind === 2 ==> \result.session >= 0 && \result.session <= maxSession() && isJobName(\result.name) && text === decimal(\result.session) + " " + \result.name + "\n"
  //@ ensures forall(s: nat, forall(n: string, s <= maxSession() && isJobName(n) && text === decimal(s) + " " + n + "\n" ==> \result.kind === 2))
```

[`install-lock-rules.ts:66-68`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/install-lock-rules.ts#L66-L68)

```typescript
export function isJobName(name: string): boolean {
  return name.slice(0, 22) === jobNamePrefix() && jobNameFrom(name, 22, 0, 0);
}
```

[`install-lock-rules.ts:52-59`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/install-lock-rules.ts#L52-L59)

```typescript
export function jobNameFrom(name: string, p: number, part: number, count: number): boolean {
  //@ type p nat
  //@ decreases name.length - p
  if (p >= name.length) return part === 2 && count === 16;
  const c = name.slice(p, p + 1);
  if (isHexDigit(c)) return !(part === 2 && count === 16) && jobNameFrom(name, p + 1, part, count + 1);
  return c === "-" && part < 2 && count > 0 && jobNameFrom(name, p + 1, part + 1, 0);
}
```

[`install-lock-rules.ts:100-104`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/install-lock-rules.ts#L100-L104)

```typescript
export function decimal(n: number): string {
  // Note: the call is the function itself, which the proofs of the functions that call it rely on.
  //@ ensures \result === decimal(n)
  return `${n}`;
}
```

[`install-lock-rules.ts:16-20`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/install-lock-rules.ts#L16-L20)

```typescript
function maxSession(): number {
  // Note: the call is the number itself, which the proofs rely on.
  //@ ensures \result === 4294967295
  return 4294967295;
}
```

[`install-lock-rules.ts:127-134`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/install-lock-rules.ts#L127-L134)

```typescript
export function digitsValueFrom(digits: string, i: number, acc: number): number {
  //@ type i nat
  //@ decreases digits.length - i
  // Note: the call is the function itself, which the proofs of the functions that call it rely on.
  //@ ensures \result === digitsValueFrom(digits, i, acc)
  if (i >= digits.length) return acc;
  return digitsValueFrom(digits, i + 1, acc * 10 + "0123456789".indexOf(digits.slice(i, i + 1)));
}
```

[`install-lock-rules.spec.lean:284-296`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/install-lock-rules.spec.lean#L284-L296)

```lean
theorem record_read (s : Nat) (n : String) (hs : s ≤ 4294967295) (a : Int)
    (h0 : 0 ≤ a) (hle : a ≤ (Pure.decimal s ++ " " ++ n ++ "\n").length)
    (hall : ∀ k : Nat, (k : Int) < a → Pure.isDigit (JSString.slice (Pure.decimal s ++ " " ++ n ++ "\n") (k : Int) ((k : Int) + 1)) = true)
    (hstop : a = (Pure.decimal s ++ " " ++ n ++ "\n").length ∨ ¬Pure.isDigit (JSString.slice (Pure.decimal s ++ " " ++ n ++ "\n") a (a + 1)) = true) :
    a = (Pure.decimal s).length ∧ 1 ≤ a ∧ a ≤ 10 ∧
      JSString.slice (Pure.decimal s ++ " " ++ n ++ "\n") a (a + 1) = " " ∧
      JSString.slice (Pure.decimal s ++ " " ++ n ++ "\n") (((Pure.decimal s ++ " " ++ n ++ "\n").length : Int) - 1) ((Pure.decimal s ++ " " ++ n ++ "\n").length : Int) = "\n" ∧
      JSString.slice (Pure.decimal s ++ " " ++ n ++ "\n") 0 a = Pure.decimal s ∧
      JSString.slice (Pure.decimal s ++ " " ++ n ++ "\n") (a + 1) (((Pure.decimal s ++ " " ++ n ++ "\n").length : Int) - 1) = n := by
  have ha := digits_end (Pure.decimal s) n a (decimal_digits s) h0 hle hall hstop
  have hl := decimal_length s hs
  subst ha
  exact ⟨rfl, by omega, by omega, record_space _ _, record_newline _ _, record_digits _ _, record_name _ _⟩
```

[`install-lock-rules.spec.lean:206-248`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/install-lock-rules.spec.lean#L206-L248)

```lean
theorem record_split (t : String) (a : Int) (h0 : 0 ≤ a)
    (hs : JSString.slice t a (a + 1) = " ") (hn : JSString.slice t ((t.length : Int) - 1) (t.length : Int) = "\n") :
    t = JSString.slice t 0 a ++ " " ++ JSString.slice t (a + 1) ((t.length : Int) - 1) ++ "\n" := by
  obtain ⟨m, rfl⟩ := Int.eq_ofNat_of_zero_le h0
  have hl : t.toList.length = t.length := String.length_toList
  rw [slice_eq_iff _ _ _ _ (by omega) (by omega)] at hs
  have hm : m < t.length := by
    by_contra hc
    rw [List.drop_of_length_le (by omega)] at hs
    simp at hs
  have hn1 : 1 ≤ t.length := by omega
  rw [slice_eq_iff _ _ _ _ (by omega) (by omega)] at hn
  rw [show ((t.length : Int) - 1).toNat = t.length - 1 by omega, Int.toNat_natCast,
    show t.length - (t.length - 1) = 1 by omega] at hn
  rw [show ((m : Int) + 1).toNat - (m : Int).toNat = 1 by omega, Int.toNat_natCast] at hs
  have hm2 : m + 1 ≤ t.length - 1 := by
    by_contra hc
    have : m = t.length - 1 := by omega
    subst this
    rw [hs] at hn
    simp at hn
  rw [← String.toList_inj]
  simp only [String.toList_append, toList_slice _ _ _ (by omega : (0 : Int) ≤ 0) (by omega : (0 : Int) ≤ m),
    toList_slice _ _ _ (by omega : (0 : Int) ≤ m + 1) (by omega : (0 : Int) ≤ (t.length : Int) - 1),
    Int.toNat_zero, List.drop_zero, Nat.sub_zero, Int.toNat_natCast]
  rw [show ((m : Int) + 1).toNat = m + 1 by omega, show ((t.length : Int) - 1).toNat = t.length - 1 by omega]
  have e1 : t.toList = t.toList.take m ++ t.toList.drop m := (List.take_append_drop _ _).symm
  have hlen : m < t.toList.length := by omega
  have hd1 : t.toList.drop m = ' ' :: t.toList.drop (m + 1) := by
    rw [List.drop_eq_getElem_cons hlen] at hs ⊢
    simp only [List.take_succ_cons, List.take_zero] at hs
    have : t.toList[m] = ' ' := by simpa using hs
    rw [this]
  have hlast : t.toList.drop (m + 1) = (t.toList.drop (m + 1)).take (t.length - 1 - (m + 1)) ++ ['\n'] := by
    have e2 := List.take_append_drop (t.length - 1 - (m + 1)) (t.toList.drop (m + 1))
    rw [List.drop_drop, show m + 1 + (t.length - 1 - (m + 1)) = t.length - 1 by omega] at e2
    have e3 : t.toList.drop (t.length - 1) = ['\n'] := by
      have := List.take_of_length_le (l := t.toList.drop (t.length - 1)) (i := 1) (by simp [hl]; omega)
      rw [← this, hn]; simp
    rw [e3] at e2
    exact e2.symm
  conv => lhs; rw [e1, hd1, hlast]
  simp
```

**Tests**

<details>
<summary>Scenario: spotEmptyNamesNone</summary>

```gherkin
@test @proved @spotEmptyNamesNone
Scenario: spotEmptyNamesNone
  Given an empty job record
  When  the install lock reads it
  Then  it names no job
```

</details>

<details>
<summary>Scenario: spotWrittenRecordRead</summary>

```gherkin
@test @proved @spotWrittenRecordRead
Scenario: spotWrittenRecordRead
  Given the job record 7, a space, Local\pdd-kit-install-ab-cd-0123456789abcdef and a newline
  When  the install lock reads it
  Then  it reads a job of session 7 with that name
```

</details>

<details>
<summary>Scenario: spotLargestSessionRead</summary>

```gherkin
@test @proved @spotLargestSessionRead
Scenario: spotLargestSessionRead
  Given a job record of session 4294967295, the largest Windows gives
  When  the install lock reads it
  Then  it reads a job
```

</details>

<details>
<summary>Scenario: spotPastLargestSessionUnknown</summary>

```gherkin
@test @proved @spotPastLargestSessionUnknown
Scenario: spotPastLargestSessionUnknown
  Given a job record of session 4294967296
  When  the install lock reads it
  Then  it reads it as unknown
```

</details>

<details>
<summary>Scenario: refutePastLargestSessionRead</summary>

```gherkin
@test @refuted @refutePastLargestSessionRead
Scenario: refutePastLargestSessionRead
  Given a job record of session 4294967296
  When  the install lock reads it
  Then  it reads a job
```

</details>

<details>
<summary>Scenario: spotLeadingZeroUnknown</summary>

```gherkin
@test @proved @spotLeadingZeroUnknown
Scenario: spotLeadingZeroUnknown
  Given a job record of session 07
  When  the install lock reads it
  Then  it reads it as unknown
```

</details>

<details>
<summary>Scenario: refuteLeadingZeroRead</summary>

```gherkin
@test @refuted @refuteLeadingZeroRead
Scenario: refuteLeadingZeroRead
  Given a job record of session 07
  When  the install lock reads it
  Then  it reads a job
```

</details>

<details>
<summary>Scenario: spotNoNewlineUnknown</summary>

```gherkin
@test @proved @spotNoNewlineUnknown
Scenario: spotNoNewlineUnknown
  Given a job record without its last newline
  When  the install lock reads it
  Then  it reads it as unknown
```

</details>

<details>
<summary>Scenario: spotShortNameUnknown</summary>

```gherkin
@test @proved @spotShortNameUnknown
Scenario: spotShortNameUnknown
  Given a job name with 15 random digits, not 16
  When  the install lock reads its record
  Then  it reads it as unknown
```

</details>

<details>
<summary>Scenario: spotCapitalHexUnknown</summary>

```gherkin
@test @proved @spotCapitalHexUnknown
Scenario: spotCapitalHexUnknown
  Given a job name with the capital digits AB
  When  the install lock reads its record
  Then  it reads it as unknown
```

</details>

<details>
<summary>Scenario: spotNoVolumeUnknown</summary>

```gherkin
@test @proved @spotNoVolumeUnknown
Scenario: spotNoVolumeUnknown
  Given a job name with no volume before its file id
  When  the install lock reads its record
  Then  it reads it as unknown
```

</details>

</details>

<details>
<summary>The takeover decision goes on only when no job is recorded or its session is reported gone, asks to end and wait for a same-session job of this lock file, and stops on any other record</summary>

```mermaid
flowchart TD
  R{"recorded job"} -->|none| G["0: go on"]
  R -->|unknown, another kind, or another lock file| S2["2: stop"]
  R -->|this lock file, this session| E["1: end its processes, wait, go on"]
  R -->|this lock file, other live session| S3["3: stop"]
  R -->|this lock file, other gone session| G
```

**Caption:** The install that took the lock goes on only past no job or a gone session, ends its own session's job first, and stops otherwise. Value domain: sessions are the whole numbers Windows gives; strings are proved as Unicode characters, Node reads UTF-16 code units, and every character the rules compare against is ASCII. packages/core/test/install-lock-rules-domain.test.ts reads each contract as JavaScript on astral characters, lone surrogates, a kind-3 record and sessions that aren't whole numbers. The committed test: [`install-lock-rules-domain.test.ts:1-56`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/test/install-lock-rules-domain.test.ts#L1-L56).

**Formal spec**

[`install-lock-rules.ts:166-171`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/install-lock-rules.ts#L166-L171)

```typescript
export function takeover(record: JobRecord, lockPrefix: string, session: number, live: boolean): number {
  // The takeover decision goes on only when no job is recorded or its session is reported gone, asks to end and wait for a same-session job of this lock file, and stops on any other record
  //@ ensures \result === 2 <==> record.kind !== 0 && (record.kind !== 2 || record.name.slice(0, lockPrefix.length) !== lockPrefix)
  //@ ensures \result === 3 <==> record.kind === 2 && record.name.slice(0, lockPrefix.length) === lockPrefix && record.session !== session && live
  //@ ensures \result === 1 <==> record.kind === 2 && record.name.slice(0, lockPrefix.length) === lockPrefix && record.session === session
  //@ ensures \result === 0 <==> record.kind === 0 || record.kind === 2 && record.name.slice(0, lockPrefix.length) === lockPrefix && record.session !== session && !live
```

**Tests**

<details>
<summary>Scenario: spotNoJobGoesOn</summary>

```gherkin
@test @proved @spotNoJobGoesOn
Scenario: spotNoJobGoesOn
  Given no job recorded, this session 7 and a live session
  When  the install that took the lock decides
  Then  it goes on
```

</details>

<details>
<summary>Scenario: spotUnknownStops</summary>

```gherkin
@test @proved @spotUnknownStops
Scenario: spotUnknownStops
  Given an unknown record
  When  the install that took the lock decides
  Then  it stops
```

</details>

<details>
<summary>Scenario: refuteUnknownGoesOn</summary>

```gherkin
@test @refuted @refuteUnknownGoesOn
Scenario: refuteUnknownGoesOn
  Given an unknown record
  When  the install that took the lock decides
  Then  it goes on
```

</details>

<details>
<summary>Scenario: spotOtherLockStops</summary>

```gherkin
@test @proved @spotOtherLockStops
Scenario: spotOtherLockStops
  Given a job of another lock file, its name beginning other than Local\pdd-kit-install-ab-cd-
  When  the install that took the lock decides
  Then  it stops
```

</details>

<details>
<summary>Scenario: refuteOtherLockEnds</summary>

```gherkin
@test @refuted @refuteOtherLockEnds
Scenario: refuteOtherLockEnds
  Given a job of another lock file
  When  the install that took the lock decides
  Then  it asks to end that job
```

</details>

<details>
<summary>Scenario: spotSameSessionEnds</summary>

```gherkin
@test @proved @spotSameSessionEnds
Scenario: spotSameSessionEnds
  Given a job of this lock file from session 7, this install's session
  When  the install that took the lock decides
  Then  it asks to end that job and wait for it
```

</details>

<details>
<summary>Scenario: refuteSameSessionGoesOnAtOnce</summary>

```gherkin
@test @refuted @refuteSameSessionGoesOnAtOnce
Scenario: refuteSameSessionGoesOnAtOnce
  Given a job of this lock file from this session
  When  the install that took the lock decides
  Then  it goes on at once
```

</details>

<details>
<summary>Scenario: spotOtherLiveSessionStops</summary>

```gherkin
@test @proved @spotOtherLiveSessionStops
Scenario: spotOtherLiveSessionStops
  Given a job of this lock file from session 8, which Windows reports live, in session 7
  When  the install that took the lock decides
  Then  it stops
```

</details>

<details>
<summary>Scenario: refuteOtherLiveSessionGoesOn</summary>

```gherkin
@test @refuted @refuteOtherLiveSessionGoesOn
Scenario: refuteOtherLiveSessionGoesOn
  Given a job of this lock file from another live session
  When  the install that took the lock decides
  Then  it goes on
```

</details>

<details>
<summary>Scenario: spotOtherGoneSessionGoesOn</summary>

```gherkin
@test @proved @spotOtherGoneSessionGoesOn
Scenario: spotOtherGoneSessionGoesOn
  Given a job of this lock file from session 8, which Windows reports gone
  When  the install that took the lock decides
  Then  it goes on
```

</details>

</details>

<details>
<summary>At most one install of a tool at one version writes its folder at a time: a later install starts its command only once nothing an earlier one started runs</summary>

```mermaid
sequenceDiagram
  participant p1 as install p1
  participant w as leftover of p1
  participant p2 as install p2
  p1->>p1: take lock, drain, run command
  p1->>w: command exits, leftover writes
  Note over p1: killed, or gives up
  p2->>p2: take lock
  p2-->>w: drain: wait until it ends
  w->>w: die
  p2->>p2: run command, finish tool
```

**Caption:** A later install can take a killed or stopped install's lock while its leftover runs, but starts its command only once that has ended. Value domain: sessions are the whole numbers Windows gives; strings are proved as Unicode characters, Node reads UTF-16 code units, and every character the rules compare against is ASCII. packages/core/test/install-lock-rules-domain.test.ts reads each contract as JavaScript on astral characters, lone surrogates, a kind-3 record and sessions that aren't whole numbers. The committed test: [`install-lock-rules-domain.test.ts:1-56`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/test/install-lock-rules-domain.test.ts#L1-L56).

**Formal model**

[`InstallLockSpec.tla:23-24`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/models/tla/InstallLock/InstallLockSpec.tla#L23-L24)

```tla
\* At most one install of a tool at one version writes its folder at a time: a later install starts its command only once nothing an earlier one started runs
OneInstallWrites == Cardinality({q \in Procs : cmd[q]}) <= 1
```

[`InstallLockSpec.tla:26-27`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/models/tla/InstallLock/InstallLockSpec.tla#L26-L27)

```tla
\* An install starts its command only while no other install's processes run.
StartsOnlyWhenQuiet == [][\A p \in Procs : ~ran[p] /\ ran'[p] => \A q \in Procs \ {p} : ~cmd[q]]_<<cmd, ran>>
```

[`InstallLockSpec.tla:29-30`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/models/tla/InstallLock/InstallLockSpec.tla#L29-L30)

```tla
\* At most one install holds the lock.
OneHolder == Cardinality({q \in Procs : holdsM[q]}) <= 1
```

[`InstallLockSpec.tla:32-33`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/models/tla/InstallLock/InstallLockSpec.tla#L32-L33)

```tla
\* Once the tool is finished, nothing an install started writes it.
FinishedIsQuiet == folder = "finished" => \A q \in Procs : ~cmd[q]
```

**Tests**

<details>
<summary>Scenario: OneInstallWrites</summary>

```gherkin
@test @checked @OneInstallWrites
Scenario: OneInstallWrites
  Given three installs, any killed at any step or giving up while what its command started runs, POSIX and Windows (KillOnClose TRUE)
  When  TLC explores every behavior of InstallLock
  Then  at most one install's command processes run at a time
```

</details>

<details>
<summary>Scenario: StartsOnlyWhenQuiet</summary>

```gherkin
@test @checked @StartsOnlyWhenQuiet
Scenario: StartsOnlyWhenQuiet
  Given three installs, any killed at any step or giving up while what its command started runs, POSIX and Windows (KillOnClose TRUE)
  When  an install starts its command
  Then  no other install's processes run
```

</details>

<details>
<summary>Scenario: OneHolder</summary>

```gherkin
@test @checked @OneHolder
Scenario: OneHolder
  Given three installs, any killed at any step or giving up while what its command started runs, POSIX and Windows (KillOnClose TRUE)
  When  TLC explores every behavior
  Then  at most one install holds the lock
```

</details>

<details>
<summary>Scenario: FinishedIsQuiet</summary>

```gherkin
@test @checked @FinishedIsQuiet
Scenario: FinishedIsQuiet
  Given three installs, any killed at any step or giving up while what its command started runs, POSIX and Windows (KillOnClose TRUE)
  When  the tool is finished
  Then  nothing an install started runs
```

</details>

<details>
<summary>Scenario: SpotGuaranteesCountOne</summary>

```gherkin
@test @checked @SpotGuaranteesCountOne
Scenario: SpotGuaranteesCountOne
  Given a state where two installs' processes both run and both hold the lock, and one where one install's alone do
  When  OneInstallWrites and OneHolder judge them
  Then  both reject the first and accept the second
```

</details>

<details>
<summary>Scenario: SpotReturnedIsFinished</summary>

```gherkin
@test @checked @SpotReturnedIsFinished
Scenario: SpotReturnedIsFinished
  Given three installs, POSIX and Windows
  When  an install returns the tool
  Then  the tool is finished
```

</details>

<details>
<summary>Scenario: SpotRunningHoldsLock</summary>

```gherkin
@test @checked @SpotRunningHoldsLock
Scenario: SpotRunningHoldsLock
  Given three installs, POSIX and Windows
  When  an install is anywhere from its drain until it gives the lock back
  Then  it holds the lock
```

</details>

<details>
<summary>Scenario: SpotReleasedHoldsNothing</summary>

```gherkin
@test @checked @SpotReleasedHoldsNothing
Scenario: SpotReleasedHoldsNothing
  Given three installs, POSIX and Windows
  When  an install has given the lock back, or stopped
  Then  it holds no lock, no descriptor of W and no job
```

</details>

<details>
<summary>Scenario: SpotRecordOnlyWhileHeldOrLeft</summary>

```gherkin
@test @checked @SpotRecordOnlyWhileHeldOrLeft
Scenario: SpotRecordOnlyWhileHeldOrLeft
  Given three installs on Windows
  When  a job is recorded in <version>.job
  Then  the install that made it holds the lock, or was killed or gave up
```

</details>

<details>
<summary>Scenario: SpotRunHoldsW</summary>

```gherkin
@test @checked @SpotRunHoldsW
Scenario: SpotRunHoldsW
  Given three installs, POSIX and Windows
  When  an install is about to run its command
  Then  on POSIX it holds W on its own descriptor, which the command inherits, and on Windows none
```

</details>

<details>
<summary>Scenario: SpotGoneJobStaysGone</summary>

```gherkin
@test @checked @SpotGoneJobStaysGone
Scenario: SpotGoneJobStaysGone
  Given three installs on Windows
  When  a job no live install holds is gone
  Then  it never comes back; a job comes to be only when its install makes it
```

</details>

<details>
<summary>Scenario: SpotGivesUpOnlyWhileRunning</summary>

```gherkin
@test @checked @SpotGivesUpOnlyWhileRunning
Scenario: SpotGivesUpOnlyWhileRunning
  Given three installs, POSIX and Windows
  When  an install gives up after its command
  Then  what its command started still runs
```

</details>

<details>
<summary>Scenario: SpotRunningAnswerKeepsRecord</summary>

```gherkin
@test @checked @SpotRunningAnswerKeepsRecord
Scenario: SpotRunningAnswerKeepsRecord
  Given an install whose wait answered running, on POSIX and Windows
  When  it gives the lock back, even with the last of its processes ended since
  Then  the record of its job stays as it was
```

</details>

<details>
<summary>Scenario: SpotRunsOnlyInAJobThere</summary>

```gherkin
@test @checked @SpotRunsOnlyInAJobThere
Scenario: SpotRunsOnlyInAJobThere
  Given three installs on Windows, KillOnClose TRUE
  When  what an install's command started still runs
  Then  that install's job is there, held open by a live install
```

</details>

<details>
<summary>Scenario: RefutedNeverFinished</summary>

```gherkin
@test @refuted @RefutedNeverFinished
Scenario: RefutedNeverFinished
  Given three installs, POSIX and Windows
  When  TLC explores the behaviors
  Then  the tool gets finished
```

</details>

<details>
<summary>Scenario: RefutedKilledBlocks</summary>

```gherkin
@test @refuted @RefutedKilledBlocks
Scenario: RefutedKilledBlocks
  Given an install killed at some step
  When  TLC explores the behaviors
  Then  a later install still finishes the tool
```

</details>

<details>
<summary>Scenario: RefutedEveryReturnRan</summary>

```gherkin
@test @refuted @RefutedEveryReturnRan
Scenario: RefutedEveryReturnRan
  Given three installs
  When  TLC explores the behaviors
  Then  an install returns the tool without having run its command
```

</details>

<details>
<summary>Scenario: RefutedLockTakenOnlyWhenQuiet</summary>

```gherkin
@test @refuted @RefutedLockTakenOnlyWhenQuiet
Scenario: RefutedLockTakenOnlyWhenQuiet
  Given an install killed, or giving up, while its command's processes run
  When  TLC explores the behaviors
  Then  a later install takes the lock while they still run
```

</details>

<details>
<summary>Scenario: RefutedNoDrainOneInstallWrites</summary>

```gherkin
@test @refuted @RefutedNoDrainOneInstallWrites
Scenario: RefutedNoDrainOneInstallWrites
  Given the lock without its drains
  When  TLC explores its behaviors
  Then  a later install runs while what an earlier one started still writes
```

</details>

<details>
<summary>Scenario: RefutedNoDrainFinishedIsQuiet</summary>

```gherkin
@test @refuted @RefutedNoDrainFinishedIsQuiet
Scenario: RefutedNoDrainFinishedIsQuiet
  Given the lock without its drains
  When  TLC explores its behaviors
  Then  the tool is finished while what an install started still runs
```

</details>

<details>
<summary>Scenario: RefutedRunningAnswerRunsUntilRelease</summary>

```gherkin
@test @refuted @RefutedRunningAnswerRunsUntilRelease
Scenario: RefutedRunningAnswerRunsUntilRelease
  Given an install whose wait answered running
  When  the last of what its command started ends before its release
  Then  it waits to release with nothing of it running
```

</details>

<details>
<summary>Scenario: RefutedNoKillOnCloseOneInstallWrites</summary>

```gherkin
@test @refuted @RefutedNoKillOnCloseOneInstallWrites
Scenario: RefutedNoKillOnCloseOneInstallWrites
  Given Windows where a job's processes may write after its last handle closed (KillOnClose FALSE)
  When  an install is killed while no waiting install holds its job
  Then  a later install runs while those processes still write
```

</details>

<details>
<summary>Scenario: the trace replay: 100 generated runs and 6 edge runs of two or three real installs through pinnedToolHome, killed or giving up, each matched by InstallLock in TLC</summary>

```gherkin
@integration @passed
Scenario: the trace replay: 100 generated runs and 6 edge runs of two or three real installs through pinnedToolHome, killed or giving up, each matched by InstallLock in TLC
  Given 100 generated runs (seed 1, 46 with kills) and 6 edge runs, 2 of which give an install a 300 ms time limit its leftover outlives
  When  each run's run, write, die, done and stop events are replayed into TLC against InstallLock
  Then  every trace agrees, with no error, and the runs execute 82.6% of takeInstallLock's POSIX lines
```

</details>

<details>
<summary>Scenario: the replay's verdict and an install's end are judged by exit status and the first stdout line (tests/install-lock-replay.test.ts)</summary>

```gherkin
@integration @passed
Scenario: the replay's verdict and an install's end are judged by exit status and the first stdout line (tests/install-lock-replay.test.ts)
  Given a wrapper run that exited 1 with an agreeing line, or a counterexample to TypeOK naming TraceUnfinished
  When  the replay judges the trace
  Then  it gives no verdict, and only exit 0 with the counterexample to TraceUnfinished agrees
```

</details>

Still open: Windows' guarantee rests on KillOnClose: once a job's last handle closes, Windows ends its processes (KILL_ON_JOB_CLOSE) without waiting, so a write a process had already begun may still land, which the model doesn't cover. Windows is checked by TLC only, not replayed; the model has one command per install.

</details>

<details>
<summary>The install lock is reported taken only when the system granted it, and held elsewhere only when the system said another open file holds it</summary>

```mermaid
flowchart LR
  A["system granted the lock"] --> T["taken"]
  B["another open file holds it"] --> H["held: wait"]
  C["any other error"] --> E["error: thrown"]
```

**Caption:** An install holds the lock only when the system gave it, so at most one install holds it (the model's OneHolder). Value domain: handles are usize, ids u32, Windows error codes u32 as GetLastError gives them; the table's exhaustion at u32::MAX isn't reachable by a test, and its contract states it (r is None <==> issued == u32::MAX).

**Formal spec**

[`install_lock.rs:50-57`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/natives/kernel/src/install_lock.rs#L50-L57)

```rust
pub fn took_lock(answer: LockTry) -> (r: Option<bool>)
    ensures
        // The install lock is reported taken only when the system granted it, and held elsewhere only when the system said another open file holds it
        r == match answer {
            LockTry::Taken => Some(true),
            LockTry::Held => Some(false),
            LockTry::Failed => None::<bool>,
        },
```

**Tests**

<details>
<summary>Scenario: a try is taken only when granted</summary>

```gherkin
@test @proved @spot_lock_taken_only_when_granted
Scenario: a try is taken only when granted
  Given tries the system granted, refused as held by another open file, and failed
  When  the lock rule reads each
  Then  the first takes the lock, the second is held elsewhere, and the third is an error
```

</details>

<details>
<summary>Scenario: an error is never read as held</summary>

```gherkin
@test @refuted @refute_error_reads_as_held
Scenario: an error is never read as held
  Given a try that failed with another error
  When  a proof claims it reads as held elsewhere
  Then  Verus rejects the claim
```

</details>

</details>

<details>
<summary>A job is reported made by this install only when Windows made it, and there already only when Windows said so</summary>

```mermaid
flowchart LR
  A["handle, ERROR_ALREADY_EXISTS"] --> T["there: its commands never run in it"]
  B["handle"] --> M["made: limited"]
  C["no handle"] --> F["failure"]
```

**Caption:** An install runs its commands only in a job it made itself, never in one another process holds. Value domain: handles are usize, ids u32, Windows error codes u32 as GetLastError gives them; the table's exhaustion at u32::MAX isn't reachable by a test, and its contract states it (r is None <==> issued == u32::MAX).

**Formal spec**

[`install_lock.rs:289-292`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/natives/kernel/src/install_lock.rs#L289-L292)

```rust
pub fn created(handle: usize, error: u32) -> (r: JobAnswer)
    ensures
        // A job is reported made by this install only when Windows made it, and there already only when Windows said so
        r == if handle == 0 { JobAnswer::Failed(error) } else if error == ERROR_ALREADY_EXISTS { JobAnswer::There(handle) } else { JobAnswer::Made(handle) },
```

**Tests**

<details>
<summary>Scenario: CreateJobObjectW's answer is read as Windows gave it</summary>

```gherkin
@test @proved @spot_created_reads_the_answer
Scenario: CreateJobObjectW's answer is read as Windows gave it
  Given a handle with ERROR_ALREADY_EXISTS, a handle with no error, and no handle with error 5
  When  the made-job rule reads each
  Then  the first is a job that was there, the second a job made, and the third a failure with 5
```

</details>

<details>
<summary>Scenario: a job that was there is never taken for one made</summary>

```gherkin
@test @refuted @refute_existing_job_made
Scenario: a job that was there is never taken for one made
  Given a handle with ERROR_ALREADY_EXISTS
  When  a proof claims the job was made here
  Then  Verus rejects the claim
```

</details>

</details>

<details>
<summary>A recorded job is reported gone only when Windows says no job has its name, and any other failure is an error</summary>

```mermaid
flowchart LR
  A["no handle, ERROR_FILE_NOT_FOUND"] --> N["no job: Windows ended its processes"]
  B["no handle, other error"] --> F["error: the install stops"]
  C["handle"] --> J["the holder's job, held"]
```

**Caption:** A killed holder's job is taken for gone only when Windows says so; any doubt stops the install. Value domain: handles are usize, ids u32, Windows error codes u32 as GetLastError gives them; the table's exhaustion at u32::MAX isn't reachable by a test, and its contract states it (r is None <==> issued == u32::MAX).

**Formal spec**

[`install_lock.rs:304-307`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/natives/kernel/src/install_lock.rs#L304-L307)

```rust
pub fn opened(handle: usize, error: u32) -> (r: JobAnswer)
    ensures
        // A recorded job is reported gone only when Windows says no job has its name, and any other failure is an error
        r == if handle != 0 { JobAnswer::There(handle) } else if error == ERROR_FILE_NOT_FOUND { JobAnswer::Missing } else { JobAnswer::Failed(error) },
```

**Tests**

<details>
<summary>Scenario: OpenJobObjectW's answer is read as Windows gave it</summary>

```gherkin
@test @proved @spot_opened_reads_the_answer
Scenario: OpenJobObjectW's answer is read as Windows gave it
  Given no handle with ERROR_FILE_NOT_FOUND, no handle with error 5, and handle 9
  When  the found-job rule reads each
  Then  the first is no job, the second a failure with 5, and the third the job 9
```

</details>

<details>
<summary>Scenario: a denied open is never read as no job</summary>

```gherkin
@test @refuted @refute_denied_reads_as_missing
Scenario: a denied open is never read as no job
  Given no handle with error 5, access denied
  When  a proof claims no job has the name
  Then  Verus rejects the claim
```

</details>

</details>

<details>
<summary>A Windows session is reported gone only when Windows says no session has its id, and live when Windows can't tell</summary>

```mermaid
flowchart LR
  A["ERROR_CTX_WINSTATION_NOT_FOUND"] --> G["gone: takeover goes on"]
  B["answered, or any other error"] --> L["live: the install stops"]
```

**Caption:** Another session's job is taken over only from an owner Windows says is gone, never one it can't tell about. Value domain: handles are usize, ids u32, Windows error codes u32 as GetLastError gives them; the table's exhaustion at u32::MAX isn't reachable by a test, and its contract states it (r is None <==> issued == u32::MAX).

**Formal spec**

[`install_lock.rs:319-322`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/natives/kernel/src/install_lock.rs#L319-L322)

```rust
pub fn live(answer: Result<(), u32>) -> (r: bool)
    ensures
        // A Windows session is reported gone only when Windows says no session has its id, and live when Windows can't tell
        r == (answer != Err::<(), u32>(ERROR_CTX_WINSTATION_NOT_FOUND)),
```

**Tests**

<details>
<summary>Scenario: a session is gone only when Windows says so</summary>

```gherkin
@test @proved @spot_session_gone_only_when_windows_says_so
Scenario: a session is gone only when Windows says so
  Given answers Ok, ERROR_CTX_WINSTATION_NOT_FOUND and error 5
  When  the session rule reads each
  Then  the first is live, the second gone, and the third live
```

</details>

<details>
<summary>Scenario: a session Windows can't tell about is never gone</summary>

```gherkin
@test @refuted @refute_unknown_session_gone
Scenario: a session Windows can't tell about is never gone
  Given an answer with error 5
  When  a proof claims the session is gone
  Then  Verus rejects the claim
```

</details>

</details>

<details>
<summary>A listed process is ended only when Windows says the process its handle names is in the install's job</summary>

```mermaid
flowchart LR
  A["IsProcessInJob: in"] --> E["TerminateProcess"]
  B["not in, or failed"] --> K["kept: a reused id ends nothing else"]
```

**Caption:** Ending a killed holder's processes never ends another process that took one of their ids. Value domain: handles are usize, ids u32, Windows error codes u32 as GetLastError gives them; the table's exhaustion at u32::MAX isn't reachable by a test, and its contract states it (r is None <==> issued == u32::MAX).

**Formal specs**

[`install_lock.rs:331-334`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/natives/kernel/src/install_lock.rs#L331-L334)

```rust
pub fn ends(inside: Option<bool>) -> (r: bool)
    ensures
        // A listed process is ended only when Windows says the process its handle names is in the install's job
        r == (inside == Some(true)),
```

[`install_lock.rs:100-186`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/natives/kernel/src/install_lock.rs#L100-L186)

```rust
pub trait JobSystem {
    /// Whether process handle `process` names a process that is in job `job`, as the system has it now.
    spec fn member(&self, process: usize, job: usize) -> bool;

    /// Whether job `job` has the limit KILL_ON_JOB_CLOSE as the system has it now.
    spec fn limited(&self, job: usize) -> bool;

    /// Whether a job named `name` is there, as the system has it now: some process holds a handle of it.
    spec fn job_named(&self, name: Seq<char>) -> bool;

    /// Whether a Windows session has id `id`, as the system has it now.
    spec fn session_exists(&self, id: u32) -> bool;

    /// The process ids OpenProcess has been called with here, in order.
    spec fn opened_pids(&self) -> Seq<u32>;

    /// CreateJobObjectW of `name`, not inheritable: its handle, 0 when it failed, and GetLastError read right after.
    fn create_job(&mut self, name: &str) -> (r: (usize, u32))
        ensures
            // Note: Making or opening a job changes no job's limits.
            forall|job: usize| #[trigger] final(self).limited(job) == old(self).limited(job),
    ;

    /// SetInformationJobObject of `job`: KILL_ON_JOB_CLOSE as its only limit. `Err` with the error it set when it failed.
    fn set_kill_on_close(&mut self, job: usize) -> (r: Result<(), u32>)
        ensures
            // Note: Once it succeeded, the job is limited.
            r is Ok ==> final(self).limited(job),
    ;

    /// OpenJobObjectW of `name` with JOB_OBJECT_QUERY, not inheritable: its handle, 0 when it failed, and GetLastError
    /// read right after.
    fn open_job(&mut self, name: &str) -> (r: (usize, u32))
        ensures
            // Note: Windows answers ERROR_FILE_NOT_FOUND only when no job has the name.
            r.0 == 0 && r.1 == ERROR_FILE_NOT_FOUND ==> !final(self).job_named(name@),
    ;

    /// OpenProcess of `pid` with `rights`, not inheritable: its handle, `Err` with the error it set when it failed.
    fn open_process(&mut self, pid: u32, rights: u32) -> (r: Result<usize, u32>)
        ensures
            // Note: Each OpenProcess is recorded, in order.
            final(self).opened_pids() == old(self).opened_pids().push(pid),
    ;

    /// AssignProcessToJobObject of `process` into `job`. `Err` with the error it set when it failed.
    fn assign(&mut self, job: usize, process: usize) -> (r: Result<(), u32>);

    /// QueryInformationJobObject's JobObjectBasicAccountingInformation of `job`: its ActiveProcesses, `Err` with the error
    /// it set when it failed.
    fn active(&mut self, job: usize) -> (r: Result<u32, u32>);

    /// QueryInformationJobObject's JobObjectBasicProcessIdList of `job`, in a buffer with room for `room` ids.
    fn list(&mut self, job: usize, room: usize) -> (r: Listed);

    /// IsProcessInJob of `process` and `job`: whether the process is in the job, `None` when the call failed.
    fn in_job(&self, process: usize, job: usize) -> (r: Option<bool>)
        ensures
            // Note: Windows says a process is in a job only when it is.
            r == Some(true) ==> self.member(process, job),
    ;

    /// TerminateProcess of `process`, exit code 1, once the system has said it is in `job`.
    fn terminate(&mut self, process: usize, job: usize)
        requires
            // Note: A process is ended only while it is known to be in the job.
            old(self).member(process, job),
        ensures
            // Note: Ending a process records no open.
            final(self).opened_pids() == old(self).opened_pids(),
    ;

    /// CloseHandle of `handle`, a handle this process opened and hasn't closed.
    fn close(&mut self, handle: usize)
        ensures
            // Note: Closing a handle records no open.
            final(self).opened_pids() == old(self).opened_pids(),
    ;

    /// WTSQuerySessionInformationW of session `id`'s WTSConnectState on the local server, freeing what it allocated:
    /// `Ok` when it answered, `Err` with the error it set when it didn't.
    fn query_session(&mut self, id: u32) -> (r: Result<(), u32>)
        ensures
            // Note: Windows answers ERROR_CTX_WINSTATION_NOT_FOUND only when no session has the id.
            r == Err::<(), u32>(ERROR_CTX_WINSTATION_NOT_FOUND) ==> !final(self).session_exists(id),
    ;
}
```

**Tests**

<details>
<summary>Scenario: a process is ended only inside the job</summary>

```gherkin
@test @proved @spot_ended_only_inside
Scenario: a process is ended only inside the job
  Given IsProcessInJob answers in, not in, and failed
  When  the end rule reads each
  Then  only the first is ended
```

</details>

<details>
<summary>Scenario: a process Windows couldn't place is never ended</summary>

```gherkin
@test @refuted @refute_unplaced_process_ended
Scenario: a process Windows couldn't place is never ended
  Given IsProcessInJob failed
  When  a proof claims the process is ended
  Then  Verus rejects the claim
```

</details>

</details>

<details>
<summary>A job's process list is used only when it holds every process the job had at that read, and is read again with more room while it doesn't</summary>

```mermaid
flowchart LR
  A["every process listed"] --> U["each is ended, if in the job"]
  B["short, or ERROR_MORE_DATA"] --> R["read again with more room"]
  C["other error"] --> F["error"]
```

**Caption:** Every process a killed holder's commands left is asked to end, none missed for want of room. Value domain: handles are usize, ids u32, Windows error codes u32 as GetLastError gives them; the table's exhaustion at u32::MAX isn't reachable by a test, and its contract states it (r is None <==> issued == u32::MAX).

**Formal spec**

[`install_lock.rs:472-486`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/natives/kernel/src/install_lock.rs#L472-L486)

```rust
pub fn list_step(listed: &Listed, room: usize) -> (r: ListStep)
    requires
        // The read had room for at least one id.
        room > 0,
    ensures
        // A job's process list is used only when it holds every process the job had at that read, and is read again with more room while it doesn't
        r == if complete(*listed) {
            ListStep::Use
        } else if !listed.read && listed.error != ERROR_MORE_DATA {
            ListStep::Fail(listed.error)
        } else if room == usize::MAX {
            ListStep::Fail(ERROR_MORE_DATA)
        } else {
            ListStep::Grow(more_room(room, listed.assigned))
        },
```

[`install_lock.rs:460-462`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/natives/kernel/src/install_lock.rs#L460-L462)

```rust
pub open spec fn complete(listed: Listed) -> bool {
    listed.read && listed.ids@.len() >= listed.assigned
}
```

[`install_lock.rs:466-469`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/natives/kernel/src/install_lock.rs#L466-L469)

```rust
pub open spec fn more_room(room: usize, assigned: usize) -> usize {
    let doubled = if room > usize::MAX / 2 { usize::MAX } else { (room * 2) as usize };
    if assigned > doubled { assigned } else { doubled }
}
```

**Tests**

<details>
<summary>Scenario: a list is used only once complete</summary>

```gherkin
@test @proved @spot_list_used_only_complete
Scenario: a list is used only once complete
  Given lists with 2 of 2, 2 of 3 and 2 of 300 processes in room for 64, ERROR_MORE_DATA, and error 5
  When  the list rule reads each
  Then  the first is used, the next three are read again with room for 128, 300 and 128, and the last fails with 5
```

</details>

<details>
<summary>Scenario: a short list is never used</summary>

```gherkin
@test @refuted @refute_short_list_used
Scenario: a short list is never used
  Given a list of 2 of the job's 3 processes
  When  a proof claims it is used
  Then  Verus rejects the claim
```

</details>

</details>

<details>
<summary>A job opened here gets an id no job opened here has had, which names its handle until it is closed</summary>

```mermaid
flowchart LR
  A["job opened"] --> I["next id, never given before"]
  I --> H["its handle until closed"]
```

**Caption:** JavaScript's job ids never name two jobs, so a close or an end never reaches another install's job. Value domain: handles are usize, ids u32, Windows error codes u32 as GetLastError gives them; the table's exhaustion at u32::MAX isn't reachable by a test, and its contract states it (r is None <==> issued == u32::MAX).

**Formal spec**

[`install_lock.rs:224-235`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/natives/kernel/src/install_lock.rs#L224-L235)

```rust
    pub fn add(&mut self, handle: usize) -> (r: Option<u32>)
        requires
            // The table is as its functions keep it.
            old(self).wf(),
        ensures
            final(self).wf(),
            // A job opened here gets an id no job opened here has had, which names its handle until it is closed
            r matches Some(id) ==> !old(self)@.contains_key(id) && id == old(self).issued() && final(self).issued() == id + 1 && final(self)@
                == old(self)@.insert(id, handle),
            // Note: no id is given only once every id has been.
            r is None <==> old(self).issued() == u32::MAX,
            r is None ==> final(self)@ == old(self)@ && final(self).issued() == old(self).issued(),
```

**Tests**

<details>
<summary>Scenario: each id names one handle</summary>

```gherkin
@test @proved @spot_each_id_one_handle_closed_once
Scenario: each id names one handle
  Given a new table
  When  two jobs, handles 100 and 200, are added
  Then  they get ids 1 and 2, and id 1 names handle 100
```

</details>

</details>

<details>
<summary>Closing a job id gives its handle once: the id names no job after</summary>

```mermaid
flowchart LR
  A["close id"] --> H["its handle, closed once"]
  A --> N["the id names no job after"]
```

**Caption:** A job's handle is closed once, so the last close, which kills what is left in it, is never early. Value domain: handles are usize, ids u32, Windows error codes u32 as GetLastError gives them; the table's exhaustion at u32::MAX isn't reachable by a test, and its contract states it (r is None <==> issued == u32::MAX).

**Formal spec**

[`install_lock.rs:261-270`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/natives/kernel/src/install_lock.rs#L261-L270)

```rust
    pub fn take(&mut self, id: u32) -> (r: Option<usize>)
        requires
            // The table is as its functions keep it.
            old(self).wf(),
        ensures
            final(self).wf(),
            // Closing a job id gives its handle once: the id names no job after
            r == if old(self)@.contains_key(id) { Some(old(self)@[id]) } else { None::<usize> },
            final(self)@ == old(self)@.remove(id),
            final(self).issued() == old(self).issued(),
```

**Tests**

<details>
<summary>Scenario: closing an id gives its handle once</summary>

```gherkin
@test @proved @spot_each_id_one_handle_closed_once
Scenario: closing an id gives its handle once
  Given jobs 1 and 2 with handles 100 and 200
  When  id 1 is closed twice
  Then  the first close gives handle 100, the second nothing, and id 2 still names 200
```

</details>

<details>
<summary>Scenario: a closed job's handle is never given again</summary>

```gherkin
@test @refuted @refute_handle_given_twice
Scenario: a closed job's handle is never given again
  Given job 1 with handle 100
  When  a proof claims a second close gives 100 again
  Then  Verus rejects the claim
```

</details>

</details>

<details>
<summary>A job this install made is killed with its last handle, and a job that was there keeps the limits it has</summary>

```mermaid
flowchart LR
  A["made"] --> L["KILL_ON_JOB_CLOSE, or closed and refused"]
  B["there already"] --> K["limits as they are"]
```

**Caption:** What an install's commands start dies with the install's job, so a killed install leaves nothing writing. Value domain: handles are usize, ids u32, Windows error codes u32 as GetLastError gives them; the table's exhaustion at u32::MAX isn't reachable by a test, and its contract states it (r is None <==> issued == u32::MAX).

**Formal specs**

[`install_lock.rs:345-355`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/natives/kernel/src/install_lock.rs#L345-L355)

```rust
pub fn open_job<S: JobSystem>(system: &mut S, table: &mut JobTable, name: &str) -> (r: Result<(u32, bool), JobFail>)
    requires
        // The table is as its functions keep it.
        old(table).wf(),
    ensures
        final(table).wf(),
        // A job this install made is killed with its last handle, and a job that was there keeps the limits it has
        r matches Ok((id, existed)) ==> id == old(table).issued() && final(table)@ == old(table)@.insert(id, final(table)@[id])
            && (existed ==> final(system).limited(final(table)@[id]) == old(system).limited(final(table)@[id]))
            && (!existed ==> final(system).limited(final(table)@[id])),
        r is Err ==> final(table)@ == old(table)@,
```

[`install_lock.rs:100-186`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/natives/kernel/src/install_lock.rs#L100-L186)

```rust
pub trait JobSystem {
    /// Whether process handle `process` names a process that is in job `job`, as the system has it now.
    spec fn member(&self, process: usize, job: usize) -> bool;

    /// Whether job `job` has the limit KILL_ON_JOB_CLOSE as the system has it now.
    spec fn limited(&self, job: usize) -> bool;

    /// Whether a job named `name` is there, as the system has it now: some process holds a handle of it.
    spec fn job_named(&self, name: Seq<char>) -> bool;

    /// Whether a Windows session has id `id`, as the system has it now.
    spec fn session_exists(&self, id: u32) -> bool;

    /// The process ids OpenProcess has been called with here, in order.
    spec fn opened_pids(&self) -> Seq<u32>;

    /// CreateJobObjectW of `name`, not inheritable: its handle, 0 when it failed, and GetLastError read right after.
    fn create_job(&mut self, name: &str) -> (r: (usize, u32))
        ensures
            // Note: Making or opening a job changes no job's limits.
            forall|job: usize| #[trigger] final(self).limited(job) == old(self).limited(job),
    ;

    /// SetInformationJobObject of `job`: KILL_ON_JOB_CLOSE as its only limit. `Err` with the error it set when it failed.
    fn set_kill_on_close(&mut self, job: usize) -> (r: Result<(), u32>)
        ensures
            // Note: Once it succeeded, the job is limited.
            r is Ok ==> final(self).limited(job),
    ;

    /// OpenJobObjectW of `name` with JOB_OBJECT_QUERY, not inheritable: its handle, 0 when it failed, and GetLastError
    /// read right after.
    fn open_job(&mut self, name: &str) -> (r: (usize, u32))
        ensures
            // Note: Windows answers ERROR_FILE_NOT_FOUND only when no job has the name.
            r.0 == 0 && r.1 == ERROR_FILE_NOT_FOUND ==> !final(self).job_named(name@),
    ;

    /// OpenProcess of `pid` with `rights`, not inheritable: its handle, `Err` with the error it set when it failed.
    fn open_process(&mut self, pid: u32, rights: u32) -> (r: Result<usize, u32>)
        ensures
            // Note: Each OpenProcess is recorded, in order.
            final(self).opened_pids() == old(self).opened_pids().push(pid),
    ;

    /// AssignProcessToJobObject of `process` into `job`. `Err` with the error it set when it failed.
    fn assign(&mut self, job: usize, process: usize) -> (r: Result<(), u32>);

    /// QueryInformationJobObject's JobObjectBasicAccountingInformation of `job`: its ActiveProcesses, `Err` with the error
    /// it set when it failed.
    fn active(&mut self, job: usize) -> (r: Result<u32, u32>);

    /// QueryInformationJobObject's JobObjectBasicProcessIdList of `job`, in a buffer with room for `room` ids.
    fn list(&mut self, job: usize, room: usize) -> (r: Listed);

    /// IsProcessInJob of `process` and `job`: whether the process is in the job, `None` when the call failed.
    fn in_job(&self, process: usize, job: usize) -> (r: Option<bool>)
        ensures
            // Note: Windows says a process is in a job only when it is.
            r == Some(true) ==> self.member(process, job),
    ;

    /// TerminateProcess of `process`, exit code 1, once the system has said it is in `job`.
    fn terminate(&mut self, process: usize, job: usize)
        requires
            // Note: A process is ended only while it is known to be in the job.
            old(self).member(process, job),
        ensures
            // Note: Ending a process records no open.
            final(self).opened_pids() == old(self).opened_pids(),
    ;

    /// CloseHandle of `handle`, a handle this process opened and hasn't closed.
    fn close(&mut self, handle: usize)
        ensures
            // Note: Closing a handle records no open.
            final(self).opened_pids() == old(self).opened_pids(),
    ;

    /// WTSQuerySessionInformationW of session `id`'s WTSConnectState on the local server, freeing what it allocated:
    /// `Ok` when it answered, `Err` with the error it set when it didn't.
    fn query_session(&mut self, id: u32) -> (r: Result<(), u32>)
        ensures
            // Note: Windows answers ERROR_CTX_WINSTATION_NOT_FOUND only when no session has the id.
            r == Err::<(), u32>(ERROR_CTX_WINSTATION_NOT_FOUND) ==> !final(self).session_exists(id),
    ;
}
```

**Tests**

<details>
<summary>Scenario: a made job is limited and takes the first id</summary>

```gherkin
@test @proved @spot_made_job_limited
Scenario: a made job is limited and takes the first id
  Given a system that makes job 7 and sets its limits
  When  the install opens its job
  Then  it gets id 1, and job 7 is limited
```

</details>

<details>
<summary>Scenario: a missing job is none</summary>

```gherkin
@test @proved @spot_missing_job_none
Scenario: a missing job is none
  Given a system that answers ERROR_FILE_NOT_FOUND
  When  the install looks for a recorded job
  Then  it finds none, and no id is given
```

</details>

</details>

<details>
<summary>Every process a complete list names is looked at, once each, in the list's order</summary>

```mermaid
flowchart LR
  L["complete list: 4, 8"] --> A["open 4: end it if in the job"]
  A --> B["open 8: end it if in the job"]
```

**Caption:** No process a killed holder's commands left is skipped when the next install ends them. Value domain: handles are usize, ids u32, Windows error codes u32 as GetLastError gives them; the table's exhaustion at u32::MAX isn't reachable by a test, and its contract states it (r is None <==> issued == u32::MAX).

**Formal spec**

[`install_lock.rs:522-525`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/natives/kernel/src/install_lock.rs#L522-L525)

```rust
pub fn end_each<S: JobSystem>(system: &mut S, job: usize, ids: &Vec<u32>)
    ensures
        // Every process a complete list names is looked at, once each, in the list's order
        final(system).opened_pids() == old(system).opened_pids() + ids@,
```

**Tests**

<details>
<summary>Scenario: every listed process is looked at once, in order</summary>

```gherkin
@test @proved @spot_each_listed_process_looked_at
Scenario: every listed process is looked at once, in order
  Given a complete list naming processes 4 and 8
  When  the install ends each in the job
  Then  Windows is asked to open 4, then 8, and nothing else, and a job's first list has room for 64
```

</details>

<details>
<summary>Scenario: the first listed process is never skipped</summary>

```gherkin
@test @refuted @refute_first_listed_skipped
Scenario: the first listed process is never skipped
  Given the same list
  When  a proof claims only one process was looked at
  Then  Verus rejects the claim
```

</details>

</details>

<details>
<summary>Each method of the native module's JobSystem names its Windows call and assumes exactly its contract's clauses</summary>

```mermaid
flowchart LR
  T["JobSystem: each method's contract"] --> C{"test reads both"}
  N["native method: TRUSTED reason"] --> C
  C -- "call and clauses match" --> P["passes"]
  C -- "a method, call or clause differs" --> F["fails, naming it"]
```

**Caption:** What the proofs assume of each Windows call is what the native module's comment says it relies on, so a change to either fails CI until both agree.

**Tests**

<details>
<summary>Scenario: each method of the native module's JobSystem names its call and assumes exactly its contract's clauses</summary>

```gherkin
@integration @passed
Scenario: each method of the native module's JobSystem names its call and assumes exactly its contract's clauses
  Given the kernel's JobSystem trait and the native module's implementation
  When  tests/natives-install-lock-trust.test.ts reads both
  Then  every trait method has an implementation whose TRUSTED reason names its call and lists its Note clauses, and planted gaps are reported
```

</details>

</details>

# Glossary

[Glossary](../../../../glossary.md)
