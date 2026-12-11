//! The lock of installing one tool at one version, which the system holds, never pdd-kit's own records of who runs.
//!
//! [`install_lock_try`] takes an exclusive lock on a file Node opened, by Node's own file descriptor: `flock` on Linux
//! and macOS, `LockFileEx` on Windows (Rust's `File::try_lock`). On Linux and macOS a lock taken with `flock` belongs to
//! the open file, and stays held for as long as any process holds a descriptor of it: the installer passes a descriptor
//! of a second lock file to each command it runs, so that lock is held for as long as anything the commands started
//! keeps it, also after the installer is killed. On Windows the system releases a `LockFileEx` lock when the process
//! that took it ends, inherited handles or not; there, every command is put in a job object of the install's own before
//! it starts anything ([`install_job_assign`]), which lets no process break away.
//!
//! Each install that holds the lock on Windows makes a job of its own, with a name of its own ([`install_job_open`]),
//! which the installs waiting for the lock find by that name and hold ([`install_job_find`]): the system kills every
//! process in a job once no process holds it, and the install that takes the lock next ends what a killed holder's
//! commands started ([`install_job_terminate`]) and waits until none of it runs ([`install_job_active`]). A job is never
//! used for another install's commands: once the install that put a process in it was killed, Windows refuses every
//! process put in it after (ERROR_INVALID_PARAMETER or ERROR_ACCESS_DENIED). An install only ever finds a holder's job,
//! and never makes one of its name, so a job it finds is that holder's. A job's name is its session's own
//! ([`install_session`], [`install_session_live`]).

//!
//! The decisions on what the system answers are the kernel's (`kernel/src/install_lock.rs`), which Verus proves: this
//! file makes the calls, and on Windows makes each job and session call through the kernel's `JobSystem`.

use napi::{Error, Result};
use napi_derive::napi;
use pdd_kit_natives_kernel::install_lock::{took_lock, LockTry};

/// Takes the exclusive lock on the file Node's descriptor `fd` names, without waiting: whether it took it. False when
/// another open file of it holds the lock.
#[napi]
pub fn install_lock_try(fd: i32) -> Result<bool> {
    let file = borrowed(fd)?;
    let mut failure = None;
    let answer = match file.try_lock() {
        Ok(()) => LockTry::Taken,
        Err(std::fs::TryLockError::WouldBlock) => LockTry::Held,
        Err(std::fs::TryLockError::Error(error)) => {
            failure = Some(error);
            LockTry::Failed
        }
    };
    took_lock(answer).ok_or_else(|| Error::from_reason(format!("can't lock the install lock file: {}", failure.map(|error| error.to_string()).unwrap_or_default())))
}

/// The file Node's descriptor `fd` names, as a `File` that is never closed here: Node closes it.
#[cfg(unix)]
fn borrowed(fd: i32) -> Result<std::mem::ManuallyDrop<std::fs::File>> {
    use std::os::fd::FromRawFd;
    if fd < 0 {
        return Err(Error::from_reason(format!("{fd} isn't a file descriptor")));
    }
    // SAFETY: Node keeps `fd` open while the lock is used, and ManuallyDrop never closes it.
    Ok(std::mem::ManuallyDrop::new(unsafe { std::fs::File::from_raw_fd(fd) }))
}

/// The file Node's descriptor `fd` names, as a `File` that is never closed here: Node closes it. Node's C runtime is
/// its own, so the handle comes from libuv's `uv_get_osfhandle`, which the Node process exports.
#[cfg(windows)]
fn borrowed(fd: i32) -> Result<std::mem::ManuallyDrop<std::fs::File>> {
    use std::os::windows::io::FromRawHandle;
    use windows_sys::Win32::Foundation::INVALID_HANDLE_VALUE;
    use windows_sys::Win32::System::LibraryLoader::{GetModuleHandleW, GetProcAddress};
    // SAFETY: the Node process's own module, and an exported function of the signature libuv declares.
    let handle = unsafe {
        let node = GetModuleHandleW(std::ptr::null());
        let found = GetProcAddress(node, c"uv_get_osfhandle".as_ptr().cast());
        let Some(found) = found else {
            return Err(Error::from_reason("this process doesn't export libuv's uv_get_osfhandle, which the install lock needs"));
        };
        let get: unsafe extern "C" fn(i32) -> *mut std::ffi::c_void = std::mem::transmute(found);
        get(fd)
    };
    if handle.is_null() || handle == INVALID_HANDLE_VALUE {
        return Err(Error::from_reason(format!("{fd} isn't a file descriptor")));
    }
    // SAFETY: Node keeps the handle open while the lock is used, and ManuallyDrop never closes it.
    Ok(std::mem::ManuallyDrop::new(unsafe { std::fs::File::from_raw_handle(handle) }))
}

