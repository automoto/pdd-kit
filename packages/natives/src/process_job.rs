//! A job object of its own for each command pdd-kit runs on Windows, the counterpart of the process group it runs a
//! command in on Linux and macOS.
//!
//! Windows has no process group to signal: ending a command's own process leaves every process it started running. A
//! job holds the command's process from just after it starts ([`process_job_start`]), every process it starts after
//! that, and those it started in the moment before, which Node.js's own job for the command let go of, so a timeout or
//! an abort ends them all ([`process_job_end`]) and waits until none runs ([`process_job_active`]). The job is made with
//! JOB_OBJECT_LIMIT_KILL_ON_JOB_CLOSE, so if pdd-kit's own process ends first, Windows ends what the job holds. A command that ends by itself leaves what it started running, as on POSIX:
//! its job lets go of them before it is closed ([`process_job_close`] with `keep`).
//!
//! Elsewhere there is no job: each call answers as for an empty one, since the process group does this there.
//!
//! The decisions on what Windows answers are the kernel's (`kernel/src/process_job.rs`), which Verus proves: this file
//! makes each call through the kernel's `CommandJobSystem`.

use napi::Result;
use napi_derive::napi;

/// The Windows calls of the commands' jobs, as the kernel's `CommandJobSystem` names them. Verus doesn't check this
/// impl: each method's `// TRUSTED:` reason names the call it makes and each clause of the trait's contract it assumes
/// (its `Note:` text), and tests/natives-install-lock-trust.test.ts checks that every method of the trait has one.
#[cfg(windows)]
mod system {
    use std::collections::HashMap;

    use pdd_kit_natives_kernel::process_job::CommandJobSystem;
    use windows_sys::Win32::Foundation::{CloseHandle, GetLastError, ERROR_NO_MORE_FILES, FILETIME, HANDLE, INVALID_HANDLE_VALUE, WAIT_TIMEOUT};
    use windows_sys::Win32::System::Diagnostics::ToolHelp::{CreateToolhelp32Snapshot, Process32FirstW, Process32NextW, PROCESSENTRY32W, TH32CS_SNAPPROCESS};
    use windows_sys::Win32::System::JobObjects::{
        AssignProcessToJobObject, CreateJobObjectW, IsProcessInJob, JobObjectBasicAccountingInformation, JobObjectExtendedLimitInformation, QueryInformationJobObject,
        SetInformationJobObject, TerminateJobObject, JOBOBJECT_BASIC_ACCOUNTING_INFORMATION, JOBOBJECT_EXTENDED_LIMIT_INFORMATION, JOB_OBJECT_LIMIT_KILL_ON_JOB_CLOSE,
    };
    use windows_sys::Win32::System::Threading::{
        GetProcessTimes, OpenProcess, TerminateProcess, WaitForSingleObject, PROCESS_QUERY_LIMITED_INFORMATION, PROCESS_SET_QUOTA, PROCESS_SYNCHRONIZE, PROCESS_TERMINATE,
    };

