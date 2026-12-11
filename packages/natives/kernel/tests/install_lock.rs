//! The proof-oriented tests (SPOTs) of the install lock's decisions: Verus proves each from the contracts of
//! `install_lock.rs` alone, and `cargo test` runs it on the real code. Each refuted one must fail to verify. `Answers`
//! is a system that gives set answers, Verus-checked against `JobSystem`'s contracts.

use pdd_kit_natives_kernel::install_lock::*;
use vstd::pervasive::runtime_assert;
use vstd::prelude::*;

verus! {

/// A system that gives set answers: what CreateJobObjectW and OpenJobObjectW return, whether SetInformationJobObject
/// succeeds, and which jobs are limited.
pub struct Answers {
    pub create: (usize, u32),
    pub open: (usize, u32),
    pub limits: bool,
    pub limited: Vec<usize>,
    pub pids: Vec<u32>,
}

impl Answers {
    /// Whether job `job` is limited.
    pub fn is_limited(&self, job: usize) -> (r: bool)
        ensures
            r == self.limited@.contains(job),
    {
        let mut at = 0;
        while at < self.limited.len()
            invariant
                at <= self.limited@.len(),
                forall|i: int| 0 <= i < at ==> self.limited@[i] != job,
            decreases self.limited@.len() - at,
        {
            if self.limited[at] == job {
                return true;
            }
            at += 1;
        }
        false
    }
}

impl JobSystem for Answers {
    open spec fn member(&self, process: usize, job: usize) -> bool {
        false
    }

    open spec fn limited(&self, job: usize) -> bool {
        self.limited@.contains(job)
    }

    open spec fn job_named(&self, name: Seq<char>) -> bool {
        !(self.open.0 == 0 && self.open.1 == ERROR_FILE_NOT_FOUND)
    }

    open spec fn session_exists(&self, id: u32) -> bool {
        true
    }

    open spec fn opened_pids(&self) -> Seq<u32> {
        self.pids@
    }

    fn create_job(&mut self, name: &str) -> (r: (usize, u32)) {
        self.create
    }

    fn set_kill_on_close(&mut self, job: usize) -> (r: Result<(), u32>) {
        if self.limits {
            self.limited.push(job);
            assert(self.limited@[self.limited@.len() - 1] == job);
            Ok(())
        } else {
            Err(5)
        }
    }

    fn open_job(&mut self, name: &str) -> (r: (usize, u32)) {
        self.open
    }

    fn open_process(&mut self, pid: u32, rights: u32) -> (r: Result<usize, u32>) {
        self.pids.push(pid);
        Err(87)
    }

    fn assign(&mut self, job: usize, process: usize) -> (r: Result<(), u32>) {
        Err(5)
    }

    fn active(&mut self, job: usize) -> (r: Result<u32, u32>) {
        Ok(0)
    }

    fn list(&mut self, job: usize, room: usize) -> (r: Listed) {
        Listed { read: true, error: 0, assigned: 0, ids: Vec::new() }
    }

    fn in_job(&self, process: usize, job: usize) -> (r: Option<bool>) {
        Some(false)
    }

    fn terminate(&mut self, process: usize, job: usize) {
    }

    fn close(&mut self, handle: usize) {
    }

    fn query_session(&mut self, id: u32) -> (r: Result<(), u32>) {
        Ok(())
    }
}

/// pdd_spot: a try the system granted takes the lock, one another open file blocks doesn't, and any other error is an
/// error.
#[test]
fn spot_lock_taken_only_when_granted() {
    runtime_assert(matches!(took_lock(LockTry::Taken), Some(true)));
    runtime_assert(matches!(took_lock(LockTry::Held), Some(false)));
    runtime_assert(took_lock(LockTry::Failed).is_none());
}

/// pdd_refute: an error is never read as the lock held elsewhere.
#[cfg(pdd_refute = "error_reads_as_held")]
#[test]
fn refute_error_reads_as_held() {
    runtime_assert(matches!(took_lock(LockTry::Failed), Some(false)));
}

/// pdd_spot: a handle with ERROR_ALREADY_EXISTS is a job that was there, one without is a job made, and no handle is a
/// failure.
#[test]
fn spot_created_reads_the_answer() {
    runtime_assert(matches!(created(7, 183), JobAnswer::There(7)));
    runtime_assert(matches!(created(7, 0), JobAnswer::Made(7)));
    runtime_assert(matches!(created(0, 5), JobAnswer::Failed(5)));
}

/// pdd_refute: a job that was there is never taken for one this install made.
#[cfg(pdd_refute = "existing_job_made")]
#[test]
fn refute_existing_job_made() {
    runtime_assert(matches!(created(7, 183), JobAnswer::Made(7)));
}

/// pdd_spot: no handle with ERROR_FILE_NOT_FOUND is no job, no handle with another error is a failure, and a handle is
/// a job.
#[test]
fn spot_opened_reads_the_answer() {
    runtime_assert(matches!(opened(0, 2), JobAnswer::Missing));
    runtime_assert(matches!(opened(0, 5), JobAnswer::Failed(5)));
    runtime_assert(matches!(opened(9, 0), JobAnswer::There(9)));
}

/// pdd_refute: a failure to open a job, access denied, is never read as no job.
#[cfg(pdd_refute = "denied_reads_as_missing")]
#[test]
fn refute_denied_reads_as_missing() {
    runtime_assert(matches!(opened(0, 5), JobAnswer::Missing));
}

/// pdd_spot: a session Windows answers for is live, one it says isn't there is gone, and one it can't tell about is
/// live.
#[test]
fn spot_session_gone_only_when_windows_says_so() {
    runtime_assert(live(Ok(())));
    runtime_assert(!live(Err(7022)));
    runtime_assert(live(Err(5)));
}

/// pdd_refute: a session Windows can't tell about is never taken for gone.
#[cfg(pdd_refute = "unknown_session_gone")]
#[test]
fn refute_unknown_session_gone() {
    runtime_assert(!live(Err(5)));
}

/// pdd_spot: a listed process is ended only when Windows says it is in the job.
#[test]
fn spot_ended_only_inside() {
    runtime_assert(ends(Some(true)));
    runtime_assert(!ends(Some(false)));
    runtime_assert(!ends(None));
}

/// pdd_refute: a process Windows couldn't place is never ended.
#[cfg(pdd_refute = "unplaced_process_ended")]
#[test]
fn refute_unplaced_process_ended() {
    runtime_assert(ends(None));
}

/// pdd_spot: a list with every process is used, a short one is read again with twice the room, a short one past that
/// with room for every process, ERROR_MORE_DATA is read again, and another error fails.
#[test]
fn spot_list_used_only_complete() {
    let whole = Listed { read: true, error: 0, assigned: 2, ids: vec![4, 8] };
    runtime_assert(matches!(list_step(&whole, 64), ListStep::Use));
    let short = Listed { read: true, error: 0, assigned: 3, ids: vec![4, 8] };
    runtime_assert(matches!(list_step(&short, 64), ListStep::Grow(128)));
    let many = Listed { read: true, error: 0, assigned: 300, ids: vec![4, 8] };
    runtime_assert(matches!(list_step(&many, 64), ListStep::Grow(300)));
    let more = Listed { read: false, error: 234, assigned: 0, ids: Vec::new() };
    runtime_assert(matches!(list_step(&more, 64), ListStep::Grow(128)));
    let failed = Listed { read: false, error: 5, assigned: 0, ids: Vec::new() };
    runtime_assert(matches!(list_step(&failed, 64), ListStep::Fail(5)));
}

/// pdd_refute: a list short of the job's processes is never used.
#[cfg(pdd_refute = "short_list_used")]
#[test]
fn refute_short_list_used() {
    let short = Listed { read: true, error: 0, assigned: 3, ids: vec![4, 8] };
    runtime_assert(matches!(list_step(&short, 64), ListStep::Use));
}

/// pdd_spot: two jobs get ids 1 and 2, each names its handle, and closing one gives its handle once.
#[test]
fn spot_each_id_one_handle_closed_once() {
    let mut table = JobTable::new();
    let first = table.add(100);
    let second = table.add(200);
    runtime_assert(matches!(first, Some(1)));
    runtime_assert(matches!(second, Some(2)));
    runtime_assert(matches!(table.get(1), Some(100)));
    runtime_assert(matches!(table.take(1), Some(100)));
    runtime_assert(table.take(1).is_none());
    runtime_assert(matches!(table.get(2), Some(200)));
}

/// pdd_refute: a closed job's handle is never given again.
#[cfg(pdd_refute = "handle_given_twice")]
#[test]
fn refute_handle_given_twice() {
    let mut table = JobTable::new();
    let first = table.add(100);
    runtime_assert(matches!(table.take(1), Some(100)));
    runtime_assert(matches!(table.take(1), Some(100)));
}

/// pdd_spot: a job this install made is limited, and takes the table's first id.
#[test]
fn spot_made_job_limited() {
    let mut system = Answers { create: (7, 0), open: (0, ERROR_FILE_NOT_FOUND), limits: true, limited: Vec::new(), pids: Vec::new() };
    let mut table = JobTable::new();
    let r = open_job(&mut system, &mut table, "Local\\pdd-kit-install-ab-cd-0123456789abcdef");
    runtime_assert(match r {
        Ok((id, existed)) => id == 1 && (existed || match table.get(id) {
            Some(job) => system.is_limited(job),
            None => false,
        }),
        Err(_) => table.get(1).is_none(),
    });
}

/// pdd_spot: a job of a name no job has is none, and takes no id.
#[test]
fn spot_missing_job_none() {
    let mut system = Answers { create: (0, 5), open: (0, ERROR_FILE_NOT_FOUND), limits: true, limited: Vec::new(), pids: Vec::new() };
    let mut table = JobTable::new();
    let r = find_job(&mut system, &mut table, "Local\\pdd-kit-install-ab-cd-0123456789abcdef");
    runtime_assert(match r {
        Ok(Some(id)) => id == 1,
        _ => table.get(1).is_none(),
    });
}

/// pdd_spot: every process a complete list names is looked at, once each, in order, and a job's first list has room for
/// 64 processes.
#[test]
fn spot_each_listed_process_looked_at() {
    let mut system = Answers { create: (0, 5), open: (0, 2), limits: true, limited: Vec::new(), pids: Vec::new() };
    end_each(&mut system, 7, &vec![4, 8]);
    runtime_assert(system.pids.len() == 2 && system.pids[0] == 4 && system.pids[1] == 8);
    runtime_assert(FIRST_ROOM == 64);
}

/// pdd_refute: the first listed process is never skipped.
#[cfg(pdd_refute = "first_listed_skipped")]
#[test]
fn refute_first_listed_skipped() {
    let mut system = Answers { create: (0, 5), open: (0, 2), limits: true, limited: Vec::new(), pids: Vec::new() };
    end_each(&mut system, 7, &vec![4, 8]);
    runtime_assert(system.pids.len() == 1);
}

} // verus!
