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

use napi::{Error, Result};
use napi_derive::napi;

/// Takes the exclusive lock on the file Node's descriptor `fd` names, without waiting: whether it took it. False when
/// another open file of it holds the lock.
#[napi]
pub fn install_lock_try(fd: i32) -> Result<bool> {
    let file = borrowed(fd)?;
    match file.try_lock() {
        Ok(()) => Ok(true),
        Err(std::fs::TryLockError::WouldBlock) => Ok(false),
        Err(std::fs::TryLockError::Error(error)) => Err(Error::from_reason(format!("can't lock the install lock file: {error}"))),
    }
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

#[cfg(windows)]
mod job {
    use std::collections::HashMap;
    use std::sync::atomic::{AtomicU32, Ordering};
    use std::sync::{Mutex, PoisonError};

    use napi::{Error, Result};
    use windows_sys::core::BOOL;
    use windows_sys::Win32::Foundation::{CloseHandle, GetLastError, ERROR_ALREADY_EXISTS, ERROR_FILE_NOT_FOUND, ERROR_MORE_DATA, HANDLE};
    use windows_sys::Win32::System::JobObjects::{
        AssignProcessToJobObject, CreateJobObjectW, IsProcessInJob, OpenJobObjectW, JobObjectBasicAccountingInformation, JobObjectBasicProcessIdList,
        JobObjectExtendedLimitInformation, QueryInformationJobObject, SetInformationJobObject, JOBOBJECT_BASIC_ACCOUNTING_INFORMATION,
        JOBOBJECT_BASIC_PROCESS_ID_LIST, JOBOBJECT_EXTENDED_LIMIT_INFORMATION, JOB_OBJECT_LIMIT_KILL_ON_JOB_CLOSE,
    };
    use windows_sys::Win32::System::Threading::{OpenProcess, TerminateProcess, PROCESS_QUERY_LIMITED_INFORMATION, PROCESS_SET_QUOTA, PROCESS_TERMINATE};

    /// Each job made and not yet closed, by the id JavaScript holds. A HANDLE is a pointer, kept as an integer.
    static JOBS: Mutex<Option<HashMap<u32, usize>>> = Mutex::new(None);
    static NEXT: AtomicU32 = AtomicU32::new(1);

    /// Opens the job named `name`, making it when no process holds it: its id, and whether it was there.
    pub fn open(name: &str) -> Result<(u32, bool)> {
        let wide: Vec<u16> = name.encode_utf16().chain(std::iter::once(0)).collect();
        // SAFETY: a named job with the default security, or the one of that name already there; the handle is not
        // inheritable. GetLastError is read right after the call.
        let (job, existed): (HANDLE, bool) = unsafe {
            let job = CreateJobObjectW(std::ptr::null(), wide.as_ptr());
            (job, GetLastError() == ERROR_ALREADY_EXISTS)
        };
        if job.is_null() {
            return Err(Error::from_reason(format!("can't open the job object {name}: {}", std::io::Error::last_os_error())));
        }
        // A job another process made keeps its limits as they are: this one only reports that it was there.
        if !existed {
            set_limits(job)?;
        }
        let id = NEXT.fetch_add(1, Ordering::Relaxed);
        JOBS.lock().unwrap_or_else(PoisonError::into_inner).get_or_insert_with(HashMap::new).insert(id, job as usize);
        Ok((id, existed))
    }

    /// Sets the limits of `job`, one this install made: KILL_ON_JOB_CLOSE alone, so no process breaks away. Closes
    /// `job` when it can't.
    fn set_limits(job: HANDLE) -> Result<()> {
        // SAFETY: a zeroed limit structure is a valid one; only KILL_ON_JOB_CLOSE is set, so no process breaks away.
        let set = unsafe {
            let mut limits: JOBOBJECT_EXTENDED_LIMIT_INFORMATION = std::mem::zeroed();
            limits.BasicLimitInformation.LimitFlags = JOB_OBJECT_LIMIT_KILL_ON_JOB_CLOSE;
            SetInformationJobObject(job, JobObjectExtendedLimitInformation, (&limits as *const JOBOBJECT_EXTENDED_LIMIT_INFORMATION).cast(), std::mem::size_of::<JOBOBJECT_EXTENDED_LIMIT_INFORMATION>() as u32)
        };
        if set == 0 {
            let error = std::io::Error::last_os_error();
            // SAFETY: `job`, open, which no one else closes.
            unsafe { CloseHandle(job) };
            return Err(Error::from_reason(format!("can't set the job object's limits: {error}")));
        }
        Ok(())
    }

    /// The right to read a job's processes (winnt.h's JOB_OBJECT_QUERY): all a found job is used for.
    const JOB_OBJECT_QUERY: u32 = 0x0004;

    /// Opens the job named `name` when a process holds it, without ever making one: its id; None when there is none.
    pub fn find(name: &str) -> Result<Option<u32>> {
        let wide: Vec<u16> = name.encode_utf16().chain(std::iter::once(0)).collect();
        // SAFETY: an open of an existing named job; the handle is not inheritable. GetLastError is read right after.
        let (job, missing): (HANDLE, bool) = unsafe {
            let job = OpenJobObjectW(JOB_OBJECT_QUERY, 0, wide.as_ptr());
            (job, job.is_null() && GetLastError() == ERROR_FILE_NOT_FOUND)
        };
        if missing {
            return Ok(None);
        }
        if job.is_null() {
            return Err(Error::from_reason(format!("can't open the job object {name}: {}", std::io::Error::last_os_error())));
        }
        let id = NEXT.fetch_add(1, Ordering::Relaxed);
        JOBS.lock().unwrap_or_else(PoisonError::into_inner).get_or_insert_with(HashMap::new).insert(id, job as usize);
        Ok(Some(id))
    }

    fn handle(id: u32) -> Result<HANDLE> {
        let jobs = JOBS.lock().unwrap_or_else(PoisonError::into_inner);
        match jobs.as_ref().and_then(|jobs| jobs.get(&id)) {
            Some(&job) => Ok(job as HANDLE),
            None => Err(Error::from_reason(format!("there is no install job {id}"))),
        }
    }

    pub fn assign(id: u32, pid: u32) -> Result<()> {
        let job = handle(id)?;
        // SAFETY: the rights AssignProcessToJobObject needs; the handle is closed below.
        let process = unsafe { OpenProcess(PROCESS_SET_QUOTA | PROCESS_TERMINATE, 0, pid) };
        if process.is_null() {
            return Err(Error::from_reason(format!("can't open process {pid} to put it in the install's job: {}", std::io::Error::last_os_error())));
        }
        // SAFETY: both handles are open.
        let assigned = unsafe { AssignProcessToJobObject(job, process) };
        let error = std::io::Error::last_os_error();
        // SAFETY: the handle opened above.
        unsafe { CloseHandle(process) };
        if assigned == 0 {
            return Err(Error::from_reason(format!("can't put process {pid} in the install's job: {error}")));
        }
        Ok(())
    }

    /// How many processes are in job `id`: one leaves it once it has exited and no process holds it any more.
    pub fn active(id: u32) -> Result<u32> {
        let job = handle(id)?;
        // SAFETY: a zeroed accounting structure is a valid one to fill, and its size is given.
        let (read, info) = unsafe {
            let mut info: JOBOBJECT_BASIC_ACCOUNTING_INFORMATION = std::mem::zeroed();
            let read = QueryInformationJobObject(job, JobObjectBasicAccountingInformation, (&mut info as *mut JOBOBJECT_BASIC_ACCOUNTING_INFORMATION).cast(), std::mem::size_of::<JOBOBJECT_BASIC_ACCOUNTING_INFORMATION>() as u32, std::ptr::null_mut());
            (read, info)
        };
        if read == 0 {
            return Err(Error::from_reason(format!("can't read the install's job: {}", std::io::Error::last_os_error())));
        }
        Ok(info.ActiveProcesses)
    }

    /// Ends each process in job `id`, one by one: TerminateJobObject would leave the job refusing every process put in
    /// it after, and the next install puts its commands in this same job. Each process listed is opened, and ended only
    /// when the process that handle names is in the job, so an id a process that ended left, used again, ends nothing else.
    pub fn terminate(id: u32) -> Result<()> {
        let job = handle(id)?;
        let header = std::mem::offset_of!(JOBOBJECT_BASIC_PROCESS_ID_LIST, ProcessIdList);
        let mut room = 64usize;
        loop {
            let size = header + room * std::mem::size_of::<usize>();
            let mut buffer = vec![0usize; size.div_ceil(std::mem::size_of::<usize>())];
            let list = buffer.as_mut_ptr().cast::<JOBOBJECT_BASIC_PROCESS_ID_LIST>();
            // SAFETY: a zeroed buffer of `size` bytes, aligned for the list, which the call fills.
            let read = unsafe { QueryInformationJobObject(job, JobObjectBasicProcessIdList, list.cast(), size as u32, std::ptr::null_mut()) };
            // SAFETY: GetLastError right after the call; the list's counts, which the call sets even when it needs more room.
            let (more, assigned, listed) = unsafe { (read == 0 && GetLastError() == ERROR_MORE_DATA, (*list).NumberOfAssignedProcesses as usize, (*list).NumberOfProcessIdsInList as usize) };
            if read == 0 && !more {
                return Err(Error::from_reason(format!("can't list the processes of the install's job: {}", std::io::Error::last_os_error())));
            }
            if more || listed < assigned {
                room = assigned.max(room * 2);
                continue;
            }
            // SAFETY: the call wrote `listed` ids into the buffer, which has room for them.
            let ids = unsafe { std::slice::from_raw_parts((*list).ProcessIdList.as_ptr(), listed) };
            for &pid in ids {
                end(job, pid as u32);
            }
            return Ok(());
        }
    }

    /// Ends process `pid` when the process its handle names is in `job`.
    fn end(job: HANDLE, pid: u32) {
        // SAFETY: the rights TerminateProcess and IsProcessInJob need; the handle is closed below. A process that is
        // gone already can't be opened, and there is nothing to end.
        let process = unsafe { OpenProcess(PROCESS_TERMINATE | PROCESS_QUERY_LIMITED_INFORMATION, 0, pid) };
        if process.is_null() {
            return;
        }
        let mut inside: BOOL = 0;
        // SAFETY: both handles are open, and `inside` is a BOOL to fill.
        unsafe {
            if IsProcessInJob(process, job, &mut inside) != 0 && inside != 0 {
                TerminateProcess(process, 1);
            }
            CloseHandle(process);
        }
    }

    pub fn close(id: u32) {
        let job = JOBS.lock().unwrap_or_else(PoisonError::into_inner).as_mut().and_then(|jobs| jobs.remove(&id));
        if let Some(job) = job {
            // SAFETY: this install's handle of the job, closed once: when no other install holds the job, every process
            // still in it is killed.
            unsafe { CloseHandle(job as HANDLE) };
        }
    }
}

#[cfg(windows)]
mod session {
    use napi::{Error, Result};
    use windows_sys::Win32::Foundation::ERROR_CTX_WINSTATION_NOT_FOUND;
    use windows_sys::Win32::System::RemoteDesktop::{ProcessIdToSessionId, WTSConnectState, WTSFreeMemory, WTSQuerySessionInformationW, WTS_CURRENT_SERVER_HANDLE};
    use windows_sys::Win32::System::Threading::GetCurrentProcessId;

    pub fn current() -> Result<u32> {
        let mut id = 0u32;
        // SAFETY: this process's id, and a u32 to fill.
        if unsafe { ProcessIdToSessionId(GetCurrentProcessId(), &mut id) } == 0 {
            return Err(Error::from_reason(format!("can't read this process's Windows session: {}", std::io::Error::last_os_error())));
        }
        Ok(id)
    }

    pub fn live(id: u32) -> bool {
        let mut buffer: windows_sys::core::PWSTR = std::ptr::null_mut();
        let mut length = 0u32;
        // SAFETY: the local server, a buffer pointer and a length to fill; the buffer is freed below.
        if unsafe { WTSQuerySessionInformationW(WTS_CURRENT_SERVER_HANDLE, id, WTSConnectState, &mut buffer, &mut length) } != 0 {
            // SAFETY: the buffer WTSQuerySessionInformationW allocated.
            unsafe { WTSFreeMemory(buffer.cast()) };
            return true;
        }
        std::io::Error::last_os_error().raw_os_error() != Some(ERROR_CTX_WINSTATION_NOT_FOUND as i32)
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
