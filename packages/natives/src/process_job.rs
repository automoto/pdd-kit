//! A job object of its own for each command pdd-kit runs on Windows, the counterpart of the process group it runs a
//! command in on Linux and macOS.
//!
//! Windows has no process group to signal: ending a command's own process leaves every process it started running. A
//! job holds the command's process from just after it starts ([`process_job_start`]), every process it starts after
//! that, and those it started in the moment before, which Node.js's own job for the command let go of, so a timeout or
//! an abort ends them all ([`process_job_end`]) and waits until none runs ([`process_job_active`]). The job is made with JOB_OBJECT_LIMIT_KILL_ON_JOB_CLOSE, so if pdd-kit's own process ends
//! first, Windows ends what the job holds. A command that ends by itself leaves what it started running, as on POSIX:
//! its job lets go of them before it is closed ([`process_job_close`] with `keep`).
//!
//! Elsewhere there is no job: each call answers as for an empty one, since the process group does this there.

use napi::Result;
use napi_derive::napi;

#[cfg(windows)]
mod job {
    use std::collections::HashMap;
    use std::sync::atomic::{AtomicU32, Ordering};
    use std::sync::{Mutex, PoisonError};

    use napi::{Error, Result};
    use windows_sys::Win32::Foundation::{CloseHandle, ERROR_NO_MORE_FILES, FILETIME, HANDLE, INVALID_HANDLE_VALUE, WAIT_TIMEOUT};
    use windows_sys::Win32::System::Diagnostics::ToolHelp::{CreateToolhelp32Snapshot, Process32FirstW, Process32NextW, PROCESSENTRY32W, TH32CS_SNAPPROCESS};
    use windows_sys::Win32::System::JobObjects::{
        AssignProcessToJobObject, CreateJobObjectW, IsProcessInJob, JobObjectBasicAccountingInformation, JobObjectExtendedLimitInformation, QueryInformationJobObject,
        SetInformationJobObject, TerminateJobObject, JOBOBJECT_BASIC_ACCOUNTING_INFORMATION, JOBOBJECT_EXTENDED_LIMIT_INFORMATION, JOB_OBJECT_LIMIT_KILL_ON_JOB_CLOSE,
    };
    use windows_sys::Win32::System::Threading::{GetProcessTimes, OpenProcess, TerminateProcess, WaitForSingleObject, PROCESS_QUERY_LIMITED_INFORMATION, PROCESS_SET_QUOTA, PROCESS_SYNCHRONIZE, PROCESS_TERMINATE};

    /// A command's job, and each process the command started before the job held it that Windows wouldn't put in the
    /// job, as one in a job of its own that can't move: those are ended, counted and let go of with the job. HANDLEs are
    /// pointers, kept as integers.
    struct Held {
        job: usize,
        outside: Vec<usize>,
    }

    /// Each command's job made and not yet closed, by the id JavaScript holds.
    static JOBS: Mutex<Option<HashMap<u32, Held>>> = Mutex::new(None);
    static NEXT: AtomicU32 = AtomicU32::new(1);

    /// Sets `job`'s limit flags to `flags` and nothing else: whether Windows took them.
    fn limit(job: HANDLE, flags: u32) -> bool {
        // SAFETY: a zeroed limit structure is a valid one; only the flags given are set.
        unsafe {
            let mut limits: JOBOBJECT_EXTENDED_LIMIT_INFORMATION = std::mem::zeroed();
            limits.BasicLimitInformation.LimitFlags = flags;
            SetInformationJobObject(job, JobObjectExtendedLimitInformation, (&limits as *const JOBOBJECT_EXTENDED_LIMIT_INFORMATION).cast(), std::mem::size_of::<JOBOBJECT_EXTENDED_LIMIT_INFORMATION>() as u32) != 0
        }
    }

