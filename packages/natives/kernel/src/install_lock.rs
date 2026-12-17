//! The install lock's decisions on the system's answers: whether a try took the lock, and on Windows, the jobs an
//! install's commands run in and the sessions it asks about. `../src/install_lock.rs` makes each Windows call through
//! [`JobSystem`], whose contracts say what is assumed of each call, and keeps the jobs of one Node process in a
//! [`JobTable`]. Verus proves these functions; the calls themselves are trusted.
//!
//! The install lock's TLA+ model (`packages/core/src/backends/InstallLock.model`) takes these as its install's steps: a try holds the lock only
//! when the system granted it, so at most one install holds it (`OneHolder`); an install goes on past another session's
//! job only once Windows says that session is gone, ends a killed holder's processes only in that holder's job, and
//! starts its own command only once no process is left in it (`StartsOnlyWhenQuiet`, `OneInstallWrites`).

use vstd::hash_map::HashMapWithView;
use vstd::prelude::*;

verus! {

/// Windows' ERROR_FILE_NOT_FOUND: no object has the name asked for.
pub const ERROR_FILE_NOT_FOUND: u32 = 2;

/// Windows' ERROR_ALREADY_EXISTS: a named object was there already, and its handle is returned.
pub const ERROR_ALREADY_EXISTS: u32 = 183;

/// Windows' ERROR_MORE_DATA: the buffer given was too small for all the answer.
pub const ERROR_MORE_DATA: u32 = 234;

/// Windows' ERROR_CTX_WINSTATION_NOT_FOUND: no session has the id asked about.
pub const ERROR_CTX_WINSTATION_NOT_FOUND: u32 = 7022;

/// The rights a process is opened with to put it in a job: PROCESS_SET_QUOTA and PROCESS_TERMINATE.
pub const ASSIGN_RIGHTS: u32 = 0x0101;

/// The rights a process is opened with to end it once it is known to be in a job: PROCESS_TERMINATE and
/// PROCESS_QUERY_LIMITED_INFORMATION.
pub const END_RIGHTS: u32 = 0x1001;

/// How many process ids the first read of a job's processes has room for.
pub const FIRST_ROOM: usize = 64;

/// What a try at the install lock got from the system (`File::try_lock`, `flock` or `LockFileEx`).
pub enum LockTry {
    /// The system gave this open file the lock.
    Taken,
    /// The system refused it, as another open file of the same file holds the lock (`WouldBlock`).
    Held,
    /// Any other error.
    Failed,
}

/// Whether a try at the install lock took it: `Some(true)` when the system gave the lock, `Some(false)` when another
/// open file holds it, and `None` for any other error, which the caller throws.
pub fn took_lock(answer: LockTry) -> (r: Option<bool>)
    ensures
        // The install lock is reported taken only when the system granted it, and held elsewhere only when the system said another open file holds it
        r == match answer {
            LockTry::Taken => Some(true),
            LockTry::Held => Some(false),
            LockTry::Failed => None::<bool>,
        },
{
    match answer {
        LockTry::Taken => Some(true),
        LockTry::Held => Some(false),
        LockTry::Failed => None,
    }
}

/// What reading a job's process list (QueryInformationJobObject's JobObjectBasicProcessIdList) gave: whether the call
/// succeeded, the error it set when it didn't, how many processes the job has (NumberOfAssignedProcesses) and the ids it
/// wrote (ProcessIdList, NumberOfProcessIdsInList of them).
pub struct Listed {
    pub read: bool,
    pub error: u32,
    pub assigned: usize,
    pub ids: Vec<u32>,
}

/// Why a job call failed, with the system's error code: what the caller reports.
pub enum JobFail {
    /// CreateJobObjectW or OpenJobObjectW failed.
    Open(u32),
    /// SetInformationJobObject failed for a job this install made, whose handle was then closed.
    Limits(u32),
    /// OpenProcess failed for a process to put in a job.
    OpenProcess(u32),
    /// AssignProcessToJobObject failed.
    Assign(u32),
    /// Reading the job's accounting failed.
    Read(u32),
    /// Reading the job's process list failed.
    List(u32),
    /// No job of this id is open here.
    NoJob,
    /// Every job id this process can give out has been given.
    Exhausted,
}

/// The Windows calls the install's jobs and sessions are made with, one method for each. The native module's
/// implementation in `../src/install_lock.rs` makes the call each method names; Verus doesn't check it, so each of its
/// methods carries a `// TRUSTED:` reason naming the call and the clauses of the contract here that it assumes. Each
/// contract says only what the call's documentation says.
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

/// The jobs one Node process has open, each by the id JavaScript holds: every id names one handle, and an id is given
/// once.
pub struct JobTable {
    next: u32,
    jobs: HashMapWithView<u32, usize>,
}

impl JobTable {
    /// The handle of each job open here, by its id.
    pub closed spec fn view(&self) -> Map<u32, usize> {
        self.jobs@
    }

    /// The id the next job opened here gets: every id given so far is below it.
    pub closed spec fn issued(&self) -> nat {
        self.next as nat
    }

    /// Whether the table is as its functions keep it: every id open here was given, and below the next.
    pub closed spec fn wf(&self) -> bool {
        &&& self.jobs.well_formed()
        &&& forall|id: u32| #[trigger] self.jobs@.contains_key(id) ==> id < self.next
    }

    /// A table with no job, whose first id is 1.
    pub fn new() -> (r: JobTable)
        ensures
            r.wf(),
            r@ == Map::<u32, usize>::empty(),
            r.issued() == 1,
    {
        broadcast use {vstd::std_specs::hash::group_hash_axioms, vstd::laws_eq::group_laws_eq};
        JobTable { next: 1, jobs: HashMapWithView::new() }
    }

    /// Adds `handle`, a job just opened: the id it gets, never given before, or `None` when every id has been given.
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
    {
        if self.next == u32::MAX {
            return None;
        }
        let id = self.next;
        self.jobs.insert(id, handle);
        self.next = id + 1;
        Some(id)
    }

    /// The handle of job `id`, `None` when no job of that id is open here.
    pub fn get(&self, id: u32) -> (r: Option<usize>)
        requires
            // The table is as its functions keep it.
            self.wf(),
        ensures
            r == if self@.contains_key(id) { Some(self@[id]) } else { None::<usize> },
    {
        match self.jobs.get(&id) {
            Some(handle) => Some(*handle),
            None => None,
        }
    }

    /// Takes job `id` out of the table: its handle, to close once, or `None` when no job of that id is open here.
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
    {
        self.jobs.remove(&id)
    }
}

/// What a call that makes or opens a named job got: the handle, 0 when it failed, and GetLastError read right after.
pub enum JobAnswer {
    /// A job this install made.
    Made(usize),
    /// A job that was there already, held by another process.
    There(usize),
    /// No job has the name (OpenJobObjectW's ERROR_FILE_NOT_FOUND).
    Missing,
    /// The call failed for another reason.
    Failed(u32),
}

/// What CreateJobObjectW's `handle` and `error` say: a job made, one there already, or a failure.
pub fn created(handle: usize, error: u32) -> (r: JobAnswer)
    ensures
        // A job is reported made by this install only when Windows made it, and there already only when Windows said so
        r == if handle == 0 { JobAnswer::Failed(error) } else if error == ERROR_ALREADY_EXISTS { JobAnswer::There(handle) } else { JobAnswer::Made(handle) },
{
    if handle == 0 {
        JobAnswer::Failed(error)
    } else if error == ERROR_ALREADY_EXISTS {
        JobAnswer::There(handle)
    } else {
        JobAnswer::Made(handle)
    }
}

/// What OpenJobObjectW's `handle` and `error` say: a job a process holds, no job of the name, or a failure.
pub fn opened(handle: usize, error: u32) -> (r: JobAnswer)
    ensures
        // A recorded job is reported gone only when Windows says no job has its name, and any other failure is an error
        r == if handle != 0 { JobAnswer::There(handle) } else if error == ERROR_FILE_NOT_FOUND { JobAnswer::Missing } else { JobAnswer::Failed(error) },
{
    if handle != 0 {
        JobAnswer::There(handle)
    } else if error == ERROR_FILE_NOT_FOUND {
        JobAnswer::Missing
    } else {
        JobAnswer::Failed(error)
    }
}

/// Whether a session whose WTSQuerySessionInformationW got `answer` may be there.
pub fn live(answer: Result<(), u32>) -> (r: bool)
    ensures
        // A Windows session is reported gone only when Windows says no session has its id, and live when Windows can't tell
        r == (answer != Err::<(), u32>(ERROR_CTX_WINSTATION_NOT_FOUND)),
{
    match answer {
        Ok(()) => true,
        Err(error) => error != ERROR_CTX_WINSTATION_NOT_FOUND,
    }
}

/// Whether a listed process whose IsProcessInJob got `inside` is ended.
pub fn ends(inside: Option<bool>) -> (r: bool)
    ensures
        // A listed process is ended only when Windows says the process its handle names is in the install's job
        r == (inside == Some(true)),
{
    match inside {
        Some(true) => true,
        _ => false,
    }
}

/// Opens the job named `name`, making it when no process holds it, and adds it to `table`: its id, and whether it was
/// there already. A job this install made gets KILL_ON_JOB_CLOSE as its only limit, or is closed and the open fails; one
/// that was there keeps the limits it has.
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
{
    let (handle, error) = system.create_job(name);
    let (job, existed) = match created(handle, error) {
        JobAnswer::Made(job) => {
            if let Err(error) = system.set_kill_on_close(job) {
                system.close(job);
                return Err(JobFail::Limits(error));
            }
            (job, false)
        },
        JobAnswer::There(job) => (job, true),
        JobAnswer::Missing => return Err(JobFail::Open(error)),
        JobAnswer::Failed(error) => return Err(JobFail::Open(error)),
    };
    match table.add(job) {
        Some(id) => Ok((id, existed)),
        None => {
            system.close(job);
            Err(JobFail::Exhausted)
        },
    }
}

/// Opens the job named `name` when a process holds it, never making one, and adds it to `table`: its id; `None` when
/// Windows says no job has that name.
pub fn find_job<S: JobSystem>(system: &mut S, table: &mut JobTable, name: &str) -> (r: Result<Option<u32>, JobFail>)
    requires
        // The table is as its functions keep it.
        old(table).wf(),
    ensures
        final(table).wf(),
        // Note: no job is reported only when Windows says no job has the name.
        r == Ok(None::<u32>) ==> !final(system).job_named(name@) && final(table)@ == old(table)@,
        r matches Ok(Some(id)) ==> id == old(table).issued() && final(table)@ == old(table)@.insert(id, final(table)@[id]),
        r is Err ==> final(table)@ == old(table)@,
{
    let (handle, error) = system.open_job(name);
    let job = match opened(handle, error) {
        JobAnswer::There(job) => job,
        JobAnswer::Missing => return Ok(None),
        JobAnswer::Made(job) => job,
        JobAnswer::Failed(error) => return Err(JobFail::Open(error)),
    };
    match table.add(job) {
        Some(id) => Ok(Some(id)),
        None => {
            system.close(job);
            Err(JobFail::Exhausted)
        },
    }
}

/// Puts process `pid` in job `id`: `Ok` only when Windows put it there.
pub fn assign_to_job<S: JobSystem>(system: &mut S, table: &JobTable, id: u32, pid: u32) -> (r: Result<(), JobFail>)
    requires
        // The table is as its functions keep it.
        table.wf(),
    ensures
        // Note: a process is reported in the job only when the job is open here and Windows put it there.
        r is Ok ==> table@.contains_key(id),
{
    let job = match table.get(id) {
        Some(job) => job,
        None => return Err(JobFail::NoJob),
    };
    let process = match system.open_process(pid, ASSIGN_RIGHTS) {
        Ok(process) => process,
        Err(error) => return Err(JobFail::OpenProcess(error)),
    };
    let assigned = system.assign(job, process);
    system.close(process);
    match assigned {
        Ok(()) => Ok(()),
        Err(error) => Err(JobFail::Assign(error)),
    }
}

/// How many processes are in job `id`.
pub fn job_active<S: JobSystem>(system: &mut S, table: &JobTable, id: u32) -> (r: Result<u32, JobFail>)
    requires
        // The table is as its functions keep it.
        table.wf(),
    ensures
        r is Ok ==> table@.contains_key(id),
{
    let job = match table.get(id) {
        Some(job) => job,
        None => return Err(JobFail::NoJob),
    };
    match system.active(job) {
        Ok(count) => Ok(count),
        Err(error) => Err(JobFail::Read(error)),
    }
}

/// What a read of a job's process list says to do: read again with room for `Grow`'s ids, use the ids it wrote, or
/// fail with the error the read set.
pub enum ListStep {
    Grow(usize),
    Use,
    Fail(u32),
}

/// Whether a read of a job's process list wrote every process the job had at that read.
pub open spec fn complete(listed: Listed) -> bool {
    listed.read && listed.ids@.len() >= listed.assigned
}

/// The room the next read of a job's process list gets, after one with room for `room` ids found `assigned` processes:
/// twice the room, or more when the job has more processes, and the largest room once twice is past it.
pub open spec fn more_room(room: usize, assigned: usize) -> usize {
    let doubled = if room > usize::MAX / 2 { usize::MAX } else { (room * 2) as usize };
    if assigned > doubled { assigned } else { doubled }
}

/// What to do with `listed`, a read with room for `room` ids.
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
{
    let more = !listed.read && listed.error == ERROR_MORE_DATA;
    if !listed.read && !more {
        return ListStep::Fail(listed.error);
    }
    if more || listed.ids.len() < listed.assigned {
        if room == usize::MAX {
            return ListStep::Fail(ERROR_MORE_DATA);
        }
        let doubled = if room > usize::MAX / 2 { usize::MAX } else { room * 2 };
        let next = if listed.assigned > doubled { listed.assigned } else { doubled };
        return ListStep::Grow(next);
    }
    ListStep::Use
}

/// Ends process `pid` when the process a handle of it names is in job `job`.
pub fn end_in_job<S: JobSystem>(system: &mut S, job: usize, pid: u32)
    ensures
        // Note: the process is looked at with one open.
        final(system).opened_pids() == old(system).opened_pids().push(pid),
{
    let process = match system.open_process(pid, END_RIGHTS) {
        Ok(process) => process,
        Err(_) => return,
    };
    let inside = system.in_job(process, job);
    if ends(inside) {
        system.terminate(process, job);
    }
    system.close(process);
}

/// Ends each process of `ids`, the ids a complete list of job `job` names, when the process a handle of it names is in
/// the job.
pub fn end_each<S: JobSystem>(system: &mut S, job: usize, ids: &Vec<u32>)
    ensures
        // Every process a complete list names is looked at, once each, in the list's order
        final(system).opened_pids() == old(system).opened_pids() + ids@,
{
    let mut at = 0;
    while at < ids.len()
        invariant
            // The processes before `at` have been looked at, in order.
            at <= ids@.len(),
            system.opened_pids() == old(system).opened_pids() + ids@.subrange(0, at as int),
        // Each listed process is looked at once.
        decreases ids@.len() - at,
    {
        end_in_job(system, job, ids[at]);
        proof {
            assert(ids@.subrange(0, at + 1) =~= ids@.subrange(0, at as int).push(ids@[at as int]));
        }
        at += 1;
    }
    proof {
        assert(ids@.subrange(0, ids@.len() as int) =~= ids@);
    }
}

/// Ends each process in job `id`, one by one, from a list of every process the job has, without waiting for them to
/// end: each listed process is ended only when Windows says the process its handle names is in the job, so an id a
/// process that ended left, used again, ends nothing else.
pub fn terminate_job<S: JobSystem>(system: &mut S, table: &JobTable, id: u32) -> (r: Result<(), JobFail>)
    requires
        // The table is as its functions keep it.
        table.wf(),
    ensures
        r is Ok ==> table@.contains_key(id),
{
    let job = match table.get(id) {
        Some(job) => job,
        None => return Err(JobFail::NoJob),
    };
    let mut room = FIRST_ROOM;
    loop
        invariant
            // The job stays open here, and each read has room for an id.
            table@.contains_key(id),
            room > 0,
        // Each read again has more room, up to the most there is.
        decreases usize::MAX - room,
    {
        let listed = system.list(job, room);
        match list_step(&listed, room) {
            ListStep::Fail(error) => return Err(JobFail::List(error)),
            ListStep::Grow(next) => {
                room = next;
            },
            ListStep::Use => {
                end_each(system, job, &listed.ids);
                return Ok(());
            },
        }
    }
}

/// Closes job `id`'s handle and takes it out of `table`; nothing when no job of that id is open here.
pub fn close_job<S: JobSystem>(system: &mut S, table: &mut JobTable, id: u32)
    requires
        // The table is as its functions keep it.
        old(table).wf(),
    ensures
        final(table).wf(),
        final(table)@ == old(table)@.remove(id),
{
    if let Some(job) = table.take(id) {
        system.close(job);
    }
}

/// Whether Windows session `id` may be there: false only when Windows says no session has that id.
pub fn session_live<S: JobSystem>(system: &mut S, id: u32) -> (r: bool)
    ensures
        // Note: a session is reported gone only when Windows says it isn't there.
        !r ==> !final(system).session_exists(id),
{
    live(system.query_session(id))
}

} // verus!