    /// This process's Windows calls. A HANDLE is a pointer, kept as an integer.
    pub struct Windows;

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
    fn adopted(job: HANDLE, pid: u32, command: HANDLE) -> Vec<HANDLE> {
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

    impl CommandJobSystem for Windows {
        // TRUSTED: CreateJobObjectW with no name, the default security and a handle that isn't inheritable, and
        // GetLastError when it fails. Assumes no clause.
        fn make_job(&mut self) -> Result<usize, u32> {
            // SAFETY: an unnamed job with the default security.
            unsafe {
                let job = CreateJobObjectW(std::ptr::null(), std::ptr::null());
                if job.is_null() { Err(GetLastError()) } else { Ok(job as usize) }
            }
        }

        // TRUSTED: SetInformationJobObject of a zeroed JOBOBJECT_EXTENDED_LIMIT_INFORMATION whose only limit flag is
        // KILL_ON_JOB_CLOSE when `kill` is set and none when it isn't, and GetLastError when it fails. Assumes: Once it
        // succeeded, the job has KILL_ON_JOB_CLOSE exactly when it was asked to. Setting a job's limits changes no
        // process's job. Setting a job's limits records no TerminateProcess.
        fn set_limits(&mut self, job: usize, kill: bool) -> Result<(), u32> {
            // SAFETY: a zeroed limit structure is a valid one; only the flag given is set.
            unsafe {
                let mut limits: JOBOBJECT_EXTENDED_LIMIT_INFORMATION = std::mem::zeroed();
                limits.BasicLimitInformation.LimitFlags = if kill { JOB_OBJECT_LIMIT_KILL_ON_JOB_CLOSE } else { 0 };
                let set = SetInformationJobObject(job as HANDLE, JobObjectExtendedLimitInformation, (&limits as *const JOBOBJECT_EXTENDED_LIMIT_INFORMATION).cast(), std::mem::size_of::<JOBOBJECT_EXTENDED_LIMIT_INFORMATION>() as u32);
                if set == 0 { Err(GetLastError()) } else { Ok(()) }
            }
        }

        // TRUSTED: OpenProcess of the pid with the rights given and a handle that isn't inheritable, and GetLastError when
        // it fails. Assumes: Opening a process changes no job's limits and no process's job.
        fn open_process(&mut self, pid: u32, rights: u32) -> Result<usize, u32> {
            // SAFETY: an open of a process by its id; the caller closes the handle.
            unsafe {
                let process = OpenProcess(rights, 0, pid);
                if process.is_null() { Err(GetLastError()) } else { Ok(process as usize) }
            }
        }

        // TRUSTED: AssignProcessToJobObject of the process into the job, and GetLastError when it fails. Assumes: Once it
        // succeeded, the job holds the process. Putting a process in a job changes no job's limits.
        fn assign(&mut self, job: usize, process: usize, pid: u32) -> Result<(), u32> {
            let _ = pid;
            // SAFETY: both handles are open.
            unsafe {
                if AssignProcessToJobObject(job as HANDLE, process as HANDLE) == 0 { Err(GetLastError()) } else { Ok(()) }
            }
        }

        // TRUSTED: CreateToolhelp32Snapshot, OpenProcess, GetProcessTimes, IsProcessInJob, AssignProcessToJobObject and
        // CloseHandle, as `adopted` makes them, which opens no job and calls neither SetInformationJobObject nor
        // TerminateProcess. Assumes: Putting processes in a job changes no job's limits, takes none out of one, and
        // records no TerminateProcess.
        fn adopt(&mut self, job: usize, pid: u32, process: usize) -> Vec<usize> {
            adopted(job as HANDLE, pid, process as HANDLE).into_iter().map(|kept| kept as usize).collect()
        }

        // TRUSTED: TerminateJobObject of the job, exit code 1, and GetLastError when it fails. Assumes: Ending a job's
        // processes records no TerminateProcess.
        fn end_all(&mut self, job: usize) -> Result<(), u32> {
            // SAFETY: an open job handle of this module's own, which the table's lock keeps open.
            unsafe {
                if TerminateJobObject(job as HANDLE, 1) == 0 { Err(GetLastError()) } else { Ok(()) }
            }
        }

        // TRUSTED: TerminateProcess of the process, exit code 1, its answer not read: one that has exited already
        // refuses, which leaves nothing to end. Assumes: Each TerminateProcess is recorded, in order, and changes no
        // job's limits.
        fn end_process(&mut self, process: usize) {
            // SAFETY: a process handle of this module's own, open with PROCESS_TERMINATE.
            unsafe { TerminateProcess(process as HANDLE, 1) };
        }

        // TRUSTED: QueryInformationJobObject's JobObjectBasicAccountingInformation of the job: its ActiveProcesses, and
        // GetLastError when it fails. Assumes: Windows counts the processes the job holds.
        fn active(&self, job: usize) -> Result<u32, u32> {
            // SAFETY: a zeroed accounting structure is a valid one to fill, and its size is given.
            unsafe {
                let mut info: JOBOBJECT_BASIC_ACCOUNTING_INFORMATION = std::mem::zeroed();
                let read = QueryInformationJobObject(job as HANDLE, JobObjectBasicAccountingInformation, (&mut info as *mut JOBOBJECT_BASIC_ACCOUNTING_INFORMATION).cast(), std::mem::size_of::<JOBOBJECT_BASIC_ACCOUNTING_INFORMATION>() as u32, std::ptr::null_mut());
                if read == 0 { Err(GetLastError()) } else { Ok(info.ActiveProcesses) }
            }
        }

        // TRUSTED: WaitForSingleObject of the process with no wait, whether it timed out. Assumes: A wait on a process
        // times out exactly while the process runs.
        fn running(&self, process: usize) -> bool {
            // SAFETY: a process handle of this module's own, open with SYNCHRONIZE; a zero wait only asks.
            unsafe { WaitForSingleObject(process as HANDLE, 0) == WAIT_TIMEOUT }
        }

        // TRUSTED: CloseHandle of a handle this process opened and hasn't closed. Assumes: Closing a handle changes no
        // job's limits and no process's job, and records no TerminateProcess.
        fn close(&mut self, handle: usize) {
            // SAFETY: a handle opened here, closed once.
            unsafe { CloseHandle(handle as HANDLE) };
        }
    }
}

#[cfg(windows)]
mod job {
    use std::sync::{Mutex, PoisonError};

