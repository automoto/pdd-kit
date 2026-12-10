//! A job object of its own for each command pdd-kit runs on Windows, the counterpart of the process group it runs a
//! command in on Linux and macOS.
//!
//! Windows has no process group to signal: ending a command's own process leaves every process it started running. A
//! job holds the command's process from just after it starts ([`process_job_start`]), and every process it starts after
//! that, so a timeout or an abort ends them all ([`process_job_end`]) and waits until none runs
//! ([`process_job_active`]). The job is made with JOB_OBJECT_LIMIT_KILL_ON_JOB_CLOSE, so if pdd-kit's own process ends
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
    use windows_sys::Win32::Foundation::{CloseHandle, HANDLE};
    use windows_sys::Win32::System::JobObjects::{
        AssignProcessToJobObject, CreateJobObjectW, JobObjectBasicAccountingInformation, JobObjectExtendedLimitInformation, QueryInformationJobObject,
        SetInformationJobObject, TerminateJobObject, JOBOBJECT_BASIC_ACCOUNTING_INFORMATION, JOBOBJECT_EXTENDED_LIMIT_INFORMATION, JOB_OBJECT_LIMIT_KILL_ON_JOB_CLOSE,
    };
    use windows_sys::Win32::System::Threading::{OpenProcess, PROCESS_SET_QUOTA, PROCESS_TERMINATE};

    /// Each command's job made and not yet closed, by the id JavaScript holds. A HANDLE is a pointer, kept as an integer.
    static JOBS: Mutex<Option<HashMap<u32, usize>>> = Mutex::new(None);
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

    /// Makes a job that ends what it holds when its last handle closes, and puts process `pid` in it: its id.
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
        // SAFETY: the rights AssignProcessToJobObject needs; the handle is closed below.
        let process = unsafe { OpenProcess(PROCESS_SET_QUOTA | PROCESS_TERMINATE, 0, pid) };
        if process.is_null() {
            return fail(format!("can't open process {pid}: {}", std::io::Error::last_os_error()));
        }
        // SAFETY: both handles are open.
        let assigned = unsafe { AssignProcessToJobObject(job, process) };
        let error = std::io::Error::last_os_error();
        // SAFETY: the handle opened above.
        unsafe { CloseHandle(process) };
        if assigned == 0 {
            return fail(format!("can't put process {pid} in a job object: {error}"));
        }
        let id = NEXT.fetch_add(1, Ordering::Relaxed);
        JOBS.lock().unwrap_or_else(PoisonError::into_inner).get_or_insert_with(HashMap::new).insert(id, job as usize);
        Ok(id)
    }

    /// `with` given job `id`'s handle, while the lock keeps any other call from closing it.
    fn with_job<T>(id: u32, with: impl FnOnce(HANDLE) -> Result<T>) -> Result<T> {
        let jobs = JOBS.lock().unwrap_or_else(PoisonError::into_inner);
        match jobs.as_ref().and_then(|jobs| jobs.get(&id)) {
            Some(&job) => with(job as HANDLE),
            None => Err(Error::from_reason(format!("there is no command job {id}"))),
        }
    }

    /// Ends every process in job `id`, the command's and all it started, without waiting for them to end.
    pub fn end(id: u32) -> Result<()> {
        with_job(id, |job| {
            // SAFETY: an open job handle of this module's own, which the lock keeps open.
            if unsafe { TerminateJobObject(job, 1) } == 0 {
                return Err(Error::from_reason(format!("can't end the processes of the command's job: {}", std::io::Error::last_os_error())));
            }
            Ok(())
        })
    }

    /// How many processes are in job `id`: one leaves it once it has exited.
    pub fn active(id: u32) -> Result<u32> {
        with_job(id, |job| {
            // SAFETY: a zeroed accounting structure is a valid one to fill, and its size is given.
            let (read, info) = unsafe {
                let mut info: JOBOBJECT_BASIC_ACCOUNTING_INFORMATION = std::mem::zeroed();
                let read = QueryInformationJobObject(job, JobObjectBasicAccountingInformation, (&mut info as *mut JOBOBJECT_BASIC_ACCOUNTING_INFORMATION).cast(), std::mem::size_of::<JOBOBJECT_BASIC_ACCOUNTING_INFORMATION>() as u32, std::ptr::null_mut());
                (read, info)
            };
            if read == 0 {
                return Err(Error::from_reason(format!("can't read the command's job: {}", std::io::Error::last_os_error())));
            }
            Ok(info.ActiveProcesses)
        })
    }

    /// Closes job `id`. With `keep`, it first lets go of what it holds, so they run on; when Windows won't, the job stays
    /// open, so nothing is ended, and the call says why.
    pub fn close(id: u32, keep: bool) -> Result<()> {
        let mut jobs = JOBS.lock().unwrap_or_else(PoisonError::into_inner);
        let Some(&job) = jobs.as_ref().and_then(|jobs| jobs.get(&id)) else {
            return Ok(());
        };
        if keep && !limit(job as HANDLE, 0) {
            return Err(Error::from_reason(format!("can't let the command's job go of what it started: {}", std::io::Error::last_os_error())));
        }
        if let Some(jobs) = jobs.as_mut() {
            jobs.remove(&id);
        }
        // SAFETY: this module's handle of the job, closed once, after its removal.
        unsafe { CloseHandle(job as HANDLE) };
        Ok(())
    }
}

/// Puts process `pid`, a command pdd-kit started a moment ago, in a job object of its own, on Windows: its id. The job
/// takes every process the command starts after, and ends what it holds once its last handle closes, as when pdd-kit's
/// own process ends. Throws when Windows won't put the process in a job, as when a job it is in forbids it. Elsewhere 0.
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