/// The Windows calls of the install's jobs and sessions, as the kernel's `JobSystem` names them. Verus doesn't check
/// this impl: each method's `// TRUSTED:` reason names the call it makes and each clause of the trait's contract it
/// assumes (its `Note:` text), and tests/natives-install-lock-trust.test.ts checks that every method of the trait has one.
#[cfg(windows)]
mod system {
    use pdd_kit_natives_kernel::install_lock::{JobSystem, Listed};
    use windows_sys::core::BOOL;
    use windows_sys::Win32::Foundation::{CloseHandle, GetLastError, HANDLE};
    use windows_sys::Win32::System::JobObjects::{
        AssignProcessToJobObject, CreateJobObjectW, IsProcessInJob, OpenJobObjectW, JobObjectBasicAccountingInformation, JobObjectBasicProcessIdList,
        JobObjectExtendedLimitInformation, QueryInformationJobObject, SetInformationJobObject, JOBOBJECT_BASIC_ACCOUNTING_INFORMATION,
        JOBOBJECT_BASIC_PROCESS_ID_LIST, JOBOBJECT_EXTENDED_LIMIT_INFORMATION, JOB_OBJECT_LIMIT_KILL_ON_JOB_CLOSE,
    };
    use windows_sys::Win32::System::RemoteDesktop::{WTSConnectState, WTSFreeMemory, WTSQuerySessionInformationW, WTS_CURRENT_SERVER_HANDLE};
    use windows_sys::Win32::System::Threading::{OpenProcess, TerminateProcess};

    /// The right to read a job's processes (winnt.h's JOB_OBJECT_QUERY): all a found job is used for.
    const JOB_OBJECT_QUERY: u32 = 0x0004;

    /// This process's Windows calls. A HANDLE is a pointer, kept as an integer.
    pub struct Windows;

    /// A job's name as Windows takes it: UTF-16, ended by a NUL.
    fn wide(name: &str) -> Vec<u16> {
        name.encode_utf16().chain(std::iter::once(0)).collect()
    }

    impl JobSystem for Windows {
        // TRUSTED: CreateJobObjectW of the name, with the default security and a handle that isn't inheritable, then
        // GetLastError read right after it, which is ERROR_ALREADY_EXISTS when the job was there. Assumes: Making or
        // opening a job changes no job's limits.
        fn create_job(&mut self, name: &str) -> (usize, u32) {
            let wide = wide(name);
            // SAFETY: a NUL-ended name and no security attributes.
            unsafe {
                let job = CreateJobObjectW(std::ptr::null(), wide.as_ptr());
                (job as usize, GetLastError())
            }
        }

        // TRUSTED: SetInformationJobObject of a zeroed JOBOBJECT_EXTENDED_LIMIT_INFORMATION with KILL_ON_JOB_CLOSE as its
        // only limit, so no process breaks away, and GetLastError when it fails. Assumes: Once it succeeded, the job is
        // limited.
        fn set_kill_on_close(&mut self, job: usize) -> Result<(), u32> {
            // SAFETY: a zeroed limit structure is a valid one; only KILL_ON_JOB_CLOSE is set.
            unsafe {
                let mut limits: JOBOBJECT_EXTENDED_LIMIT_INFORMATION = std::mem::zeroed();
                limits.BasicLimitInformation.LimitFlags = JOB_OBJECT_LIMIT_KILL_ON_JOB_CLOSE;
                let set = SetInformationJobObject(job as HANDLE, JobObjectExtendedLimitInformation, (&limits as *const JOBOBJECT_EXTENDED_LIMIT_INFORMATION).cast(), std::mem::size_of::<JOBOBJECT_EXTENDED_LIMIT_INFORMATION>() as u32);
                if set == 0 { Err(GetLastError()) } else { Ok(()) }
            }
        }

        // TRUSTED: OpenJobObjectW of the name with JOB_OBJECT_QUERY and a handle that isn't inheritable, then GetLastError
        // read right after it. Assumes: Windows answers ERROR_FILE_NOT_FOUND only when no job has the name.
        fn open_job(&mut self, name: &str) -> (usize, u32) {
            let wide = wide(name);
            // SAFETY: an open of an existing named job.
            unsafe {
                let job = OpenJobObjectW(JOB_OBJECT_QUERY, 0, wide.as_ptr());
                (job as usize, GetLastError())
            }
        }