    use napi::{Error, Result};
    use pdd_kit_natives_kernel::process_job::{close_command_job, command_job_active, end_command_job, start_command_job, CommandFail, CommandJobs};

    use super::system::Windows;

    /// Each command's job made and not yet closed, by the id JavaScript holds, with the processes kept beside it.
    static JOBS: Mutex<Option<CommandJobs>> = Mutex::new(None);

    /// The text of Windows error `code`.
    fn text(code: u32) -> std::io::Error {
        std::io::Error::from_raw_os_error(code as i32)
    }

    /// Runs `step` on the table of the commands' jobs, while the lock keeps any other call from closing one.
    fn with_jobs<T>(step: impl FnOnce(&mut CommandJobs) -> T) -> T {
        let mut jobs = JOBS.lock().unwrap_or_else(PoisonError::into_inner);
        step(jobs.get_or_insert_with(CommandJobs::new))
    }

    /// Makes a job that ends what it holds when its last handle closes, and puts process `pid` in it, and each process
    /// `pid` started before the job held it: its id.
    pub fn start(pid: u32) -> Result<u32> {
        with_jobs(|table| start_command_job(&mut Windows, table, pid)).map_err(|fail| match fail {
            CommandFail::Make(code) => Error::from_reason(format!("can't make a job object: {}", text(code))),
            CommandFail::Limits(code) => Error::from_reason(format!("can't set the job object's limits: {}", text(code))),
            CommandFail::OpenProcess(code) => Error::from_reason(format!("can't open process {pid}: {}", text(code))),
            CommandFail::Assign(code) => Error::from_reason(format!("can't put process {pid} in a job object: {}", text(code))),
            _ => Error::from_reason("can't make a job object: this process has made as many command jobs as it can"),
        })
    }

    /// Ends every process in job `id`, the command's and all it started, and each kept beside it, without waiting for
    /// them to end.
    pub fn end(id: u32) -> Result<()> {
        with_jobs(|table| end_command_job(&mut Windows, table, id)).map_err(|fail| match fail {
            CommandFail::End(code) => Error::from_reason(format!("can't end the processes of the command's job: {}", text(code))),
            _ => Error::from_reason(format!("there is no command job {id}")),
        })
    }

    /// How many processes are in job `id`, one leaving it once it has exited, and of those kept beside it, how many run.
    pub fn active(id: u32) -> Result<u32> {
        with_jobs(|table| command_job_active(&Windows, table, id)).map_err(|fail| match fail {
            CommandFail::Read(code) => Error::from_reason(format!("can't read the command's job: {}", text(code))),
            _ => Error::from_reason(format!("there is no command job {id}")),
        })
    }

    /// Closes job `id`. With `keep`, it first lets go of what it holds, so they run on; when Windows won't, the job stays
    /// open, so nothing is ended, and the call says why. Without, what it holds is ended, as what was kept beside it is.
    pub fn close(id: u32, keep: bool) -> Result<()> {
        with_jobs(|table| close_command_job(&mut Windows, table, id, keep)).map_err(|fail| match fail {
            CommandFail::Release(code) => Error::from_reason(format!("can't let the command's job go of what it started: {}", text(code))),
            _ => Error::from_reason(format!("can't close the command's job {id}")),
        })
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
