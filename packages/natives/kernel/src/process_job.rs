//! The job object each command pdd-kit runs on Windows is in: the decisions on Windows' answers when a command's job is
//! made, ended, read and closed. `../src/process_job.rs` makes each Windows call through [`CommandJobSystem`], whose
//! contracts say what is assumed of each call, and keeps the jobs of one Node process in [`CommandJobs`]. Verus proves
//! these functions; the calls themselves are trusted.
//!
//! A command's job holds the command's process and every process it starts, and has KILL_ON_JOB_CLOSE, so closing its
//! last handle ends what it holds, as when pdd-kit's own process ends. Node.js runs a command first in a job of its own
//! that lets go of what the command starts, so the job also takes what the command started before the job held it
//! ([`CommandJobSystem::adopt`]); a process Windows won't move is kept beside the job, open, and is ended, counted and
//! let go of with it. A command that ends by itself leaves what it started running, as on POSIX: its job is closed with
//! `keep`, which takes KILL_ON_JOB_CLOSE away first.

use crate::install_lock::JobTable;
use vstd::hash_map::HashMapWithView;
use vstd::prelude::*;

verus! {

/// The rights the command's process is opened with to put it in a job, and to read when it started, to find what it
/// started before: PROCESS_SET_QUOTA, PROCESS_TERMINATE and PROCESS_QUERY_LIMITED_INFORMATION.
pub const COMMAND_RIGHTS: u32 = 0x1101;

/// Why a command job call failed, with the system's error code: what the caller reports.
pub enum CommandFail {
    /// CreateJobObjectW failed.
    Make(u32),
    /// SetInformationJobObject failed to give a new job KILL_ON_JOB_CLOSE; the job was closed.
    Limits(u32),
    /// OpenProcess failed for the command's process; the job was closed.
    OpenProcess(u32),
    /// AssignProcessToJobObject failed; the job was closed.
    Assign(u32),
    /// TerminateJobObject failed.
    End(u32),
    /// Reading the job's accounting failed.
    Read(u32),
    /// SetInformationJobObject failed to take KILL_ON_JOB_CLOSE away; the job stays open.
    Release(u32),
    /// No job of this id is open here.
    NoJob,
    /// Every job id this process can give out has been given; the job was closed.
    Exhausted,
}

/// The Windows calls of the commands' jobs, one method for each. The native module's implementation in
/// `../src/process_job.rs` makes the call each method names; Verus doesn't check it, so each of its methods carries a
/// `// TRUSTED:` reason naming the call and the clauses of the contract here that it assumes. Each contract says only
/// what the call's documentation says.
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

/// The commands' jobs one Node process has open, by the id JavaScript holds: each job's handle, in a [`JobTable`], and
/// the handles of the processes kept beside it, which Windows wouldn't put in it.
pub struct CommandJobs {
    table: JobTable,
    beside: HashMapWithView<u32, Vec<usize>>,
}

impl CommandJobs {
    /// The handle of each job open here, by its id.
    pub closed spec fn view(&self) -> Map<u32, usize> {
        self.table@
    }

    /// The handles of the processes kept beside each job open here, by its id.
    pub closed spec fn kept(&self) -> Map<u32, Seq<usize>> {
        self.beside@.map_values(|handles: Vec<usize>| handles@)
    }

    /// The id the next job opened here gets: every id given so far is below it.
    pub closed spec fn issued(&self) -> nat {
        self.table.issued()
    }

    /// Whether the jobs are as their functions keep them: the table is, and each job open here, and no other, has its
    /// kept processes.
    pub closed spec fn wf(&self) -> bool {
        &&& self.table.wf()
        &&& self.beside.well_formed()
        &&& self.beside@.dom() == self.table@.dom()
    }

    /// No job, and the first id is 1.
    pub fn new() -> (r: CommandJobs)
        ensures
            r.wf(),
            r@ == Map::<u32, usize>::empty(),
            r.issued() == 1,
    {
        broadcast use {vstd::std_specs::hash::group_hash_axioms, vstd::laws_eq::group_laws_eq};
        let r = CommandJobs { table: JobTable::new(), beside: HashMapWithView::new() };
        assert(r.beside@.dom() =~= r.table@.dom());
        r
    }

    /// Adds `job`, a job just made, with no process kept beside it: the id it gets, never given before, or `None` when
    /// every id has been given.
    pub fn add(&mut self, job: usize) -> (r: Option<u32>)
        requires
            // The jobs are as their functions keep them.
            old(self).wf(),
        ensures
            final(self).wf(),
            r matches Some(id) ==> !old(self)@.contains_key(id) && id == old(self).issued() && final(self)@ == old(self)@.insert(id, job)
                && final(self).kept() == old(self).kept().insert(id, Seq::<usize>::empty()),
            // Note: no id is given only once every id has been.
            r is None <==> old(self).issued() == u32::MAX,
            r is None ==> final(self)@ == old(self)@ && final(self).kept() == old(self).kept(),
    {
        broadcast use {vstd::std_specs::hash::group_hash_axioms, vstd::laws_eq::group_laws_eq};
        match self.table.add(job) {
            Some(id) => {
                self.beside.insert(id, Vec::new());
                assert(self.beside@.dom() =~= self.table@.dom());
                assert(self.kept() =~= old(self).kept().insert(id, Seq::<usize>::empty()));
                Some(id)
            },
            None => None,
        }
    }

    /// Keeps `kept` beside job `id`, a job open here: the processes Windows wouldn't put in it.
    pub fn set_kept(&mut self, id: u32, kept: Vec<usize>)
        requires
            // The jobs are as their functions keep them.
            old(self).wf(),
            old(self)@.contains_key(id),
        ensures
            final(self).wf(),
            final(self)@ == old(self)@,
            final(self).kept() == old(self).kept().insert(id, kept@),
    {
        broadcast use {vstd::std_specs::hash::group_hash_axioms, vstd::laws_eq::group_laws_eq};
        let ghost k = kept@;
        self.beside.insert(id, kept);
        assert(self.beside@.dom() =~= self.table@.dom());
        assert(self.kept() =~= old(self).kept().insert(id, k));
    }

    /// Job `id`'s handle and the processes kept beside it, `None` when no job of that id is open here.
    pub fn get(&self, id: u32) -> (r: Option<(usize, &Vec<usize>)>)
        requires
            // The jobs are as their functions keep them.
            self.wf(),
        ensures
            r matches Some((job, kept)) ==> self@.contains_key(id) && job == self@[id] && kept@ == self.kept()[id],
            r is None ==> !self@.contains_key(id),
    {
        broadcast use {vstd::std_specs::hash::group_hash_axioms, vstd::laws_eq::group_laws_eq};
        match self.table.get(id) {
            Some(job) => match self.beside.get(&id) {
                Some(kept) => Some((job, kept)),
                None => None,
            },
            None => None,
        }
    }

    /// Takes job `id` out: its handle and the processes kept beside it, to let go of once, or `None` when no job of that
    /// id is open here.
    pub fn take(&mut self, id: u32) -> (r: Option<(usize, Vec<usize>)>)
        requires
            // The jobs are as their functions keep them.
            old(self).wf(),
        ensures
            final(self).wf(),
            r matches Some((job, kept)) ==> old(self)@.contains_key(id) && job == old(self)@[id] && kept@ == old(self).kept()[id],
            r is None ==> !old(self)@.contains_key(id),
            final(self)@ == old(self)@.remove(id),
    {
        broadcast use {vstd::std_specs::hash::group_hash_axioms, vstd::laws_eq::group_laws_eq};
        let job = self.table.take(id);
        let kept = self.beside.remove(&id);
        assert(self.beside@.dom() =~= self.table@.dom());
        match job {
            Some(job) => match kept {
                Some(kept) => Some((job, kept)),
                None => None,
            },
            None => None,
        }
    }
}

/// How many of the handles `kept` name a process that still runs, as `system` has it.
pub open spec fn running_count<S: CommandJobSystem>(system: &S, kept: Seq<usize>) -> nat
    decreases kept.len(),
{
    if kept.len() == 0 {
        0
    } else {
        running_count(system, kept.drop_last()) + if system.runs(kept.last()) { 1nat } else { 0nat }
    }
}

/// Closes each handle of `kept`, processes kept beside a job, asking each process to end first when `end` is set.
fn let_go<S: CommandJobSystem>(system: &mut S, kept: &Vec<usize>, end: bool)
    ensures
        final(system).ended() == old(system).ended() + if end { kept@ } else { Seq::<usize>::empty() },
        forall|j: usize| #[trigger] final(system).kills_on_close(j) == old(system).kills_on_close(j),
{
    let mut at: usize = 0;
    while at < kept.len()
        invariant
            at <= kept@.len(),
            system.ended() == old(system).ended() + if end { kept@.subrange(0, at as int) } else { Seq::<usize>::empty() },
            forall|j: usize| #[trigger] system.kills_on_close(j) == old(system).kills_on_close(j),
        decreases kept@.len() - at,
    {
        if end {
            system.end_process(kept[at]);
            assert(kept@.subrange(0, at + 1) =~= kept@.subrange(0, at as int).push(kept@[at as int]));
        }
        system.close(kept[at]);
        at = at + 1;
    }
    assert(kept@.subrange(0, kept@.len() as int) =~= kept@);
}

/// Makes a job for the command whose process is `pid`, with KILL_ON_JOB_CLOSE, puts the process in it, adds it to `jobs`,
/// and puts in it what the process started before ([`CommandJobSystem::adopt`]): its id. When any step fails, the job is
/// closed and the start fails.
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
{
    let job = match system.make_job() {
        Ok(job) => job,
        Err(error) => return Err(CommandFail::Make(error)),
    };
    if let Err(error) = system.set_limits(job, true) {
        system.close(job);
        return Err(CommandFail::Limits(error));
    }
    let process = match system.open_process(pid, COMMAND_RIGHTS) {
        Ok(process) => process,
        Err(error) => {
            system.close(job);
            return Err(CommandFail::OpenProcess(error));
        },
    };
    if let Err(error) = system.assign(job, process, pid) {
        system.close(process);
        system.close(job);
        return Err(CommandFail::Assign(error));
    }
    let id = match jobs.add(job) {
        Some(id) => id,
        None => {
            system.close(process);
            system.close(job);
            return Err(CommandFail::Exhausted);
        },
    };
    let kept = system.adopt(job, pid, process);
    system.close(process);
    jobs.set_kept(id, kept);
    Ok(id)
}

/// Ends every process in the command's job `id`, and each kept beside it, without waiting for them to end.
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
{
    let (job, kept) = match jobs.get(id) {
        Some(found) => found,
        None => return Err(CommandFail::NoJob),
    };
    let mut at: usize = 0;
    while at < kept.len()
        invariant
            at <= kept@.len(),
            kept@ == jobs.kept()[id],
            system.ended() == old(system).ended() + kept@.subrange(0, at as int),
        decreases kept@.len() - at,
    {
        system.end_process(kept[at]);
        assert(kept@.subrange(0, at + 1) =~= kept@.subrange(0, at as int).push(kept@[at as int]));
        at = at + 1;
    }
    assert(kept@.subrange(0, kept@.len() as int) =~= kept@);
    match system.end_all(job) {
        Ok(()) => Ok(()),
        Err(error) => Err(CommandFail::End(error)),
    }
}

/// How many processes are in the command's job `id`, and of those kept beside it, how many still run.
pub fn command_job_active<S: CommandJobSystem>(system: &S, jobs: &CommandJobs, id: u32) -> (r: Result<u32, CommandFail>)
    requires
        // The jobs are as their functions keep them.
        jobs.wf(),
    ensures
        // Note: only a job open here is read.
        r is Ok ==> jobs@.contains_key(id),
        // A command's job counts what Windows counts in it and each process kept beside it that still runs, up to u32::MAX
        r matches Ok(n) ==> n as int == vstd::math::min(system.count(jobs@[id]) + running_count(system, jobs.kept()[id]), u32::MAX as int),
{
    let (job, kept) = match jobs.get(id) {
        Some(found) => found,
        None => return Err(CommandFail::NoJob),
    };
    let mut total = match system.active(job) {
        Ok(count) => count,
        Err(error) => return Err(CommandFail::Read(error)),
    };
    let mut at: usize = 0;
    while at < kept.len()
        invariant
            at <= kept@.len(),
            total as int == vstd::math::min(system.count(job) + running_count(system, kept@.subrange(0, at as int)), u32::MAX as int),
        decreases kept@.len() - at,
    {
        assert(kept@.subrange(0, at + 1).drop_last() =~= kept@.subrange(0, at as int));
        if system.running(kept[at]) && total < u32::MAX {
            total = total + 1;
        }
        at = at + 1;
    }
    assert(kept@.subrange(0, kept@.len() as int) =~= kept@);
    Ok(total)
}

/// Closes the command's job `id`. With `keep`, it first takes KILL_ON_JOB_CLOSE away, so what the job holds runs on, and
/// when Windows won't, the job stays open, so nothing is ended, and the close fails. Without `keep`, each process kept
/// beside the job is ended and the job is closed with its limits as they are, so Windows ends what it holds. Nothing
/// when no job of that id is open here.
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
{
    let job = match jobs.get(id) {
        Some((job, _)) => job,
        None => return Ok(()),
    };
    if keep {
        if let Err(error) = system.set_limits(job, false) {
            return Err(CommandFail::Release(error));
        }
    }
    match jobs.take(id) {
        Some((job, kept)) => {
            let_go(system, &kept, !keep);
            system.close(job);
            Ok(())
        },
        None => Ok(()),
    }
}

} // verus!