    /// Each process Windows lists now, as its id and its parent's id, read whole: an error cuts no list short.
    fn listed() -> std::result::Result<Vec<(u32, u32)>, String> {
        // SAFETY: a snapshot of every process; the handle is closed below.
        let snapshot = unsafe { CreateToolhelp32Snapshot(TH32CS_SNAPPROCESS, 0) };
        if snapshot == INVALID_HANDLE_VALUE {
            return Err(format!("can't list the processes: {}", std::io::Error::last_os_error()));
        }
        let mut found = Vec::new();
        // SAFETY: a zeroed entry is a valid one to fill once its size is set.
        let mut entry: PROCESSENTRY32W = unsafe { std::mem::zeroed() };
        entry.dwSize = std::mem::size_of::<PROCESSENTRY32W>() as u32;
        // SAFETY: an open snapshot, and an entry with its size set.
        let mut more = unsafe { Process32FirstW(snapshot, &mut entry) } != 0;
        while more {
            found.push((entry.th32ProcessID, entry.th32ParentProcessID));
            // SAFETY: as above.
            more = unsafe { Process32NextW(snapshot, &mut entry) } != 0;
        }
        let error = std::io::Error::last_os_error();
        // SAFETY: the snapshot opened above.
        unsafe { CloseHandle(snapshot) };
        // The list ends with ERROR_NO_MORE_FILES; any other error may have cut it short.
        if error.raw_os_error() != Some(ERROR_NO_MORE_FILES as i32) {
            return Err(format!("can't list the processes whole: {error}"));
        }
        Ok(found)
    }

    /// When `process` started, in Windows' 100 ns ticks; None when Windows won't say.
    fn started(process: HANDLE) -> Option<u64> {
        // SAFETY: zeroed FILETIMEs are valid ones to fill; `process` is open with PROCESS_QUERY_LIMITED_INFORMATION.
        unsafe {
            let (mut created, mut exited, mut kernel, mut user): (FILETIME, FILETIME, FILETIME, FILETIME) = (std::mem::zeroed(), std::mem::zeroed(), std::mem::zeroed(), std::mem::zeroed());
            if GetProcessTimes(process, &mut created, &mut exited, &mut kernel, &mut user) == 0 {
                return None;
            }
            Some((u64::from(created.dwHighDateTime) << 32) | u64::from(created.dwLowDateTime))
        }
    }

    /// Opens process `pid` to put it in a job, end it, wait for it and read when it started; None when Windows won't,
    /// as for one that has exited.
    fn open(pid: u32) -> Option<HANDLE> {
        // SAFETY: the rights asked for; the caller closes the handle.
        let process = unsafe { OpenProcess(PROCESS_SET_QUOTA | PROCESS_TERMINATE | PROCESS_SYNCHRONIZE | PROCESS_QUERY_LIMITED_INFORMATION, 0, pid) };
        (!process.is_null()).then_some(process)
    }

    /// The processes the command `pid` started before `job` held it, and those they started, which Windows put in no job
    /// of the command's: a process a job holds starts its own in that job, but Node.js runs a command first in a job of
    /// its own that lets go of what the command starts. Each is found by its parent link, bound to the handle it is
    /// opened by: a process the list names as the child of the command or of one already found is opened, which keeps
    /// its id its own, and taken only when the list read again with that handle open names the same parent, and it
    /// started no earlier than that parent. Every process found stays open while the list is read, so no other process
    /// can take a found one's id, and a process that names it as parent and started after it is its child. Each found
    /// outside the job is put in it, so what it starts from then on is in it too; one in a job of its own that Windows
    /// won't move is kept open instead, as returned, to be ended with the job. The list is read again until it shows
    /// none outside, since one found may have started another before the job held it. One Windows won't list or open,
    /// or whose parent can't be told, is left alone, as every one was before the job looked.
    fn adopt(job: HANDLE, pid: u32, command: HANDLE) -> Vec<HANDLE> {
        let mut outside: Vec<HANDLE> = Vec::new();
        let Some(since) = started(command) else {
            return outside;
        };
        // Each process found, by its id: when it started, and the handle that keeps its id its own (the caller holds
        // the command's).
        let mut found: HashMap<u32, (u64, Option<HANDLE>)> = HashMap::from([(pid, (since, None))]);
        // A process kept outside that starts others, each in a job of its own, could keep the list growing: a bounded
        // number of looks, then what is still unseen isn't held.
        for _ in 0..32 {
            let Ok(listed_first) = listed() else { break };
            let opened: Vec<(u32, u32, HANDLE)> = listed_first
                .into_iter()
                .filter(|(child, parent)| found.contains_key(parent) && !found.contains_key(child))
                .filter_map(|(child, parent)| open(child).map(|process| (child, parent, process)))
                .collect();
            if opened.is_empty() {
                break;
            }
            // With each one open, its id names no other process: the list read now gives that process's own parent.
            let parents: HashMap<u32, u32> = listed().map(|again| again.into_iter().collect()).unwrap_or_default();
            let mut grew = false;
            for (child, parent, process) in opened {
                let after = found[&parent].0;
                let start = started(process).filter(|&start| parents.get(&child) == Some(&parent) && start >= after);
                let Some(start) = start else {
                    // SAFETY: the handle opened above, which nothing keeps.
                    unsafe { CloseHandle(process) };
                    continue;
                };
                found.insert(child, (start, Some(process)));
                let mut inside = 0;
                // SAFETY: open handles of the process and the job.
                if unsafe { IsProcessInJob(process, job, &mut inside) } != 0 && inside == 0 {
                    grew = true;
                    // SAFETY: open handles of the job and the process.
                    if unsafe { AssignProcessToJobObject(job, process) } == 0 {
                        outside.push(process);
                    }
                }
            }
            if !grew {
                break;
            }
        }
        for (_, held) in found.into_values() {
            if let Some(process) = held.filter(|process| !outside.contains(process)) {
                // SAFETY: a handle this call opened, which the job's record doesn't keep.
                unsafe { CloseHandle(process) };
            }
        }
        outside
    }

