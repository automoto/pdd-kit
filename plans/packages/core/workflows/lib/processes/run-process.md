Status: draft

# `runProcess` Specification

| Author(s) | Tags |
| --- | --- |
| Alex Lavaee | `installer`, `cli`, `mcp`, `proof-backends`, `security` |

# Summary

- **What it does:** Runs a command, puts its process in a job of its own on Windows, ends the job's processes on a timeout or an abort, and closes the job, keeping what the command started when it ended by itself.
- **Entrypoints:**
  - `runProcess` → `started`, `start_command_job`, `end_command_job`, `command_job_active`, `close_command_job`: Runs a command, puts its process in a job of its own on Windows, ends the job's processes on a timeout or an abort, and closes the job, keeping what the command started when it ended by itself.

[Module](__plan__.md) · [Research](../../../../../../research/packages/core/workflows/lib/processes/run-process.md) · [Proof strategy](../../../../../../research/packages/core/workflows/lib/processes/run-process.md#proof-strategy) · [Source](../../../../../../packages/core/src/workflows/lib/processes.ts)

[PDD Kit scope and limits](../../../../../../research/verification-scope.md)

**Conditions and security:** Distinguish normal exit from timeout and cancellation. Track the job that belongs to this command.

## Decisions

[Review: PDD Kit](../../../../../../research/verification-scope.md#intent-review).

# Entrypoints

## 1. `runProcess` → [`started`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/workflows/lib/processes.ts#L115-L348), [`start_command_job`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/natives/kernel/src/process_job.rs#L325-L335), `end_command_job`, `command_job_active`, `close_command_job`

- **Description:** Runs a command, puts its process in a job of its own on Windows, ends the job's processes on a timeout or an abort, and closes the job, keeping what the command started when it ended by itself.

### Formal Spec

<details>
<summary>Formal spec</summary>

[`process_job.rs:325-335`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/natives/kernel/src/process_job.rs#L325-L335)

```rust
pub fn start_command_job<S: CommandJobSystem>(system: &mut S, jobs: &mut CommandJobs, pid: u32) -> (r: Result<u32, CommandFail>)
    requires
        // The jobs are as their functions keep them.
        old(jobs).wf(),
    ensures
        final(jobs).wf(),
        // A command's job ends what it holds when its last handle closes, and holds the command's process from its start
        r matches Ok(id) ==> id == old(jobs).issued() && final(jobs)@ == old(jobs)@.insert(id, final(jobs)@[id])
            && final(system).kills_on_close(final(jobs)@[id]) && final(system).holds(final(jobs)@[id], pid),
        // Note: a start that fails leaves no job open here.
        r is Err ==> final(jobs)@ == old(jobs)@,
```

[`process_job.rs:372-382`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/natives/kernel/src/process_job.rs#L372-L382)

```rust
pub fn end_command_job<S: CommandJobSystem>(system: &mut S, jobs: &CommandJobs, id: u32) -> (r: Result<(), CommandFail>)
    requires
        // The jobs are as their functions keep them.
        jobs.wf(),
    ensures
        // Note: only a job open here is ended.
        r is Ok ==> jobs@.contains_key(id),
        // Each process kept beside a command's job is ended with it, even when Windows won't end the job
        jobs@.contains_key(id) ==> final(system).ended() == old(system).ended() + jobs.kept()[id],
        // Note: a job not open here ends nothing.
        !jobs@.contains_key(id) ==> final(system).ended() == old(system).ended(),
```

[`process_job.rs:408-416`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/natives/kernel/src/process_job.rs#L408-L416)

```rust
pub fn command_job_active<S: CommandJobSystem>(system: &S, jobs: &CommandJobs, id: u32) -> (r: Result<u32, CommandFail>)
    requires
        // The jobs are as their functions keep them.
        jobs.wf(),
    ensures
        // Note: only a job open here is read.
        r is Ok ==> jobs@.contains_key(id),
        // A command's job counts what Windows counts in it and each process kept beside it that still runs, up to u32::MAX
        r matches Ok(n) ==> n as int == vstd::math::min(system.count(jobs@[id]) + running_count(system, jobs.kept()[id]), u32::MAX as int),
```

[`process_job.rs:447-467`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/natives/kernel/src/process_job.rs#L447-L467)

```rust
pub fn close_command_job<S: CommandJobSystem>(system: &mut S, jobs: &mut CommandJobs, id: u32, keep: bool) -> (r: Result<(), CommandFail>)
    requires
        // The jobs are as their functions keep them.
        old(jobs).wf(),
    ensures
        final(jobs).wf(),
        // A command's job is closed with KILL_ON_JOB_CLOSE unless keep is set, and with keep only once that limit is gone
        r is Ok && old(jobs)@.contains_key(id) ==> final(jobs)@ == old(jobs)@.remove(id) && (keep ==> !final(system).kills_on_close(
            old(jobs)@[id],
        )) && (!keep ==> final(system).kills_on_close(old(jobs)@[id]) == old(system).kills_on_close(old(jobs)@[id])),
        // A command's job closed without keep ends each process kept beside it, and with keep ends none
        r is Ok && old(jobs)@.contains_key(id) ==> final(system).ended() == old(system).ended() + if keep {
            Seq::<usize>::empty()
        } else {
            old(jobs).kept()[id]
        },
        // Note: only a close with keep can fail.
        !keep ==> r is Ok,
        // Note: a close of no job open here does nothing, and a close that fails leaves the job open and ends nothing.
        r is Ok && !old(jobs)@.contains_key(id) ==> final(jobs)@ == old(jobs)@ && final(system).ended() == old(system).ended(),
        r is Err ==> final(jobs)@ == old(jobs)@ && final(system).ended() == old(system).ended(),
```

</details>

### Invariants

<details>
<summary>A command's job ends what it holds when its last handle closes, and holds the command's process from its start</summary>

```mermaid
flowchart LR
  A["make job"] --> B["KILL_ON_JOB_CLOSE"]
  B --> C["put the command's process in"]
  C --> D["an id, never given before"]
  D --> E["take what it started before, keep beside what won't move"]
  B -.fails.-> X["job closed, start fails"]
  C -.fails.-> X
  D -.no id left.-> X
```

**Caption:** Whatever a command starts on Windows dies with its job, as when pdd-kit's own process ends.

**Formal spec**

[`process_job.rs:325-335`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/natives/kernel/src/process_job.rs#L325-L335)

```rust
pub fn start_command_job<S: CommandJobSystem>(system: &mut S, jobs: &mut CommandJobs, pid: u32) -> (r: Result<u32, CommandFail>)
    requires
        // The jobs are as their functions keep them.
        old(jobs).wf(),
    ensures
        final(jobs).wf(),
        // A command's job ends what it holds when its last handle closes, and holds the command's process from its start
        r matches Ok(id) ==> id == old(jobs).issued() && final(jobs)@ == old(jobs)@.insert(id, final(jobs)@[id])
            && final(system).kills_on_close(final(jobs)@[id]) && final(system).holds(final(jobs)@[id], pid),
        // Note: a start that fails leaves no job open here.
        r is Err ==> final(jobs)@ == old(jobs)@,
```

[`process_job.rs:49-152`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/natives/kernel/src/process_job.rs#L49-L152)

```rust
pub trait CommandJobSystem {
    /// Whether job `job` has the limit KILL_ON_JOB_CLOSE as the system has it now.
    spec fn kills_on_close(&self, job: usize) -> bool;

    /// Whether process `pid` is in job `job` as the system has it now.
    spec fn holds(&self, job: usize, pid: u32) -> bool;

    /// How many processes job `job` holds, as the system has it now.
    spec fn count(&self, job: usize) -> u32;

    /// Whether process handle `process` names a process that still runs, as the system has it now.
    spec fn runs(&self, process: usize) -> bool;

    /// The process handles TerminateProcess has been called with here, in order.
    spec fn ended(&self) -> Seq<usize>;

    /// CreateJobObjectW with no name and the default security, not inheritable: its handle, `Err` with the error it set
    /// when it failed.
    fn make_job(&mut self) -> (r: Result<usize, u32>);

    /// SetInformationJobObject of `job`: KILL_ON_JOB_CLOSE as its only limit when `kill` is set, and no limit when it
    /// isn't. `Err` with the error it set when it failed.
    fn set_limits(&mut self, job: usize, kill: bool) -> (r: Result<(), u32>)
        ensures
            // Note: Once it succeeded, the job has KILL_ON_JOB_CLOSE exactly when it was asked to.
            r is Ok ==> final(self).kills_on_close(job) == kill,
            // Note: Setting a job's limits changes no process's job.
            forall|j: usize, pid: u32| #[trigger] final(self).holds(j, pid) == old(self).holds(j, pid),
            // Note: Setting a job's limits records no TerminateProcess.
            final(self).ended() == old(self).ended(),
    ;

    /// OpenProcess of `pid` with `rights`, not inheritable: its handle, `Err` with the error it set when it failed.
    fn open_process(&mut self, pid: u32, rights: u32) -> (r: Result<usize, u32>)
        ensures
            // Note: Opening a process changes no job's limits and no process's job.
            forall|j: usize| #[trigger] final(self).kills_on_close(j) == old(self).kills_on_close(j),
            forall|j: usize, other: u32| #[trigger] final(self).holds(j, other) == old(self).holds(j, other),
    ;

    /// AssignProcessToJobObject of `process`, a handle of process `pid`, into `job`. `Err` with the error it set when it
    /// failed.
    fn assign(&mut self, job: usize, process: usize, pid: u32) -> (r: Result<(), u32>)
        ensures
            // Note: Once it succeeded, the job holds the process.
            r is Ok ==> final(self).holds(job, pid),
            // Note: Putting a process in a job changes no job's limits.
            forall|j: usize| #[trigger] final(self).kills_on_close(j) == old(self).kills_on_close(j),
    ;

    /// CreateToolhelp32Snapshot of every process, read until it shows none outside `job` of those process `pid` started
    /// before `job` held it, and those they started: each is found by its parent link, opened, and taken only when a
    /// second snapshot, read with it open, names the same parent and it started no earlier than that parent. Each that
    /// IsProcessInJob says is outside `job` is put in it with AssignProcessToJobObject; each Windows won't move is kept
    /// open, and its handle returned, and every other handle opened is closed. `process` is an open handle of `pid`.
    fn adopt(&mut self, job: usize, pid: u32, process: usize) -> (r: Vec<usize>)
        ensures
            // Note: Putting processes in a job changes no job's limits, takes none out of one, and records no TerminateProcess.
            forall|j: usize| #[trigger] final(self).kills_on_close(j) == old(self).kills_on_close(j),
            forall|j: usize, other: u32| #[trigger] old(self).holds(j, other) ==> final(self).holds(j, other),
            final(self).ended() == old(self).ended(),
    ;

    /// TerminateJobObject of `job`, exit code 1: every process in it is ended. `Err` with the error it set when it failed.
    fn end_all(&mut self, job: usize) -> (r: Result<(), u32>)
        ensures
            // Note: Ending a job's processes records no TerminateProcess.
            final(self).ended() == old(self).ended(),
    ;

    /// TerminateProcess of `process`, exit code 1, a process handle this process opened with PROCESS_TERMINATE; one that
    /// has exited already refuses, which leaves nothing to end.
    fn end_process(&mut self, process: usize)
        ensures
            // Note: Each TerminateProcess is recorded, in order, and changes no job's limits.
            final(self).ended() == old(self).ended().push(process),
            forall|j: usize| #[trigger] final(self).kills_on_close(j) == old(self).kills_on_close(j),
    ;

    /// QueryInformationJobObject's JobObjectBasicAccountingInformation of `job`: its ActiveProcesses, `Err` with the error
    /// it set when it failed.
    fn active(&self, job: usize) -> (r: Result<u32, u32>)
        ensures
            // Note: Windows counts the processes the job holds.
            r matches Ok(n) ==> n == self.count(job),
    ;

    /// WaitForSingleObject of `process`, a process handle this process opened with SYNCHRONIZE, with no wait: whether it
    /// timed out.
    fn running(&self, process: usize) -> (r: bool)
        ensures
            // Note: A wait on a process times out exactly while the process runs.
            r == self.runs(process),
    ;

    /// CloseHandle of `handle`, a handle this process opened and hasn't closed.
    fn close(&mut self, handle: usize)
        ensures
            // Note: Closing a handle changes no job's limits and no process's job, and records no TerminateProcess.
            forall|j: usize| #[trigger] final(self).kills_on_close(j) == old(self).kills_on_close(j),
            forall|j: usize, pid: u32| #[trigger] final(self).holds(j, pid) == old(self).holds(j, pid),
            final(self).ended() == old(self).ended(),
    ;
}
```

**Tests**

<details>
<summary>Scenario: a started job kills on close and holds the command</summary>

```gherkin
@test @proved @spot_started_job_kills_on_close_and_holds_the_command
Scenario: a started job kills on close and holds the command
  Given a system whose calls all succeed
  When  a job is started for process 4242
  Then  it takes id 1, has KILL_ON_JOB_CLOSE and holds 4242
```

</details>

<details>
<summary>Scenario: a started job never lets what it holds run on</summary>

```gherkin
@test @refuted @refute_started_job_keeps_processes
Scenario: a started job never lets what it holds run on
  Given the same start
  When  a proof claims the job has no KILL_ON_JOB_CLOSE
  Then  Verus rejects the claim
```

</details>

<details>
<summary>Scenario: a failed start leaves no job</summary>

```gherkin
@test @proved @spot_failed_start_leaves_no_job
Scenario: a failed start leaves no job
  Given a system that won't set limits or put the process in a job
  When  a job is started
  Then  no job is open here after
```

</details>

</details>

<details>
<summary>Each process kept beside a command's job is ended with it, even when Windows won't end the job</summary>

```mermaid
flowchart LR
  A["end id"] --> K["TerminateProcess each kept beside"]
  K --> J["TerminateJobObject"]
  J -.fails.-> F["error, the kept ones already ended"]
```

**Caption:** A timeout or an abort ends what the command started before its job held it, too.

**Formal spec**

[`process_job.rs:372-382`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/natives/kernel/src/process_job.rs#L372-L382)

```rust
pub fn end_command_job<S: CommandJobSystem>(system: &mut S, jobs: &CommandJobs, id: u32) -> (r: Result<(), CommandFail>)
    requires
        // The jobs are as their functions keep them.
        jobs.wf(),
    ensures
        // Note: only a job open here is ended.
        r is Ok ==> jobs@.contains_key(id),
        // Each process kept beside a command's job is ended with it, even when Windows won't end the job
        jobs@.contains_key(id) ==> final(system).ended() == old(system).ended() + jobs.kept()[id],
        // Note: a job not open here ends nothing.
        !jobs@.contains_key(id) ==> final(system).ended() == old(system).ended(),
```

[`process_job.rs:49-152`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/natives/kernel/src/process_job.rs#L49-L152)

```rust
pub trait CommandJobSystem {
    /// Whether job `job` has the limit KILL_ON_JOB_CLOSE as the system has it now.
    spec fn kills_on_close(&self, job: usize) -> bool;

    /// Whether process `pid` is in job `job` as the system has it now.
    spec fn holds(&self, job: usize, pid: u32) -> bool;

    /// How many processes job `job` holds, as the system has it now.
    spec fn count(&self, job: usize) -> u32;

    /// Whether process handle `process` names a process that still runs, as the system has it now.
    spec fn runs(&self, process: usize) -> bool;

    /// The process handles TerminateProcess has been called with here, in order.
    spec fn ended(&self) -> Seq<usize>;

    /// CreateJobObjectW with no name and the default security, not inheritable: its handle, `Err` with the error it set
    /// when it failed.
    fn make_job(&mut self) -> (r: Result<usize, u32>);

    /// SetInformationJobObject of `job`: KILL_ON_JOB_CLOSE as its only limit when `kill` is set, and no limit when it
    /// isn't. `Err` with the error it set when it failed.
    fn set_limits(&mut self, job: usize, kill: bool) -> (r: Result<(), u32>)
        ensures
            // Note: Once it succeeded, the job has KILL_ON_JOB_CLOSE exactly when it was asked to.
            r is Ok ==> final(self).kills_on_close(job) == kill,
            // Note: Setting a job's limits changes no process's job.
            forall|j: usize, pid: u32| #[trigger] final(self).holds(j, pid) == old(self).holds(j, pid),
            // Note: Setting a job's limits records no TerminateProcess.
            final(self).ended() == old(self).ended(),
    ;

    /// OpenProcess of `pid` with `rights`, not inheritable: its handle, `Err` with the error it set when it failed.
    fn open_process(&mut self, pid: u32, rights: u32) -> (r: Result<usize, u32>)
        ensures
            // Note: Opening a process changes no job's limits and no process's job.
            forall|j: usize| #[trigger] final(self).kills_on_close(j) == old(self).kills_on_close(j),
            forall|j: usize, other: u32| #[trigger] final(self).holds(j, other) == old(self).holds(j, other),
    ;

    /// AssignProcessToJobObject of `process`, a handle of process `pid`, into `job`. `Err` with the error it set when it
    /// failed.
    fn assign(&mut self, job: usize, process: usize, pid: u32) -> (r: Result<(), u32>)
        ensures
            // Note: Once it succeeded, the job holds the process.
            r is Ok ==> final(self).holds(job, pid),
            // Note: Putting a process in a job changes no job's limits.
            forall|j: usize| #[trigger] final(self).kills_on_close(j) == old(self).kills_on_close(j),
    ;

    /// CreateToolhelp32Snapshot of every process, read until it shows none outside `job` of those process `pid` started
    /// before `job` held it, and those they started: each is found by its parent link, opened, and taken only when a
    /// second snapshot, read with it open, names the same parent and it started no earlier than that parent. Each that
    /// IsProcessInJob says is outside `job` is put in it with AssignProcessToJobObject; each Windows won't move is kept
    /// open, and its handle returned, and every other handle opened is closed. `process` is an open handle of `pid`.
    fn adopt(&mut self, job: usize, pid: u32, process: usize) -> (r: Vec<usize>)
        ensures
            // Note: Putting processes in a job changes no job's limits, takes none out of one, and records no TerminateProcess.
            forall|j: usize| #[trigger] final(self).kills_on_close(j) == old(self).kills_on_close(j),
            forall|j: usize, other: u32| #[trigger] old(self).holds(j, other) ==> final(self).holds(j, other),
            final(self).ended() == old(self).ended(),
    ;

    /// TerminateJobObject of `job`, exit code 1: every process in it is ended. `Err` with the error it set when it failed.
    fn end_all(&mut self, job: usize) -> (r: Result<(), u32>)
        ensures
            // Note: Ending a job's processes records no TerminateProcess.
            final(self).ended() == old(self).ended(),
    ;

    /// TerminateProcess of `process`, exit code 1, a process handle this process opened with PROCESS_TERMINATE; one that
    /// has exited already refuses, which leaves nothing to end.
    fn end_process(&mut self, process: usize)
        ensures
            // Note: Each TerminateProcess is recorded, in order, and changes no job's limits.
            final(self).ended() == old(self).ended().push(process),
            forall|j: usize| #[trigger] final(self).kills_on_close(j) == old(self).kills_on_close(j),
    ;

    /// QueryInformationJobObject's JobObjectBasicAccountingInformation of `job`: its ActiveProcesses, `Err` with the error
    /// it set when it failed.
    fn active(&self, job: usize) -> (r: Result<u32, u32>)
        ensures
            // Note: Windows counts the processes the job holds.
            r matches Ok(n) ==> n == self.count(job),
    ;

    /// WaitForSingleObject of `process`, a process handle this process opened with SYNCHRONIZE, with no wait: whether it
    /// timed out.
    fn running(&self, process: usize) -> (r: bool)
        ensures
            // Note: A wait on a process times out exactly while the process runs.
            r == self.runs(process),
    ;

    /// CloseHandle of `handle`, a handle this process opened and hasn't closed.
    fn close(&mut self, handle: usize)
        ensures
            // Note: Closing a handle changes no job's limits and no process's job, and records no TerminateProcess.
            forall|j: usize| #[trigger] final(self).kills_on_close(j) == old(self).kills_on_close(j),
            forall|j: usize, pid: u32| #[trigger] final(self).holds(j, pid) == old(self).holds(j, pid),
            final(self).ended() == old(self).ended(),
    ;
}
```

**Tests**

<details>
<summary>Scenario: ending a job ends each kept process</summary>

```gherkin
@test @proved @spot_end_ends_each_kept
Scenario: ending a job ends each kept process
  Given job 7 with processes 51 and 52 kept beside it
  When  the job is ended
  Then  51 and then 52 are ended
```

</details>

<details>
<summary>Scenario: a kept process never outlives an end</summary>

```gherkin
@test @refuted @refute_kept_process_outlives_end
Scenario: a kept process never outlives an end
  Given the same job
  When  a proof claims fewer than two processes were ended
  Then  Verus rejects the claim
```

</details>

<details>
<summary>Scenario: a job no command has</summary>

```gherkin
@test @proved @spot_unknown_job
Scenario: a job no command has
  Given no job open
  When  id 9 is ended, read and closed
  Then  ending and reading fail, nothing is ended, and closing does nothing
```

</details>

<details>
<summary>Scenario: a job no command has is never ended</summary>

```gherkin
@test @refuted @refute_unknown_job_ended
Scenario: a job no command has is never ended
  Given no job open
  When  a proof claims ending id 9 succeeds
  Then  Verus rejects the claim
```

</details>

</details>

<details>
<summary>A command's job counts what Windows counts in it and each process kept beside it that still runs, up to u32::MAX</summary>

```mermaid
flowchart LR
  W["Windows' count of the job"] --> S["sum, up to u32::MAX"]
  R["kept beside it and still running"] --> S
  S --> Z{"0?"}
  Z -- yes --> D["the wait ends"]
```

**Caption:** pdd-kit waits after a timeout until nothing the command started runs, kept processes included.

**Formal spec**

[`process_job.rs:408-416`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/natives/kernel/src/process_job.rs#L408-L416)

```rust
pub fn command_job_active<S: CommandJobSystem>(system: &S, jobs: &CommandJobs, id: u32) -> (r: Result<u32, CommandFail>)
    requires
        // The jobs are as their functions keep them.
        jobs.wf(),
    ensures
        // Note: only a job open here is read.
        r is Ok ==> jobs@.contains_key(id),
        // A command's job counts what Windows counts in it and each process kept beside it that still runs, up to u32::MAX
        r matches Ok(n) ==> n as int == vstd::math::min(system.count(jobs@[id]) + running_count(system, jobs.kept()[id]), u32::MAX as int),
```

[`process_job.rs:288-296`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/natives/kernel/src/process_job.rs#L288-L296)

```rust
pub open spec fn running_count<S: CommandJobSystem>(system: &S, kept: Seq<usize>) -> nat
    decreases kept.len(),
{
    if kept.len() == 0 {
        0
    } else {
        running_count(system, kept.drop_last()) + if system.runs(kept.last()) { 1nat } else { 0nat }
    }
}
```

**Tests**

<details>
<summary>Scenario: the count adds kept processes that run</summary>

```gherkin
@test @proved @spot_count_adds_kept_that_run
Scenario: the count adds kept processes that run
  Given Windows counts 3 in job 7, beside which 51 and 52 are kept, and only 52 runs
  When  the job is read
  Then  the count is 4, and u32::MAX when Windows counts u32::MAX
```

</details>

<details>
<summary>Scenario: a kept process that runs is never left out</summary>

```gherkin
@test @refuted @refute_running_kept_uncounted
Scenario: a kept process that runs is never left out
  Given Windows counts 0, and 52 runs
  When  a proof claims the count is 0
  Then  Verus rejects the claim
```

</details>

</details>

<details>
<summary>A command's job is closed with KILL_ON_JOB_CLOSE unless keep is set, and with keep only once that limit is gone</summary>

```mermaid
flowchart LR
  A["close, keep"] --> B["take KILL_ON_JOB_CLOSE away"] --> C["close: what it holds runs on"]
  B -.fails.-> D["job stays open: nothing ended"]
  E["close"] --> F["close with KILL_ON_JOB_CLOSE: Windows ends what it holds"]
```

**Caption:** A command that ended by itself leaves what it started running, as on POSIX; a timeout or an abort ends it all.

**Formal spec**

[`process_job.rs:447-467`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/natives/kernel/src/process_job.rs#L447-L467)

```rust
pub fn close_command_job<S: CommandJobSystem>(system: &mut S, jobs: &mut CommandJobs, id: u32, keep: bool) -> (r: Result<(), CommandFail>)
    requires
        // The jobs are as their functions keep them.
        old(jobs).wf(),
    ensures
        final(jobs).wf(),
        // A command's job is closed with KILL_ON_JOB_CLOSE unless keep is set, and with keep only once that limit is gone
        r is Ok && old(jobs)@.contains_key(id) ==> final(jobs)@ == old(jobs)@.remove(id) && (keep ==> !final(system).kills_on_close(
            old(jobs)@[id],
        )) && (!keep ==> final(system).kills_on_close(old(jobs)@[id]) == old(system).kills_on_close(old(jobs)@[id])),
        r is Ok && old(jobs)@.contains_key(id) ==> final(system).ended() == old(system).ended() + if keep {
            Seq::<usize>::empty()
        } else {
            old(jobs).kept()[id]
        },
        // Note: only a close with keep can fail.
        !keep ==> r is Ok,
        // Note: a close of no job open here does nothing, and a close that fails leaves the job open and ends nothing.
        r is Ok && !old(jobs)@.contains_key(id) ==> final(jobs)@ == old(jobs)@ && final(system).ended() == old(system).ended(),
        r is Err ==> final(jobs)@ == old(jobs)@ && final(system).ended() == old(system).ended(),
```

[`process_job.rs:49-152`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/natives/kernel/src/process_job.rs#L49-L152)

```rust
pub trait CommandJobSystem {
    /// Whether job `job` has the limit KILL_ON_JOB_CLOSE as the system has it now.
    spec fn kills_on_close(&self, job: usize) -> bool;

    /// Whether process `pid` is in job `job` as the system has it now.
    spec fn holds(&self, job: usize, pid: u32) -> bool;

    /// How many processes job `job` holds, as the system has it now.
    spec fn count(&self, job: usize) -> u32;

    /// Whether process handle `process` names a process that still runs, as the system has it now.
    spec fn runs(&self, process: usize) -> bool;

    /// The process handles TerminateProcess has been called with here, in order.
    spec fn ended(&self) -> Seq<usize>;

    /// CreateJobObjectW with no name and the default security, not inheritable: its handle, `Err` with the error it set
    /// when it failed.
    fn make_job(&mut self) -> (r: Result<usize, u32>);

    /// SetInformationJobObject of `job`: KILL_ON_JOB_CLOSE as its only limit when `kill` is set, and no limit when it
    /// isn't. `Err` with the error it set when it failed.
    fn set_limits(&mut self, job: usize, kill: bool) -> (r: Result<(), u32>)
        ensures
            // Note: Once it succeeded, the job has KILL_ON_JOB_CLOSE exactly when it was asked to.
            r is Ok ==> final(self).kills_on_close(job) == kill,
            // Note: Setting a job's limits changes no process's job.
            forall|j: usize, pid: u32| #[trigger] final(self).holds(j, pid) == old(self).holds(j, pid),
            // Note: Setting a job's limits records no TerminateProcess.
            final(self).ended() == old(self).ended(),
    ;

    /// OpenProcess of `pid` with `rights`, not inheritable: its handle, `Err` with the error it set when it failed.
    fn open_process(&mut self, pid: u32, rights: u32) -> (r: Result<usize, u32>)
        ensures
            // Note: Opening a process changes no job's limits and no process's job.
            forall|j: usize| #[trigger] final(self).kills_on_close(j) == old(self).kills_on_close(j),
            forall|j: usize, other: u32| #[trigger] final(self).holds(j, other) == old(self).holds(j, other),
    ;

    /// AssignProcessToJobObject of `process`, a handle of process `pid`, into `job`. `Err` with the error it set when it
    /// failed.
    fn assign(&mut self, job: usize, process: usize, pid: u32) -> (r: Result<(), u32>)
        ensures
            // Note: Once it succeeded, the job holds the process.
            r is Ok ==> final(self).holds(job, pid),
            // Note: Putting a process in a job changes no job's limits.
            forall|j: usize| #[trigger] final(self).kills_on_close(j) == old(self).kills_on_close(j),
    ;

    /// CreateToolhelp32Snapshot of every process, read until it shows none outside `job` of those process `pid` started
    /// before `job` held it, and those they started: each is found by its parent link, opened, and taken only when a
    /// second snapshot, read with it open, names the same parent and it started no earlier than that parent. Each that
    /// IsProcessInJob says is outside `job` is put in it with AssignProcessToJobObject; each Windows won't move is kept
    /// open, and its handle returned, and every other handle opened is closed. `process` is an open handle of `pid`.
    fn adopt(&mut self, job: usize, pid: u32, process: usize) -> (r: Vec<usize>)
        ensures
            // Note: Putting processes in a job changes no job's limits, takes none out of one, and records no TerminateProcess.
            forall|j: usize| #[trigger] final(self).kills_on_close(j) == old(self).kills_on_close(j),
            forall|j: usize, other: u32| #[trigger] old(self).holds(j, other) ==> final(self).holds(j, other),
            final(self).ended() == old(self).ended(),
    ;

    /// TerminateJobObject of `job`, exit code 1: every process in it is ended. `Err` with the error it set when it failed.
    fn end_all(&mut self, job: usize) -> (r: Result<(), u32>)
        ensures
            // Note: Ending a job's processes records no TerminateProcess.
            final(self).ended() == old(self).ended(),
    ;

    /// TerminateProcess of `process`, exit code 1, a process handle this process opened with PROCESS_TERMINATE; one that
    /// has exited already refuses, which leaves nothing to end.
    fn end_process(&mut self, process: usize)
        ensures
            // Note: Each TerminateProcess is recorded, in order, and changes no job's limits.
            final(self).ended() == old(self).ended().push(process),
            forall|j: usize| #[trigger] final(self).kills_on_close(j) == old(self).kills_on_close(j),
    ;

    /// QueryInformationJobObject's JobObjectBasicAccountingInformation of `job`: its ActiveProcesses, `Err` with the error
    /// it set when it failed.
    fn active(&self, job: usize) -> (r: Result<u32, u32>)
        ensures
            // Note: Windows counts the processes the job holds.
            r matches Ok(n) ==> n == self.count(job),
    ;

    /// WaitForSingleObject of `process`, a process handle this process opened with SYNCHRONIZE, with no wait: whether it
    /// timed out.
    fn running(&self, process: usize) -> (r: bool)
        ensures
            // Note: A wait on a process times out exactly while the process runs.
            r == self.runs(process),
    ;

    /// CloseHandle of `handle`, a handle this process opened and hasn't closed.
    fn close(&mut self, handle: usize)
        ensures
            // Note: Closing a handle changes no job's limits and no process's job, and records no TerminateProcess.
            forall|j: usize| #[trigger] final(self).kills_on_close(j) == old(self).kills_on_close(j),
            forall|j: usize, pid: u32| #[trigger] final(self).holds(j, pid) == old(self).holds(j, pid),
            final(self).ended() == old(self).ended(),
    ;
}
```

**Tests**

<details>
<summary>Scenario: a kept job lets go first</summary>

```gherkin
@test @proved @spot_kept_job_lets_go
Scenario: a kept job lets go first
  Given a started job
  When  it is closed with keep
  Then  its id names no job after, and it no longer has KILL_ON_JOB_CLOSE
```

</details>

<details>
<summary>Scenario: a kept job never still kills</summary>

```gherkin
@test @refuted @refute_kept_job_still_kills
Scenario: a kept job never still kills
  Given a started job closed with keep
  When  a proof claims it still has KILL_ON_JOB_CLOSE
  Then  Verus rejects the claim
```

</details>

<details>
<summary>Scenario: a job closed without keep kills</summary>

```gherkin
@test @proved @spot_closed_job_kills
Scenario: a job closed without keep kills
  Given a started job
  When  it is closed without keep
  Then  its id names no job after, and it still has KILL_ON_JOB_CLOSE
```

</details>

<details>
<summary>Scenario: a job closed without keep never lets go</summary>

```gherkin
@test @refuted @refute_closed_job_lets_go
Scenario: a job closed without keep never lets go
  Given a started job closed without keep
  When  a proof claims its KILL_ON_JOB_CLOSE was taken away
  Then  Verus rejects the claim
```

</details>

</details>

<details>
<summary>A command's job closed without keep ends each process kept beside it, and with keep ends none</summary>

```mermaid
flowchart LR
  A["close"] --> E["TerminateProcess each kept, then close its handle"]
  K["close, keep"] --> C["close each kept handle: it runs on"]
```

**Caption:** What the command started before its job held it is let go of or ended exactly as the job's own processes are.

**Formal spec**

[`process_job.rs:447-467`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/natives/kernel/src/process_job.rs#L447-L467)

```rust
pub fn close_command_job<S: CommandJobSystem>(system: &mut S, jobs: &mut CommandJobs, id: u32, keep: bool) -> (r: Result<(), CommandFail>)
    requires
        // The jobs are as their functions keep them.
        old(jobs).wf(),
    ensures
        final(jobs).wf(),
        r is Ok && old(jobs)@.contains_key(id) ==> final(jobs)@ == old(jobs)@.remove(id) && (keep ==> !final(system).kills_on_close(
            old(jobs)@[id],
        )) && (!keep ==> final(system).kills_on_close(old(jobs)@[id]) == old(system).kills_on_close(old(jobs)@[id])),
        // A command's job closed without keep ends each process kept beside it, and with keep ends none
        r is Ok && old(jobs)@.contains_key(id) ==> final(system).ended() == old(system).ended() + if keep {
            Seq::<usize>::empty()
        } else {
            old(jobs).kept()[id]
        },
        // Note: only a close with keep can fail.
        !keep ==> r is Ok,
        // Note: a close of no job open here does nothing, and a close that fails leaves the job open and ends nothing.
        r is Ok && !old(jobs)@.contains_key(id) ==> final(jobs)@ == old(jobs)@ && final(system).ended() == old(system).ended(),
        r is Err ==> final(jobs)@ == old(jobs)@ && final(system).ended() == old(system).ended(),
```

[`process_job.rs:49-152`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/natives/kernel/src/process_job.rs#L49-L152)

```rust
pub trait CommandJobSystem {
    /// Whether job `job` has the limit KILL_ON_JOB_CLOSE as the system has it now.
    spec fn kills_on_close(&self, job: usize) -> bool;

    /// Whether process `pid` is in job `job` as the system has it now.
    spec fn holds(&self, job: usize, pid: u32) -> bool;

    /// How many processes job `job` holds, as the system has it now.
    spec fn count(&self, job: usize) -> u32;

    /// Whether process handle `process` names a process that still runs, as the system has it now.
    spec fn runs(&self, process: usize) -> bool;

    /// The process handles TerminateProcess has been called with here, in order.
    spec fn ended(&self) -> Seq<usize>;

    /// CreateJobObjectW with no name and the default security, not inheritable: its handle, `Err` with the error it set
    /// when it failed.
    fn make_job(&mut self) -> (r: Result<usize, u32>);

    /// SetInformationJobObject of `job`: KILL_ON_JOB_CLOSE as its only limit when `kill` is set, and no limit when it
    /// isn't. `Err` with the error it set when it failed.
    fn set_limits(&mut self, job: usize, kill: bool) -> (r: Result<(), u32>)
        ensures
            // Note: Once it succeeded, the job has KILL_ON_JOB_CLOSE exactly when it was asked to.
            r is Ok ==> final(self).kills_on_close(job) == kill,
            // Note: Setting a job's limits changes no process's job.
            forall|j: usize, pid: u32| #[trigger] final(self).holds(j, pid) == old(self).holds(j, pid),
            // Note: Setting a job's limits records no TerminateProcess.
            final(self).ended() == old(self).ended(),
    ;

    /// OpenProcess of `pid` with `rights`, not inheritable: its handle, `Err` with the error it set when it failed.
    fn open_process(&mut self, pid: u32, rights: u32) -> (r: Result<usize, u32>)
        ensures
            // Note: Opening a process changes no job's limits and no process's job.
            forall|j: usize| #[trigger] final(self).kills_on_close(j) == old(self).kills_on_close(j),
            forall|j: usize, other: u32| #[trigger] final(self).holds(j, other) == old(self).holds(j, other),
    ;

    /// AssignProcessToJobObject of `process`, a handle of process `pid`, into `job`. `Err` with the error it set when it
    /// failed.
    fn assign(&mut self, job: usize, process: usize, pid: u32) -> (r: Result<(), u32>)
        ensures
            // Note: Once it succeeded, the job holds the process.
            r is Ok ==> final(self).holds(job, pid),
            // Note: Putting a process in a job changes no job's limits.
            forall|j: usize| #[trigger] final(self).kills_on_close(j) == old(self).kills_on_close(j),
    ;

    /// CreateToolhelp32Snapshot of every process, read until it shows none outside `job` of those process `pid` started
    /// before `job` held it, and those they started: each is found by its parent link, opened, and taken only when a
    /// second snapshot, read with it open, names the same parent and it started no earlier than that parent. Each that
    /// IsProcessInJob says is outside `job` is put in it with AssignProcessToJobObject; each Windows won't move is kept
    /// open, and its handle returned, and every other handle opened is closed. `process` is an open handle of `pid`.
    fn adopt(&mut self, job: usize, pid: u32, process: usize) -> (r: Vec<usize>)
        ensures
            // Note: Putting processes in a job changes no job's limits, takes none out of one, and records no TerminateProcess.
            forall|j: usize| #[trigger] final(self).kills_on_close(j) == old(self).kills_on_close(j),
            forall|j: usize, other: u32| #[trigger] old(self).holds(j, other) ==> final(self).holds(j, other),
            final(self).ended() == old(self).ended(),
    ;

    /// TerminateJobObject of `job`, exit code 1: every process in it is ended. `Err` with the error it set when it failed.
    fn end_all(&mut self, job: usize) -> (r: Result<(), u32>)
        ensures
            // Note: Ending a job's processes records no TerminateProcess.
            final(self).ended() == old(self).ended(),
    ;

    /// TerminateProcess of `process`, exit code 1, a process handle this process opened with PROCESS_TERMINATE; one that
    /// has exited already refuses, which leaves nothing to end.
    fn end_process(&mut self, process: usize)
        ensures
            // Note: Each TerminateProcess is recorded, in order, and changes no job's limits.
            final(self).ended() == old(self).ended().push(process),
            forall|j: usize| #[trigger] final(self).kills_on_close(j) == old(self).kills_on_close(j),
    ;

    /// QueryInformationJobObject's JobObjectBasicAccountingInformation of `job`: its ActiveProcesses, `Err` with the error
    /// it set when it failed.
    fn active(&self, job: usize) -> (r: Result<u32, u32>)
        ensures
            // Note: Windows counts the processes the job holds.
            r matches Ok(n) ==> n == self.count(job),
    ;

    /// WaitForSingleObject of `process`, a process handle this process opened with SYNCHRONIZE, with no wait: whether it
    /// timed out.
    fn running(&self, process: usize) -> (r: bool)
        ensures
            // Note: A wait on a process times out exactly while the process runs.
            r == self.runs(process),
    ;

    /// CloseHandle of `handle`, a handle this process opened and hasn't closed.
    fn close(&mut self, handle: usize)
        ensures
            // Note: Closing a handle changes no job's limits and no process's job, and records no TerminateProcess.
            forall|j: usize| #[trigger] final(self).kills_on_close(j) == old(self).kills_on_close(j),
            forall|j: usize, pid: u32| #[trigger] final(self).holds(j, pid) == old(self).holds(j, pid),
            final(self).ended() == old(self).ended(),
    ;
}
```

**Tests**

<details>
<summary>Scenario: a close ends the kept processes unless keep is set</summary>

```gherkin
@test @proved @spot_close_ends_kept_unless_kept
Scenario: a close ends the kept processes unless keep is set
  Given job 7 with processes 51 and 52 kept beside it
  When  it is closed without keep, and another such job with keep
  Then  the first ends 51 and then 52, the second ends none, and neither id names a job after
```

</details>

<details>
<summary>Scenario: a close with keep never ends a kept process</summary>

```gherkin
@test @refuted @refute_kept_job_ends_kept
Scenario: a close with keep never ends a kept process
  Given the same job
  When  a proof claims closing it with keep ended a process
  Then  Verus rejects the claim
```

</details>

</details>

<details>
<summary>Each method of the native module's CommandJobSystem names its Windows call and assumes exactly its contract's clauses</summary>

```mermaid
flowchart LR
  T["CommandJobSystem: each method's contract"] --> C{"test reads both"}
  N["native method: TRUSTED reason"] --> C
  C -- "call and clauses match" --> P["passes"]
  C -- "a method, call or clause differs" --> F["fails, naming it"]
```

**Caption:** What the proofs assume of each Windows call is what the native module's comment says it relies on, so a change to either fails CI until both agree.

**Tests**

<details>
<summary>Scenario: each method of the native module's CommandJobSystem names its call and assumes exactly its contract's clauses</summary>

```gherkin
@integration @passed
Scenario: each method of the native module's CommandJobSystem names its call and assumes exactly its contract's clauses
  Given the kernel's CommandJobSystem trait and the native module's implementation
  When  tests/natives-install-lock-trust.test.ts reads both
  Then  every trait method has an implementation whose TRUSTED reason names its call and lists its Note clauses, and a planted gap is reported
```

</details>

</details>

# Glossary

[Glossary](../../../../../glossary.md)
