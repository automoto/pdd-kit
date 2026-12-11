//! The proof-oriented tests (SPOTs) of the commands' jobs: Verus proves each from the contracts of `process_job.rs`
//! alone, and `cargo test` runs it on the real code. Each refuted one must fail to verify. `Answers` is a system that
//! gives set answers, Verus-checked against `CommandJobSystem`'s contracts.

use pdd_kit_natives_kernel::process_job::*;
use vstd::pervasive::runtime_assert;
use vstd::prelude::*;

verus! {

/// A system that gives set answers, and keeps the one job it was last asked about: whether that job has
/// KILL_ON_JOB_CLOSE, and the one process it was last asked to put in a job. With `keeps_two`, the command started
/// processes 51 and 52 before the job held it, and Windows wouldn't move them; `count` is what Windows counts in a job,
/// `running` the one process handle that still runs, and `ended` each process handle ended, in order.
pub struct Answers {
    pub job: usize,
    pub works: bool,
    pub kill_on: bool,
    pub kill_job: usize,
    pub held_on: bool,
    pub held_job: usize,
    pub held_pid: u32,
    pub keeps_two: bool,
    pub count: u32,
    pub running: usize,
    pub ended: Vec<usize>,
}

impl CommandJobSystem for Answers {
    open spec fn kills_on_close(&self, job: usize) -> bool {
        self.kill_on && self.kill_job == job
    }

    open spec fn holds(&self, job: usize, pid: u32) -> bool {
        self.held_on && self.held_job == job && self.held_pid == pid
    }

    open spec fn count(&self, job: usize) -> u32 {
        self.count
    }

    open spec fn runs(&self, process: usize) -> bool {
        process == self.running
    }

    open spec fn ended(&self) -> Seq<usize> {
        self.ended@
    }

    fn make_job(&mut self) -> (r: Result<usize, u32>) {
        Ok(self.job)
    }

    fn set_limits(&mut self, job: usize, kill: bool) -> (r: Result<(), u32>) {
        if self.works {
            self.kill_on = kill;
            self.kill_job = job;
            Ok(())
        } else {
            Err(5)
        }
    }

    fn open_process(&mut self, pid: u32, rights: u32) -> (r: Result<usize, u32>) {
        Ok(42)
    }

    fn assign(&mut self, job: usize, process: usize, pid: u32) -> (r: Result<(), u32>) {
        if self.works {
            self.held_on = true;
            self.held_job = job;
            self.held_pid = pid;
            Ok(())
        } else {
            Err(5)
        }
    }

    fn adopt(&mut self, job: usize, pid: u32, process: usize) -> (r: Vec<usize>) {
        let mut kept = Vec::new();
        if self.keeps_two {
            kept.push(51);
            kept.push(52);
        }
        kept
    }

    fn end_all(&mut self, job: usize) -> (r: Result<(), u32>) {
        Ok(())
    }

    fn end_process(&mut self, process: usize) {
        self.ended.push(process);
    }

    fn active(&self, job: usize) -> (r: Result<u32, u32>) {
        Ok(self.count)
    }

    fn running(&self, process: usize) -> (r: bool) {
        process == self.running
    }

    fn close(&mut self, handle: usize) {
    }
}

/// A system whose calls all succeed, with job 7, which keeps no process beside it.
fn working() -> (r: Answers)
    ensures
        r.job == 7 && r.works && !r.keeps_two && r.ended@ == Seq::<usize>::empty(),
{
    Answers { job: 7, works: true, kill_on: false, kill_job: 0, held_on: false, held_job: 0, held_pid: 0, keeps_two: false, count: 0, running: 0, ended: Vec::new() }
}

/// A system whose calls all succeed, where Windows counts `count` processes in a job and process handle 52 still runs.
fn counting(count: u32) -> (r: Answers)
    ensures
        r.job == 7 && r.works && r.keeps_two && r.count == count && r.running == 52 && r.ended@ == Seq::<usize>::empty(),
{
    Answers { job: 7, works: true, kill_on: false, kill_job: 0, held_on: false, held_job: 0, held_pid: 0, keeps_two: true, count, running: 52, ended: Vec::new() }
}

/// The handle of job `id`, `None` when no job of that id is open.
fn job_of(jobs: &CommandJobs, id: u32) -> (r: Option<usize>)
    requires
        jobs.wf(),
    ensures
        r == if jobs@.contains_key(id) { Some(jobs@[id]) } else { None::<usize> },
{
    match jobs.get(id) {
        Some((job, _)) => Some(job),
        None => None,
    }
}

/// Jobs with one, job 7, kept beside which are processes 51 and 52.
fn one_with_two_kept() -> (r: CommandJobs)
    ensures
        r.wf() && r@ == Map::<u32, usize>::empty().insert(1, 7) && r.kept()[1] == seq![51usize, 52usize],
{
    let mut jobs = CommandJobs::new();
    let mut kept = Vec::new();
    kept.push(51);
    kept.push(52);
    let added = jobs.add(7);
    assert(added == Some(1u32));
    jobs.set_kept(1, kept);
    jobs
}

/// pdd_spot: a started command's job takes the table's first id, ends what it holds when its last handle closes, and
/// holds the command's process.
#[test]
fn spot_started_job_kills_on_close_and_holds_the_command() {
    let mut system = working();
    let mut table = CommandJobs::new();
    let r = start_command_job(&mut system, &mut table, 4242);
    runtime_assert(match r {
        Ok(id) => id == 1 && match job_of(&table, 1) {
            Some(job) => system.kill_on && system.kill_job == job && system.held_on && system.held_job == job && system.held_pid
                == 4242,
            None => false,
        },
        Err(_) => job_of(&table, 1).is_none(),
    });
}

/// pdd_refute: a started command's job never lets what it holds run on once its last handle closes.
#[cfg(pdd_refute = "started_job_keeps_processes")]
#[test]
fn refute_started_job_keeps_processes() {
    let mut system = working();
    let mut table = CommandJobs::new();
    let r = start_command_job(&mut system, &mut table, 4242);
    runtime_assert(match r {
        Ok(_) => !system.kill_on,
        Err(_) => true,
    });
}

/// pdd_spot: a start whose process can't be put in the job leaves no job open here.
#[test]
fn spot_failed_start_leaves_no_job() {
    let mut system = Answers { job: 7, works: false, kill_on: false, kill_job: 0, held_on: false, held_job: 0, held_pid: 0, keeps_two: false, count: 0, running: 0, ended: Vec::new() };
    let mut table = CommandJobs::new();
    let r = start_command_job(&mut system, &mut table, 4242);
    runtime_assert(match r {
        Ok(_) => system.held_on,
        Err(_) => job_of(&table, 1).is_none(),
    });
}

/// pdd_spot: a job closed with keep has KILL_ON_JOB_CLOSE taken away first, and its id names no job after.
#[test]
fn spot_kept_job_lets_go() {
    let mut system = working();
    let mut table = CommandJobs::new();
    let started = start_command_job(&mut system, &mut table, 4242);
    if let Ok(id) = started {
        if let Some(job) = job_of(&table, id) {
            let r = close_command_job(&mut system, &mut table, id, true);
            runtime_assert(match r {
                Ok(()) => job_of(&table, id).is_none() && !(system.kill_on && system.kill_job == job),
                Err(_) => job_of(&table, id).is_some(),
            });
        }
    }
}

/// pdd_refute: a job closed with keep never still ends what it holds.
#[cfg(pdd_refute = "kept_job_still_kills")]
#[test]
fn refute_kept_job_still_kills() {
    let mut system = working();
    let mut table = CommandJobs::new();
    let started = start_command_job(&mut system, &mut table, 4242);
    if let Ok(id) = started {
        if let Some(job) = job_of(&table, id) {
            let r = close_command_job(&mut system, &mut table, id, true);
            runtime_assert(match r {
                Ok(()) => system.kill_on && system.kill_job == job,
                Err(_) => true,
            });
        }
    }
}

/// pdd_spot: a job closed without keep is closed with KILL_ON_JOB_CLOSE, so Windows ends what it holds.
#[test]
fn spot_closed_job_kills() {
    let mut system = working();
    let mut table = CommandJobs::new();
    let started = start_command_job(&mut system, &mut table, 4242);
    if let Ok(id) = started {
        if let Some(job) = job_of(&table, id) {
            let r = close_command_job(&mut system, &mut table, id, false);
            runtime_assert(match r {
                Ok(()) => job_of(&table, id).is_none() && system.kill_on && system.kill_job == job,
                Err(_) => job_of(&table, id).is_some(),
            });
        }
    }
}

/// pdd_refute: a job closed without keep never has its KILL_ON_JOB_CLOSE taken away.
#[cfg(pdd_refute = "closed_job_lets_go")]
#[test]
fn refute_closed_job_lets_go() {
    let mut system = working();
    let mut table = CommandJobs::new();
    let started = start_command_job(&mut system, &mut table, 4242);
    if let Ok(id) = started {
        if let Some(job) = job_of(&table, id) {
            let r = close_command_job(&mut system, &mut table, id, false);
            runtime_assert(match r {
                Ok(()) => !(system.kill_on && system.kill_job == job),
                Err(_) => true,
            });
        }
    }
}

/// pdd_spot: ending or reading a job no command has fails and ends nothing, and closing it does nothing.
#[test]
fn spot_unknown_job() {
    let mut system = working();
    let mut table = CommandJobs::new();
    runtime_assert(command_job_active(&system, &table, 9).is_err());
    runtime_assert(end_command_job(&mut system, &table, 9).is_err());
    let r = close_command_job(&mut system, &mut table, 9, false);
    runtime_assert(job_of(&table, 9).is_none() && system.ended.len() == 0);
}

/// pdd_refute: a job no command has is never ended.
#[cfg(pdd_refute = "unknown_job_ended")]
#[test]
fn refute_unknown_job_ended() {
    let mut system = working();
    let table = CommandJobs::new();
    runtime_assert(end_command_job(&mut system, &table, 9).is_ok());
}

/// pdd_spot: ending a job ends each process kept beside it, in order.
#[test]
fn spot_end_ends_each_kept() {
    let mut system = working();
    let jobs = one_with_two_kept();
    let r = end_command_job(&mut system, &jobs, 1);
    runtime_assert(system.ended.len() == 2 && system.ended[0] == 51 && system.ended[1] == 52);
}

/// pdd_refute: a process kept beside a job is never left running when the job is ended.
#[cfg(pdd_refute = "kept_process_outlives_end")]
#[test]
fn refute_kept_process_outlives_end() {
    let mut system = working();
    let jobs = one_with_two_kept();
    let r = end_command_job(&mut system, &jobs, 1);
    runtime_assert(system.ended.len() < 2);
}

/// pdd_spot: a job's count is what Windows counts in it and each process kept beside it that still runs, and stops at
/// u32::MAX.
#[test]
fn spot_count_adds_kept_that_run() {
    proof {
        reveal_with_fuel(running_count, 3);
    }
    let system = counting(3);
    let jobs = one_with_two_kept();
    runtime_assert(match command_job_active(&system, &jobs, 1) {
        Ok(n) => n == 4,
        Err(_) => true,
    });
    let full = counting(u32::MAX);
    runtime_assert(match command_job_active(&full, &jobs, 1) {
        Ok(n) => n == u32::MAX,
        Err(_) => true,
    });
}

/// pdd_refute: a job whose kept process still runs is never counted as Windows counts it alone.
#[cfg(pdd_refute = "running_kept_uncounted")]
#[test]
fn refute_running_kept_uncounted() {
    proof {
        reveal_with_fuel(running_count, 3);
    }
    let system = counting(0);
    let jobs = one_with_two_kept();
    runtime_assert(match command_job_active(&system, &jobs, 1) {
        Ok(n) => n == 0,
        Err(_) => true,
    });
}

/// pdd_spot: a job closed without keep ends each process kept beside it, in order, and one closed with keep ends none.
#[test]
fn spot_close_ends_kept_unless_kept() {
    let mut system = working();
    let mut jobs = one_with_two_kept();
    let r = close_command_job(&mut system, &mut jobs, 1, false);
    runtime_assert(match r {
        Ok(()) => system.ended.len() == 2 && system.ended[0] == 51 && system.ended[1] == 52 && job_of(&jobs, 1).is_none(),
        Err(_) => false,
    });
    let mut other = working();
    let mut kept = one_with_two_kept();
    let r = close_command_job(&mut other, &mut kept, 1, true);
    runtime_assert(match r {
        Ok(()) => other.ended.len() == 0 && job_of(&kept, 1).is_none(),
        Err(_) => other.ended.len() == 0,
    });
}

/// pdd_refute: a job closed with keep never ends a process kept beside it.
#[cfg(pdd_refute = "kept_job_ends_kept")]
#[test]
fn refute_kept_job_ends_kept() {
    let mut system = working();
    let mut jobs = one_with_two_kept();
    let r = close_command_job(&mut system, &mut jobs, 1, true);
    runtime_assert(system.ended.len() > 0);
}

} // verus!