    /// Makes a job that ends what it holds when its last handle closes, and puts process `pid` in it, and each process
    /// `pid` started before the job held it ([`adopt`]): its id.
    pub fn start(pid: u32) -> Result<u32> {
        // SAFETY: an unnamed job with the default security; the handle is not inheritable.
        let job = unsafe { CreateJobObjectW(std::ptr::null(), std::ptr::null()) };
        if job.is_null() {
            return Err(Error::from_reason(format!("can't make a job object: {}", std::io::Error::last_os_error())));
        }
        let fail = |what: String| {
            // SAFETY: `job`, open, which nothing else holds yet.
            unsafe { CloseHandle(job) };
            Err(Error::from_reason(what))
        };
        if !limit(job, JOB_OBJECT_LIMIT_KILL_ON_JOB_CLOSE) {
            return fail(format!("can't set the job object's limits: {}", std::io::Error::last_os_error()));
        }
        // SAFETY: the rights AssignProcessToJobObject and adopt need; the handle is closed below.
        let process = unsafe { OpenProcess(PROCESS_SET_QUOTA | PROCESS_TERMINATE | PROCESS_QUERY_LIMITED_INFORMATION, 0, pid) };
        if process.is_null() {
            return fail(format!("can't open process {pid}: {}", std::io::Error::last_os_error()));
        }
        // SAFETY: both handles are open.
        let assigned = unsafe { AssignProcessToJobObject(job, process) };
        let error = std::io::Error::last_os_error();
        let outside = if assigned == 0 { Vec::new() } else { adopt(job, pid, process) };
        // SAFETY: the handle opened above.
        unsafe { CloseHandle(process) };
        if assigned == 0 {
            return fail(format!("can't put process {pid} in a job object: {error}"));
        }
        let id = NEXT.fetch_add(1, Ordering::Relaxed);
        JOBS.lock().unwrap_or_else(PoisonError::into_inner).get_or_insert_with(HashMap::new).insert(id, Held { job: job as usize, outside: outside.into_iter().map(|process| process as usize).collect() });
        Ok(id)
    }

    /// `with` given job `id`, while the lock keeps any other call from closing it.
    fn with_job<T>(id: u32, with: impl FnOnce(&Held) -> Result<T>) -> Result<T> {
        let jobs = JOBS.lock().unwrap_or_else(PoisonError::into_inner);
        match jobs.as_ref().and_then(|jobs| jobs.get(&id)) {
            Some(held) => with(held),
            None => Err(Error::from_reason(format!("there is no command job {id}"))),
        }
    }

    /// Ends every process in job `id`, the command's and all it started, and each kept beside it, without waiting for
    /// them to end.
    pub fn end(id: u32) -> Result<()> {
        with_job(id, |held| {
            // Those kept beside the job first, so a job Windows won't end leaves none of them running.
            for &process in &held.outside {
                // SAFETY: a process handle of this module's own, open with PROCESS_TERMINATE. One that has exited
                // already refuses, which leaves nothing to end.
                unsafe { TerminateProcess(process as HANDLE, 1) };
            }
            // SAFETY: an open job handle of this module's own, which the lock keeps open.
            if unsafe { TerminateJobObject(held.job as HANDLE, 1) } == 0 {
                return Err(Error::from_reason(format!("can't end the processes of the command's job: {}", std::io::Error::last_os_error())));
            }
            Ok(())
        })
    }