        // TRUSTED: OpenProcess of the pid with the rights given and a handle that isn't inheritable, and GetLastError when
        // it fails. Assumes: Each OpenProcess is recorded, in order.
        fn open_process(&mut self, pid: u32, rights: u32) -> Result<usize, u32> {
            // SAFETY: an open of a process by its id; the caller closes the handle.
            unsafe {
                let process = OpenProcess(rights, 0, pid);
                if process.is_null() { Err(GetLastError()) } else { Ok(process as usize) }
            }
        }

        // TRUSTED: AssignProcessToJobObject of the process into the job, and GetLastError when it fails. Assumes no
        // clause.
        fn assign(&mut self, job: usize, process: usize) -> Result<(), u32> {
            // SAFETY: both handles are open.
            unsafe {
                if AssignProcessToJobObject(job as HANDLE, process as HANDLE) == 0 { Err(GetLastError()) } else { Ok(()) }
            }
        }

        // TRUSTED: QueryInformationJobObject's JobObjectBasicAccountingInformation of the job: its ActiveProcesses, and
        // GetLastError when it fails. Assumes no clause.
        fn active(&mut self, job: usize) -> Result<u32, u32> {
            // SAFETY: a zeroed accounting structure is a valid one to fill, and its size is given.
            unsafe {
                let mut info: JOBOBJECT_BASIC_ACCOUNTING_INFORMATION = std::mem::zeroed();
                let read = QueryInformationJobObject(job as HANDLE, JobObjectBasicAccountingInformation, (&mut info as *mut JOBOBJECT_BASIC_ACCOUNTING_INFORMATION).cast(), std::mem::size_of::<JOBOBJECT_BASIC_ACCOUNTING_INFORMATION>() as u32, std::ptr::null_mut());
                if read == 0 { Err(GetLastError()) } else { Ok(info.ActiveProcesses) }
            }
        }

        // TRUSTED: QueryInformationJobObject's JobObjectBasicProcessIdList of the job, in a zeroed buffer with room for
        // `room` ids: whether it succeeded, GetLastError read right after it when it didn't, the job's
        // NumberOfAssignedProcesses, which the call sets even when it needs more room, and the NumberOfProcessIdsInList
        // ids it wrote. Assumes no clause.
        fn list(&mut self, job: usize, room: usize) -> Listed {
            let header = std::mem::offset_of!(JOBOBJECT_BASIC_PROCESS_ID_LIST, ProcessIdList);
            let size = header + room * std::mem::size_of::<usize>();
            let mut buffer = vec![0usize; size.div_ceil(std::mem::size_of::<usize>())];
            let list = buffer.as_mut_ptr().cast::<JOBOBJECT_BASIC_PROCESS_ID_LIST>();
            // SAFETY: a zeroed buffer of `size` bytes, aligned for the list, which the call fills; GetLastError right after
            // the call; the list's counts, which the call sets even when it needs more room; and the ids it wrote, no more
            // than the buffer has room for.
            unsafe {
                let read = QueryInformationJobObject(job as HANDLE, JobObjectBasicProcessIdList, list.cast(), size as u32, std::ptr::null_mut()) != 0;
                let error = if read { 0 } else { GetLastError() };
                let assigned = (*list).NumberOfAssignedProcesses as usize;
                let listed = ((*list).NumberOfProcessIdsInList as usize).min(room);
                let ids = if read { std::slice::from_raw_parts((*list).ProcessIdList.as_ptr(), listed).iter().map(|&pid| pid as u32).collect() } else { Vec::new() };
                Listed { read, error, assigned, ids }
            }
        }

        // TRUSTED: IsProcessInJob of the process and the job: whether the process is in it, None when the call fails.
        // Assumes: Windows says a process is in a job only when it is.
        fn in_job(&self, process: usize, job: usize) -> Option<bool> {
            let mut inside: BOOL = 0;
            // SAFETY: both handles are open, and `inside` is a BOOL to fill.
            unsafe {
                if IsProcessInJob(process as HANDLE, job as HANDLE, &mut inside) == 0 { None } else { Some(inside != 0) }
            }
        }

        // TRUSTED: TerminateProcess of the process, exit code 1. Assumes: A process is ended only while it is known to be
        // in the job. Ending a process records no open.
        fn terminate(&mut self, process: usize, job: usize) {
            let _ = job;
            // SAFETY: an open handle with PROCESS_TERMINATE.
            unsafe { TerminateProcess(process as HANDLE, 1) };
        }

        // TRUSTED: CloseHandle of a handle this process opened and hasn't closed. Assumes: Closing a handle records no
        // open.
        fn close(&mut self, handle: usize) {
            // SAFETY: a handle opened here, closed once.
            unsafe { CloseHandle(handle as HANDLE) };
        }

        // TRUSTED: WTSQuerySessionInformationW of the session's WTSConnectState on the local server, freeing the buffer it
        // allocated, and GetLastError when it fails. Assumes: Windows answers ERROR_CTX_WINSTATION_NOT_FOUND only when no
        // session has the id.
        fn query_session(&mut self, id: u32) -> Result<(), u32> {
            let mut buffer: windows_sys::core::PWSTR = std::ptr::null_mut();
            let mut length = 0u32;
            // SAFETY: the local server, a buffer pointer and a length to fill; the buffer is freed here.
            unsafe {
                if WTSQuerySessionInformationW(WTS_CURRENT_SERVER_HANDLE, id, WTSConnectState, &mut buffer, &mut length) != 0 {
                    WTSFreeMemory(buffer.cast());
                    Ok(())
                } else {
                    Err(GetLastError())
                }
            }
        }
    }
}

#[cfg(windows)]
mod job {
    use std::sync::{Mutex, PoisonError};

    use napi::{Error, Result};
    use pdd_kit_natives_kernel::install_lock::{assign_to_job, close_job, find_job, job_active, open_job, terminate_job, JobFail, JobTable};

    use super::system::Windows;

    /// Each job opened here and not yet closed, by the id JavaScript holds.
    static JOBS: Mutex<Option<JobTable>> = Mutex::new(None);

    /// The text of Windows error `code`.
    fn text(code: u32) -> std::io::Error {
        std::io::Error::from_raw_os_error(code as i32)
    }

    /// Runs `step` on the table of the jobs opened here.
    fn with_jobs<T>(step: impl FnOnce(&mut JobTable) -> T) -> T {
        let mut jobs = JOBS.lock().unwrap_or_else(PoisonError::into_inner);
        step(jobs.get_or_insert_with(JobTable::new))
    }

    /// The message of an open or a find of the job named `name` that failed.
    fn opening(name: &str, fail: JobFail) -> Error {
        match fail {
            JobFail::Limits(code) => Error::from_reason(format!("can't set the job object's limits: {}", text(code))),
            JobFail::Exhausted => Error::from_reason(format!("can't open the job object {name}: this process has opened as many install jobs as it can")),
            JobFail::Open(code) => Error::from_reason(format!("can't open the job object {name}: {}", text(code))),
            _ => Error::from_reason(format!("can't open the job object {name}")),
        }
    }

    /// Opens the job named `name`, making it when no process holds it: its id, and whether it was there.
    pub fn open(name: &str) -> Result<(u32, bool)> {
        with_jobs(|table| open_job(&mut Windows, table, name)).map_err(|fail| opening(name, fail))
    }

    /// Opens the job named `name` when a process holds it, without ever making one: its id; None when there is none.
    pub fn find(name: &str) -> Result<Option<u32>> {
        with_jobs(|table| find_job(&mut Windows, table, name)).map_err(|fail| opening(name, fail))
    }

    pub fn assign(id: u32, pid: u32) -> Result<()> {
        with_jobs(|table| assign_to_job(&mut Windows, table, id, pid)).map_err(|fail| match fail {
            JobFail::OpenProcess(code) => Error::from_reason(format!("can't open process {pid} to put it in the install's job: {}", text(code))),
            JobFail::Assign(code) => Error::from_reason(format!("can't put process {pid} in the install's job: {}", text(code))),
            _ => Error::from_reason(format!("there is no install job {id}")),
        })
    }

    /// How many processes are in job `id`: one leaves it once it has exited and no process holds it any more.
    pub fn active(id: u32) -> Result<u32> {
        with_jobs(|table| job_active(&mut Windows, table, id)).map_err(|fail| match fail {
            JobFail::Read(code) => Error::from_reason(format!("can't read the install's job: {}", text(code))),
            _ => Error::from_reason(format!("there is no install job {id}")),
        })
    }

    /// Ends each process in job `id`, one by one: TerminateJobObject would leave the job refusing every process put in
    /// it after, and the next install puts its commands in this same job.
    pub fn terminate(id: u32) -> Result<()> {
        with_jobs(|table| terminate_job(&mut Windows, table, id)).map_err(|fail| match fail {
            JobFail::List(code) => Error::from_reason(format!("can't list the processes of the install's job: {}", text(code))),
            _ => Error::from_reason(format!("there is no install job {id}")),
        })
    }