    /// How many processes are in job `id`, one leaving it once it has exited, and of those kept beside it, how many run.
    pub fn active(id: u32) -> Result<u32> {
        with_job(id, |held| {
            // SAFETY: a zeroed accounting structure is a valid one to fill, and its size is given.
            let (read, info) = unsafe {
                let mut info: JOBOBJECT_BASIC_ACCOUNTING_INFORMATION = std::mem::zeroed();
                let read = QueryInformationJobObject(held.job as HANDLE, JobObjectBasicAccountingInformation, (&mut info as *mut JOBOBJECT_BASIC_ACCOUNTING_INFORMATION).cast(), std::mem::size_of::<JOBOBJECT_BASIC_ACCOUNTING_INFORMATION>() as u32, std::ptr::null_mut());
                (read, info)
            };
            if read == 0 {
                return Err(Error::from_reason(format!("can't read the command's job: {}", std::io::Error::last_os_error())));
            }
            // SAFETY: process handles of this module's own, open with SYNCHRONIZE; a zero wait only asks.
            let running = held.outside.iter().filter(|&&process| unsafe { WaitForSingleObject(process as HANDLE, 0) } == WAIT_TIMEOUT).count() as u32;
            Ok(info.ActiveProcesses.saturating_add(running))
        })
    }

    /// Closes job `id`. With `keep`, it first lets go of what it holds, so they run on; when Windows won't, the job stays
    /// open, so nothing is ended, and the call says why. Without, what it holds is ended, as what was kept beside it is.
    pub fn close(id: u32, keep: bool) -> Result<()> {
        let mut jobs = JOBS.lock().unwrap_or_else(PoisonError::into_inner);
        let Some(held) = jobs.as_ref().and_then(|jobs| jobs.get(&id)) else {
            return Ok(());
        };
        if keep && !limit(held.job as HANDLE, 0) {
            return Err(Error::from_reason(format!("can't let the command's job go of what it started: {}", std::io::Error::last_os_error())));
        }
        let Some(held) = jobs.as_mut().and_then(|jobs| jobs.remove(&id)) else {
            return Ok(());
        };
        // SAFETY: this module's handles, closed once, after their removal; each process one open with PROCESS_TERMINATE.
        unsafe {
            for process in held.outside {
                if !keep {
                    TerminateProcess(process as HANDLE, 1);
                }
                CloseHandle(process as HANDLE);
            }
            CloseHandle(held.job as HANDLE);
        }
        Ok(())
    }
}

/// Puts process `pid`, a command pdd-kit started a moment ago, in a job object of its own, on Windows: its id. The job
/// takes every process the command starts after, and those it started before, found by their parent links, and ends
/// what it holds once its last handle closes, as when pdd-kit's own process ends. Throws when Windows won't put the
/// process in a job, as when a job it is in forbids it. Elsewhere 0.
#[napi]
pub fn process_job_start(pid: u32) -> Result<u32> {
    #[cfg(windows)]
    return job::start(pid);
    #[cfg(not(windows))]
    {
        let _ = pid;
        Ok(0)
    }
}

/// Ends every process in the command's job `id`, on Windows, without waiting for them to end; nothing elsewhere.
#[napi]
pub fn process_job_end(id: u32) -> Result<()> {
    #[cfg(windows)]
    return job::end(id);
    #[cfg(not(windows))]
    {
        let _ = id;
        Ok(())
    }
}

/// How many processes are in the command's job `id`, on Windows: one leaves it once it has exited. 0 elsewhere.
#[napi]
pub fn process_job_active(id: u32) -> Result<u32> {
    #[cfg(windows)]
    return job::active(id);
    #[cfg(not(windows))]
    {
        let _ = id;
        Ok(0)
    }
}

/// Closes the command's job `id`, on Windows. With `keep`, what it holds runs on, as what a command started does on
/// POSIX once the command has ended; without, Windows ends it. Nothing elsewhere.
#[napi]
pub fn process_job_close(id: u32, keep: bool) -> Result<()> {
    #[cfg(windows)]
    return job::close(id, keep);
    #[cfg(not(windows))]
    {
        let _ = (id, keep);
        Ok(())
    }
}