    /// Closes this install's handle of job `id`: when no other install holds the job, every process still in it is
    /// killed.
    pub fn close(id: u32) {
        with_jobs(|table| close_job(&mut Windows, table, id));
    }
}

#[cfg(windows)]
mod session {
    use napi::{Error, Result};
    use pdd_kit_natives_kernel::install_lock::session_live;
    use windows_sys::Win32::System::RemoteDesktop::ProcessIdToSessionId;
    use windows_sys::Win32::System::Threading::GetCurrentProcessId;

    use super::system::Windows;

    pub fn current() -> Result<u32> {
        let mut id = 0u32;
        // SAFETY: this process's id, and a u32 to fill.
        if unsafe { ProcessIdToSessionId(GetCurrentProcessId(), &mut id) } == 0 {
            return Err(Error::from_reason(format!("can't read this process's Windows session: {}", std::io::Error::last_os_error())));
        }
        Ok(id)
    }

    pub fn live(id: u32) -> bool {
        session_live(&mut Windows, id)
    }
}

/// This process's Windows session, which the install lock file names while the commands of the install holding it may
/// still run; 0 elsewhere.
#[napi]
pub fn install_session() -> Result<u32> {
    #[cfg(windows)]
    return session::current();
    #[cfg(not(windows))]
    Ok(0)
}

/// Whether Windows session `id` is there: true also when Windows can't tell, so a session that may be there is never
/// taken for gone. False elsewhere.
#[napi]
pub fn install_session_live(id: u32) -> bool {
    #[cfg(windows)]
    return session::live(id);
    #[cfg(not(windows))]
    {
        let _ = id;
        false
    }
}

/// A job [`install_job_open`] opened: its id, and whether it was there already, held by another process.
#[napi(object)]
pub struct InstallJob {
    pub id: u32,
    pub existed: bool,
}

/// Opens the job object named `name`, on Windows, making it when no process holds it. One it makes lets no process
/// break away, and kills every process in it once no process holds it; one that was there keeps its limits as they
/// are, and `existed` says so. Elsewhere, where none is needed, id 0.
#[napi]
pub fn install_job_open(name: String) -> Result<InstallJob> {
    #[cfg(windows)]
    {
        let (id, existed) = job::open(&name)?;
        Ok(InstallJob { id, existed })
    }
    #[cfg(not(windows))]
    {
        let _ = name;
        Ok(InstallJob { id: 0, existed: false })
    }
}

/// Opens the job object named `name` on Windows when a process holds it, never making one: its id, or null when there
/// is none, as when every process that held it has closed it. Null elsewhere.
#[napi]
pub fn install_job_find(name: String) -> Result<Option<u32>> {
    #[cfg(windows)]
    return job::find(&name);
    #[cfg(not(windows))]
    {
        let _ = name;
        Ok(None)
    }
}

/// How many processes are in the install's job `id`, on Windows: one leaves it once it has exited and no process holds
/// it any more. 0 elsewhere.
#[napi]
pub fn install_job_active(id: u32) -> Result<u32> {
    #[cfg(windows)]
    return job::active(id);
    #[cfg(not(windows))]
    {
        let _ = id;
        Ok(0)
    }
}

/// Puts process `pid`, a command an install started and holds at its start, in the install's job `id`, on Windows;
/// nothing elsewhere. Throws when it can't, so the command is never let start outside it.
#[napi]
pub fn install_job_assign(id: u32, pid: u32) -> Result<()> {
    #[cfg(windows)]
    return job::assign(id, pid);
    #[cfg(not(windows))]
    {
        let _ = (id, pid);
        Ok(())
    }
}

/// Ends every process in the install's job `id`, on Windows, one by one, without waiting for them to end, so the job
/// takes the next install's commands; nothing elsewhere.
#[napi]
pub fn install_job_terminate(id: u32) -> Result<()> {
    #[cfg(windows)]
    return job::terminate(id);
    #[cfg(not(windows))]
    {
        let _ = id;
        Ok(())
    }
}

/// Closes this install's handle of the job `id` on Windows: when no other install holds the job, the system kills
/// every process still in it. Nothing elsewhere.
#[napi]
pub fn install_job_close(id: u32) {
    #[cfg(windows)]
    job::close(id);
    #[cfg(not(windows))]
    let _ = id;
}
