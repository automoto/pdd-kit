//! Files that pdd-kit writes in a repository, reached one name at a time through directory handles.
//!
//! [`contained_open`] binds the folder the walks start from, `from` (the repository's top, which may be the person's
//! own link to their checkout), once: its path is opened, following such a link, when the folder is bound, and every
//! later write walks from that handle, never from the path again. Each folder below it is opened by its name in the
//! folder before it, through that folder's handle, without following a symbolic link: the name is opened as itself and
//! refused when the system reports a symbolic link there, which on Windows is a reparse point whose tag is a name
//! surrogate, such as a symbolic link or a junction (any other reparse point is opened as itself, never traversed). The
//! file is opened, or created, the same way. Every handle of a walk stays open until its write is done. So a folder that
//! another process swaps for a link, before or while pdd-kit writes, can't redirect the write: a link already in place
//! is refused, and one made later is never looked up, since the open handles already name the real folders. On Windows
//! the folders are also held open without `FILE_SHARE_DELETE`, so they can't be renamed or deleted while the handles are
//! open.
//!
//! On Linux and macOS every name is reached through cap-std, in [`posix`]. On Windows the pinned cap-std reaches a name
//! below a folder by joining it to the folder's path, and reads a junction as a file of no known type, so there every
//! name is reached through [`nt`] instead: opened by `NtCreateFile` relative to its folder's handle, as itself, and
//! judged by the handle it opened.
//!
//! Binding a folder, and every lookup and write but an edit, runs on a thread of libuv's pool ([`OffThread`]), so a slow
//! volume, or a replace that waits for its file to reach the disk, never holds up JavaScript. An edit runs where it is
//! called, since the change it makes is JavaScript's.

use std::collections::BTreeMap;
use std::io::{self, Read, Seek, SeekFrom, Write};
use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicU32, Ordering};
use std::sync::{Mutex, PoisonError};

use cap_fs_ext::MetadataExt;
use cap_std::ambient_authority;
use cap_std::fs::{Dir, File};
use napi::bindgen_prelude::{AsyncTask, Buffer, Function, ToNapiValue, TypeName};
use napi::{Env, Error, Result, Task};
use napi_derive::napi;
use pdd_kit_natives_kernel::contained::is_one_name;
use pdd_kit_natives_kernel::walk::{self, Absent, EditFail, FolderSystem, Refusal, WalkFail, WriteError};

#[cfg(windows)]
use nt as names;
#[cfg(unix)]
use posix as names;

/// Why an edit left its file as it was: the file can't be written, though it reads.
#[napi(object)]
pub struct WriteRefusal {
    /// The system's error code as Node names it: `EACCES`, `EPERM` or `EROFS`.
    pub code: String,
    pub message: String,
}

/// What an edit did: `text` is what the edit returned, and `refused` is set when it changed the text but the file
/// can't be written, so nothing was written.
#[napi(object)]
pub struct ContainedEdit {
    pub text: Option<String>,
    pub refused: Option<WriteRefusal>,
}

/// What a name in a folder is, looked up as itself.
#[derive(Clone, Copy, PartialEq, Eq, Debug)]
pub(crate) enum Kind {
    File,
    Folder,
    /// A symbolic link, or on Windows a reparse point whose tag is a name surrogate, such as a junction; never followed.
    Link,
    /// Anything else, such as a pipe or a device; Windows reports none.
    #[cfg_attr(windows, allow(dead_code))]
    Other,
}

/// How a file is opened.
#[derive(Clone, Copy)]
enum Access {
    Read,
    ReadWrite,
    /// Made new, to write, unless anything is already at its name, even a link.
    CreateNew,
}

/// A lookup or a write below a bound folder, run on a thread of libuv's pool: what it reads, writes and walks is its
/// own until it ends, and its promise settles with what it gives, or with its error.
pub struct OffThread<T>(Option<Box<dyn FnOnce() -> Result<T> + Send>>);

impl<T: Send + ToNapiValue + TypeName + 'static> OffThread<T> {
    fn task(work: impl FnOnce() -> Result<T> + Send + 'static) -> AsyncTask<Self> {
        AsyncTask::new(Self(Some(Box::new(work))))
    }
}

impl<T: Send + ToNapiValue + TypeName + 'static> Task for OffThread<T> {
    type Output = T;
    type JsValue = T;

    fn compute(&mut self) -> Result<T> {
        let work = self.0.take().ok_or_else(|| Error::from_reason("This lookup or write already ran."))?;
        work()
    }

    fn resolve(&mut self, _env: Env, output: T) -> Result<T> {
        Ok(output)
    }
}

/// Names below a folder on Linux and macOS, each reached through cap-std relative to its folder's descriptor, and never
/// through a link.
#[cfg(unix)]
mod posix {
    use std::io;
    use std::path::Path;

    use cap_fs_ext::{DirExt, FollowSymlinks, MetadataExt, OpenOptionsFollowExt};
    use cap_std::fs::{Dir, File, OpenOptions, OpenOptionsExt};

    use super::{Access, Kind};

    /// What `name` in `folder` is, looked up as itself, or nothing when nothing is there.
    pub(super) fn kind_at(folder: &Dir, name: &Path) -> io::Result<Option<Kind>> {
        match folder.symlink_metadata(name) {
            Err(error) if error.kind() == io::ErrorKind::NotFound => Ok(None),
            Err(error) => Err(error),
            Ok(found) if found.file_type().is_symlink() => Ok(Some(Kind::Link)),
            Ok(found) if found.is_dir() => Ok(Some(Kind::Folder)),
            Ok(found) if found.is_file() => Ok(Some(Kind::File)),
            Ok(_) => Ok(Some(Kind::Other)),
        }
    }

    /// The device and file number of `name` in `folder`, looked up as itself, or nothing when nothing is there.
    pub(super) fn identity_at(folder: &Dir, name: &Path) -> io::Result<Option<(u64, u64)>> {
        match folder.symlink_metadata(name) {
            Err(error) if error.kind() == io::ErrorKind::NotFound => Ok(None),
            Err(error) => Err(error),
            Ok(found) => Ok(Some((found.dev(), found.ino()))),
        }
    }

    /// Opens the folder `name` in `folder`, made first when `create` and nothing is there. A link, or anything but a
    /// folder, at the name fails to open.
    pub(super) fn open_folder(folder: &Dir, name: &Path, create: bool) -> io::Result<Dir> {
        if create {
            if let Err(error) = folder.create_dir(name) {
                if error.kind() != io::ErrorKind::AlreadyExists {
                    return Err(error);
                }
            }
        }
        folder.open_dir_nofollow(name)
    }

    /// Opens the file `name` in `folder` as `access` says. A link at the name fails to open.
    pub(super) fn open_file(folder: &Dir, name: &Path, access: Access) -> io::Result<File> {
        let mut options = OpenOptions::new();
        options.follow(FollowSymlinks::No);
        match access {
            // A file swapped for a pipe after a check must not hold the read open: the open doesn't wait.
            Access::Read => options.read(true).custom_flags(libc::O_NONBLOCK),
            Access::ReadWrite => options.read(true).write(true),
            Access::CreateNew => options.write(true).create_new(true),
        };
        folder.open_with(name, &options)
    }

    /// The entries of `folder`, each name with its kind, read without following it. A name that isn't valid Unicode is
    /// left out.
    pub(super) fn entries(folder: &Dir) -> io::Result<Vec<(String, Kind)>> {
        let mut found = Vec::new();
        for entry in folder.entries()? {
            let entry = entry?;
            let Ok(name) = entry.file_name().into_string() else { continue };
            let kind = entry.file_type()?;
            let kind = if kind.is_symlink() {
                Kind::Link
            } else if kind.is_dir() {
                Kind::Folder
            } else if kind.is_file() {
                Kind::File
            } else {
                Kind::Other
            };
            found.push((name, kind));
        }
        Ok(found)
    }

    /// Removes `name` in `folder`: a link as itself, never what it leads to; a file; or a folder with everything in it,
    /// each link inside removed as itself. False when nothing is there.
    pub(super) fn remove(folder: &Dir, name: &Path) -> io::Result<bool> {
        let removed = match kind_at(folder, name)? {
            None => return Ok(false),
            Some(Kind::Folder) => folder.remove_dir_all(name),
            Some(_) => folder.remove_file(name),
        };
        match removed {
            Ok(()) => Ok(true),
            Err(error) if error.kind() == io::ErrorKind::NotFound => Ok(false),
            Err(error) => Err(error),
        }
    }
}

/// Names below a folder on Windows, each opened by `NtCreateFile` relative to its folder's handle, as itself
/// (`FILE_OPEN_REPARSE_POINT`), and judged by the handle it opened: a reparse point whose tag is a name surrogate, such
/// as a symbolic link or a junction, is a link, and any other is judged by its folder attribute. Every handle is
/// synchronous, so reads and writes through it need no overlapped I/O. Names are compared without case, as Win32
/// compares them, and NT takes a short 8.3 alias for the long name it stands for; a name here is one a caller made or a
/// listing gave, and the one-name rule refuses a separator, a colon (so no alternate stream) and a trailing dot or space.
#[cfg(windows)]
pub(crate) mod nt {
    use std::ffi::OsString;
    use std::fs;
    use std::io;
    use std::mem::size_of;
    use std::os::windows::ffi::{OsStrExt, OsStringExt};
    use std::os::windows::io::{AsRawHandle, FromRawHandle};
    use std::path::Path;
    use std::ptr::{addr_of, null, null_mut};

    use cap_std::fs::{Dir, File};
    use windows_sys::Wdk::Foundation::OBJECT_ATTRIBUTES;
    use windows_sys::Wdk::Storage::FileSystem::{
        NtCreateFile, FILE_CREATE, FILE_DIRECTORY_FILE, FILE_NON_DIRECTORY_FILE, FILE_OPEN, FILE_OPEN_IF, FILE_OPEN_REPARSE_POINT,
        FILE_SYNCHRONOUS_IO_NONALERT,
    };
    use windows_sys::Win32::Foundation::{
        RtlNtStatusToDosError, ERROR_INVALID_FUNCTION, ERROR_INVALID_PARAMETER, ERROR_NOT_SUPPORTED, ERROR_NO_MORE_FILES, HANDLE,
        OBJ_CASE_INSENSITIVE, UNICODE_STRING,
    };
    use windows_sys::Win32::Security::SECURITY_DESCRIPTOR;
    use windows_sys::Win32::Storage::FileSystem::{
        FileAttributeTagInfo, FileDispositionInfo, FileDispositionInfoEx, FileFullDirectoryInfo, FileFullDirectoryRestartInfo, FileIdExtdDirectoryInfo,
        FileIdExtdDirectoryRestartInfo, FileStandardInfo, GetFileInformationByHandle, GetFileInformationByHandleEx, SetFileInformationByHandle,
        BY_HANDLE_FILE_INFORMATION, DELETE, FILE_ATTRIBUTE_DIRECTORY, FILE_ATTRIBUTE_NORMAL, FILE_ATTRIBUTE_REPARSE_POINT, FILE_ATTRIBUTE_TAG_INFO,
        FILE_DISPOSITION_FLAG_DELETE, FILE_DISPOSITION_FLAG_IGNORE_READONLY_ATTRIBUTE, FILE_DISPOSITION_FLAG_POSIX_SEMANTICS, FILE_DISPOSITION_INFO,
        FILE_DISPOSITION_INFO_EX, FILE_FULL_DIR_INFO, FILE_GENERIC_READ, FILE_GENERIC_WRITE, FILE_ID_EXTD_DIR_INFO, FILE_INFO_BY_HANDLE_CLASS,
        FILE_LIST_DIRECTORY, FILE_READ_ATTRIBUTES, FILE_SHARE_DELETE, FILE_SHARE_READ, FILE_SHARE_WRITE, FILE_STANDARD_INFO, FILE_TRAVERSE,
        SYNCHRONIZE,
    };
    use windows_sys::Win32::System::IO::IO_STATUS_BLOCK;

    use super::{Access, Kind};

    /// Every kind of sharing, for a handle that must never stop another process using the file.
    pub(crate) const SHARE_ALL: u32 = FILE_SHARE_READ | FILE_SHARE_WRITE | FILE_SHARE_DELETE;

    /// Sharing for a handle that holds what it opened where it is: no other process can rename, move or delete it while
    /// the handle is open.
    const SHARE_HELD: u32 = FILE_SHARE_READ | FILE_SHARE_WRITE;

    /// Opens `name`, one name, in the folder `parent` holds, as itself and with a synchronous handle. `attributes` are a
    /// file's own when the open creates it. NT's status is given as the Win32 error it stands for, so `NotFound`,
    /// `AlreadyExists` and the rest read as they do for a path.
    pub(crate) fn open_child(parent: &impl AsRawHandle, name: &Path, access: u32, share: u32, disposition: u32, options: u32, attributes: u32) -> io::Result<fs::File> {
        let wide: Vec<u16> = name.as_os_str().encode_wide().collect();
        if wide.is_empty() || wide.contains(&0) {
            return Err(io::Error::new(io::ErrorKind::InvalidInput, format!("\"{}\" isn't one name", name.display())));
        }
        // SAFETY: a null security descriptor gives what's created the one it inherits.
        unsafe { create(parent, &wide, access, share, disposition, options, attributes, null()) }
    }

    /// Opens the file `opened` holds once more, with `access`: by an empty name relative to its handle, so the two name
    /// the same file whatever happens at its name.
    fn reopen(opened: &impl AsRawHandle, access: u32, options: u32) -> io::Result<fs::File> {
        // SAFETY: as in `open_child`.
        unsafe { create(opened, &[], access, SHARE_ALL, FILE_OPEN, options, 0, null()) }
    }

    /// Opens `name`, one name as UTF-16, or none to open `parent`'s own file again, relative to `parent`'s handle, as
    /// [`open_child`] does. What it creates gets the security descriptor `security`, or the one it inherits when that's
    /// null.
    ///
    /// # Safety
    ///
    /// `security` is null or points to a valid security descriptor.
    #[allow(clippy::too_many_arguments)]
    pub(crate) unsafe fn create(parent: &impl AsRawHandle, name: &[u16], access: u32, share: u32, disposition: u32, options: u32, attributes: u32, security: *const SECURITY_DESCRIPTOR) -> io::Result<fs::File> {
        let length = u16::try_from(name.len() * 2).map_err(|_| io::Error::new(io::ErrorKind::InvalidInput, "the name is too long"))?;
        let object_name = UNICODE_STRING { Length: length, MaximumLength: length, Buffer: if name.is_empty() { null_mut() } else { name.as_ptr().cast_mut() } };
        let object = OBJECT_ATTRIBUTES {
            Length: size_of::<OBJECT_ATTRIBUTES>() as u32,
            RootDirectory: parent.as_raw_handle() as HANDLE,
            ObjectName: &object_name,
            Attributes: OBJ_CASE_INSENSITIVE,
            SecurityDescriptor: security,
            SecurityQualityOfService: null(),
        };
        // SAFETY: an all-zero IO_STATUS_BLOCK is valid.
        let mut status_block: IO_STATUS_BLOCK = unsafe { std::mem::zeroed() };
        let mut handle: HANDLE = null_mut();
        // SAFETY: every pointer is valid for the call, `security` by the caller's promise, `name` outlives it, and NtCreateFile
        // only reads the name.
        let status = unsafe {
            NtCreateFile(
                &mut handle,
                access | SYNCHRONIZE,
                &object,
                &mut status_block,
                null(),
                if attributes == 0 { FILE_ATTRIBUTE_NORMAL } else { attributes },
                share,
                disposition,
                options | FILE_OPEN_REPARSE_POINT | FILE_SYNCHRONOUS_IO_NONALERT,
                null(),
                0,
            )
        };
        if status < 0 {
            // SAFETY: a conversion of a status code, with no preconditions.
            return Err(io::Error::from_raw_os_error(unsafe { RtlNtStatusToDosError(status) } as i32));
        }
        // SAFETY: NtCreateFile succeeded, so `handle` is an open handle that only this file owns.
        Ok(unsafe { fs::File::from_raw_handle(handle as _) })
    }

    /// Reads the information `class` gives about what `opened` holds.
    ///
    /// # Safety
    ///
    /// `T` is the structure `class` reads into.
    unsafe fn query<T: Default>(opened: &impl AsRawHandle, class: FILE_INFO_BY_HANDLE_CLASS) -> io::Result<T> {
        let mut info = T::default();
        // SAFETY: the handle is open, and `info` is valid for the size of the structure `class` reads into.
        if unsafe { GetFileInformationByHandleEx(opened.as_raw_handle() as HANDLE, class, (&raw mut info).cast(), size_of::<T>() as u32) } == 0 {
            return Err(io::Error::last_os_error());
        }
        Ok(info)
    }

    /// Sets the information `class` takes about what `opened` holds.
    ///
    /// # Safety
    ///
    /// `T` is the structure `class` takes.
    unsafe fn set<T>(opened: &impl AsRawHandle, class: FILE_INFO_BY_HANDLE_CLASS, info: &T) -> io::Result<()> {
        // SAFETY: the handle is open, and `info` is valid for the size of the structure `class` takes.
        if unsafe { SetFileInformationByHandle(opened.as_raw_handle() as HANDLE, class, (info as *const T).cast(), size_of::<T>() as u32) } == 0 {
            return Err(io::Error::last_os_error());
        }
        Ok(())
    }

    /// The kind that a file's `attributes` and reparse `tag` give.
    fn kind_of(attributes: u32, tag: u32) -> Kind {
        // IsReparseTagNameSurrogate, as in winnt.h.
        if attributes & FILE_ATTRIBUTE_REPARSE_POINT != 0 && tag & 0x2000_0000 != 0 {
            Kind::Link
        } else if attributes & FILE_ATTRIBUTE_DIRECTORY != 0 {
            Kind::Folder
        } else {
            Kind::File
        }
    }

    /// What `opened` holds, opened with `FILE_READ_ATTRIBUTES`.
    pub(crate) fn classify(opened: &impl AsRawHandle) -> io::Result<Kind> {
        // SAFETY: FileAttributeTagInfo reads into a FILE_ATTRIBUTE_TAG_INFO.
        let info: FILE_ATTRIBUTE_TAG_INFO = unsafe { query(opened, FileAttributeTagInfo)? };
        Ok(kind_of(info.FileAttributes, info.ReparseTag))
    }

    /// What `name` in `parent` is, opened as itself, or nothing when nothing is there.
    pub(super) fn kind_at(parent: &impl AsRawHandle, name: &Path) -> io::Result<Option<Kind>> {
        match open_child(parent, name, FILE_READ_ATTRIBUTES, SHARE_ALL, FILE_OPEN, 0, 0) {
            Ok(opened) => classify(&opened).map(Some),
            Err(error) if error.kind() == io::ErrorKind::NotFound => Ok(None),
            Err(error) => Err(error),
        }
    }

    /// The volume serial number and file index of what `opened` holds, opened with `FILE_READ_ATTRIBUTES`: they name the
    /// same file however it was reached.
    pub(super) fn identity(opened: &impl AsRawHandle) -> io::Result<(u64, u64)> {
        let mut info = BY_HANDLE_FILE_INFORMATION::default();
        // SAFETY: the handle is open, and `info` is valid to write.
        if unsafe { GetFileInformationByHandle(opened.as_raw_handle() as HANDLE, &mut info) } == 0 {
            return Err(io::Error::last_os_error());
        }
        Ok((u64::from(info.dwVolumeSerialNumber), (u64::from(info.nFileIndexHigh) << 32) | u64::from(info.nFileIndexLow)))
    }

    /// The [`identity`] of `name` in `parent`, opened as itself, or nothing when nothing is there.
    pub(super) fn identity_at(parent: &impl AsRawHandle, name: &Path) -> io::Result<Option<(u64, u64)>> {
        match open_child(parent, name, FILE_READ_ATTRIBUTES, SHARE_ALL, FILE_OPEN, 0, 0) {
            Ok(opened) => identity(&opened).map(Some),
            Err(error) if error.kind() == io::ErrorKind::NotFound => Ok(None),
            Err(error) => Err(error),
        }
    }

    /// How many names the file `opened` holds has, and whether it is to be deleted once its last handle closes.
    pub(super) fn links(opened: &impl AsRawHandle) -> io::Result<(u32, bool)> {
        // SAFETY: FileStandardInfo reads into a FILE_STANDARD_INFO.
        let info: FILE_STANDARD_INFO = unsafe { query(opened, FileStandardInfo)? };
        Ok((info.NumberOfLinks, info.DeletePending != 0))
    }

    /// Opens the folder `name` in `parent`, made first when `create` and nothing is there, to walk through or list, and
    /// held without delete sharing, so it can't be renamed or removed while it's open. A link, or anything but a folder,
    /// at the name fails to open.
    pub(super) fn open_folder(parent: &Dir, name: &Path, create: bool) -> io::Result<Dir> {
        let disposition = if create { FILE_OPEN_IF } else { FILE_OPEN };
        let opened = open_child(parent, name, FILE_LIST_DIRECTORY | FILE_TRAVERSE | FILE_READ_ATTRIBUTES, SHARE_HELD, disposition, FILE_DIRECTORY_FILE, 0)?;
        if classify(&opened)? != Kind::Folder {
            return Err(io::Error::new(io::ErrorKind::NotADirectory, "it is a link"));
        }
        Ok(Dir::from_std_file(opened))
    }

    /// Opens the file `name` in `parent` as `access` says. A link at the name fails to open.
    pub(super) fn open_file(parent: &Dir, name: &Path, access: Access) -> io::Result<File> {
        let (access, disposition, options) = match access {
            Access::Read => (FILE_GENERIC_READ, FILE_OPEN, 0),
            Access::ReadWrite => (FILE_GENERIC_READ | FILE_GENERIC_WRITE, FILE_OPEN, 0),
            Access::CreateNew => (FILE_GENERIC_WRITE | FILE_READ_ATTRIBUTES, FILE_CREATE, FILE_NON_DIRECTORY_FILE),
        };
        let opened = open_child(parent, name, access, SHARE_ALL, disposition, options, 0)?;
        if classify(&opened)? == Kind::Link {
            return Err(io::Error::other("it is a link"));
        }
        Ok(File::from_std(opened))
    }

    /// Whether `error` says the system, or the volume, doesn't know the information asked for.
    fn unsupported(error: &io::Error) -> bool {
        matches!(error.raw_os_error(), Some(code) if [ERROR_INVALID_PARAMETER, ERROR_NOT_SUPPORTED, ERROR_INVALID_FUNCTION].contains(&(code as u32)))
    }

    /// Every entry of the folder `folder` holds open with `FILE_LIST_DIRECTORY`, each name with its kind as the folder
    /// records it, `.` and `..` left out. The extended listing gives each entry's reparse tag; where the system or the
    /// volume lacks it, the full listing gives it in the field that otherwise holds the size of an entry's extended
    /// attributes, since a reparse point has none.
    fn listed(folder: &impl AsRawHandle) -> io::Result<Vec<(OsString, Kind)>> {
        let handle = folder.as_raw_handle() as HANDLE;
        let mut buffer = vec![0u64; 8192];
        let size = (buffer.len() * size_of::<u64>()) as u32;
        let mut found = Vec::new();
        let mut extended = true;
        let mut first = true;
        loop {
            let class = match (extended, first) {
                (true, true) => FileIdExtdDirectoryRestartInfo,
                (true, false) => FileIdExtdDirectoryInfo,
                (false, true) => FileFullDirectoryRestartInfo,
                (false, false) => FileFullDirectoryInfo,
            };
            // SAFETY: the handle is open, and `buffer` is valid, and aligned for every entry, for `size` bytes.
            if unsafe { GetFileInformationByHandleEx(handle, class, buffer.as_mut_ptr().cast(), size) } == 0 {
                let error = io::Error::last_os_error();
                if error.raw_os_error() == Some(ERROR_NO_MORE_FILES as i32) {
                    return Ok(found);
                }
                if extended && first && unsupported(&error) {
                    extended = false;
                    continue;
                }
                return Err(error);
            }
            first = false;
            let base = buffer.as_ptr().cast::<u8>();
            let mut offset = 0;
            loop {
                // SAFETY: the system wrote a chain of whole entries into `buffer`, the first at its start and each next at
                // the offset the one before gives, each aligned as its structure requires and followed by its name.
                let (next, attributes, tag, name) = unsafe {
                    if extended {
                        let entry = base.add(offset).cast::<FILE_ID_EXTD_DIR_INFO>();
                        let name = std::slice::from_raw_parts(addr_of!((*entry).FileName).cast::<u16>(), (*entry).FileNameLength as usize / 2);
                        ((*entry).NextEntryOffset, (*entry).FileAttributes, (*entry).ReparsePointTag, name)
                    } else {
                        let entry = base.add(offset).cast::<FILE_FULL_DIR_INFO>();
                        let name = std::slice::from_raw_parts(addr_of!((*entry).FileName).cast::<u16>(), (*entry).FileNameLength as usize / 2);
                        ((*entry).NextEntryOffset, (*entry).FileAttributes, (*entry).EaSize, name)
                    }
                };
                if name != [0x2E] && name != [0x2E, 0x2E] {
                    found.push((OsString::from_wide(name), kind_of(attributes, tag)));
                }
                if next == 0 {
                    break;
                }
                offset += next as usize;
            }
        }
    }

    /// The entries of the folder `folder` holds open, each name with its kind as the folder records it. A name that
    /// isn't valid Unicode is left out.
    pub(super) fn entries(folder: &Dir) -> io::Result<Vec<(String, Kind)>> {
        Ok(listed(folder)?.into_iter().filter_map(|(name, kind)| Some((name.into_string().ok()?, kind))).collect())
    }

    /// Deletes what `opened` holds, opened with `DELETE`, and changes nothing else about it: its name goes at once, as with
    /// POSIX's unlink, where the system and the volume can, and once every handle to it is closed where they can't. A
    /// read-only file is deleted only where the system can ignore the attribute (Windows 10 1809 and later); before that,
    /// the deletion fails and the attribute stays, since clearing it would change the file, and every other name it has,
    /// if the deletion then failed.
    pub(super) fn delete(opened: &impl AsRawHandle) -> io::Result<()> {
        let posix = FILE_DISPOSITION_FLAG_DELETE | FILE_DISPOSITION_FLAG_POSIX_SEMANTICS;
        // SAFETY: FileDispositionInfoEx takes a FILE_DISPOSITION_INFO_EX.
        match unsafe { set(opened, FileDispositionInfoEx, &FILE_DISPOSITION_INFO_EX { Flags: posix | FILE_DISPOSITION_FLAG_IGNORE_READONLY_ATTRIBUTE }) } {
            Err(error) if unsupported(&error) => {}
            deleted => return deleted,
        }
        // SAFETY: as above.
        match unsafe { set(opened, FileDispositionInfoEx, &FILE_DISPOSITION_INFO_EX { Flags: posix }) } {
            Err(error) if unsupported(&error) => {}
            deleted => return deleted,
        }
        // SAFETY: FileDispositionInfo takes a FILE_DISPOSITION_INFO.
        unsafe { set(opened, FileDispositionInfo, &FILE_DISPOSITION_INFO { DeleteFile: 1 }) }
    }

    /// Removes `name` in `parent`, judged by the handle it opens there, never by what a listing said: a link as itself; a
    /// file; or a folder, each entry in it removed the same way relative to the folder's own handle, then the folder.
    /// Each is held without delete sharing until it's deleted, so no other process can rename it, or move it out of
    /// `parent`, meanwhile: a removal stays inside the folder it started in. False when nothing is there.
    pub(super) fn remove(parent: &impl AsRawHandle, name: &Path) -> io::Result<bool> {
        let opened = match open_child(parent, name, DELETE | FILE_READ_ATTRIBUTES, SHARE_HELD, FILE_OPEN, 0, 0) {
            Ok(opened) => opened,
            Err(error) if error.kind() == io::ErrorKind::NotFound => return Ok(false),
            Err(error) => return Err(error),
        };
        if classify(&opened)? == Kind::Folder {
            // Shared for delete only with `opened`, which holds the folder with DELETE: the folder's own sharing refuses
            // DELETE to anyone else.
            let folder = reopen(&opened, FILE_LIST_DIRECTORY | FILE_TRAVERSE, FILE_DIRECTORY_FILE)?;
            for (entry, _) in listed(&folder)? {
                remove(&folder, Path::new(&entry))?;
            }
        }
        delete(&opened)?;
        Ok(true)
    }
}

/// The folders a walk has entered below its bound folder, each opened through the one before and none through a link.
struct Walk<'a> {
    /// The bound folder the walk starts from.
    root: &'a Dir,
    /// Each folder's handle below `root`; kept open until the walk is dropped.
    folders: Vec<Dir>,
    /// Where the walk is, for messages.
    at: PathBuf,
}

impl Walk<'_> {
    fn last(&self) -> &Dir {
        self.folders.last().unwrap_or(self.root)
    }

    /// Why `part` in the last folder couldn't be opened: a link on the way to `target`, or the system's own error.
    fn refusal(&self, part: &Path, target: &Path, error: io::Error) -> Error {
        self.refusal_saying(part, target, error, NOT_WRITTEN)
    }

    /// [`Walk::refusal`], with `outcome` saying what didn't happen.
    fn refusal_saying(&self, part: &Path, target: &Path, error: io::Error, outcome: &str) -> Error {
        let at = self.at.join(part);
        if walk::is_link(&Names.kind_at(self.last(), &part.to_string_lossy())) {
            link_refusal(target, &at, outcome)
        } else {
            failure(&at, error)
        }
    }

    /// Why the folder `part` in the last folder couldn't be opened to look in: nothing when it isn't there, or names a
    /// file where a folder would be, else a link on the way to `target`, refused with `outcome` saying what didn't
    /// happen, or the system's own error.
    fn absent(&self, part: &Path, target: &Path, error: io::Error, outcome: &str) -> Result<()> {
        match walk::absent(&Names.kind_at(self.last(), &part.to_string_lossy())) {
            Absent::Missing => Ok(()),
            Absent::Link => Err(link_refusal(target, &self.at.join(part), outcome)),
            Absent::Failure => Err(failure(&self.at.join(part), error)),
        }
    }
}

/// The calls a walk makes, as the kernel's `FolderSystem` names them: through `names`, cap-std's on Linux and macOS
/// and `NtCreateFile`'s on Windows. Verus doesn't check this impl: each method's `// TRUSTED:` reason names the call it
/// makes and each clause of the trait's contract it assumes (its `Note:` text), and
/// tests/natives-install-lock-trust.test.ts checks that every method of the trait has one.
struct Names;

impl FolderSystem for Names {
    type Dir = Dir;
    type File = File;
    type Fail = io::Error;

    // TRUSTED: open_folder through names::open_folder: cap-std's create_dir, when create, then open_dir_nofollow on
    // Linux and macOS, and NtCreateFile relative to the folder's handle with FILE_OPEN_REPARSE_POINT, refusing a name
    // surrogate, on Windows. Assumes: A folder opened by its name in a folder is reached by that name, through no link
    // the folder before it wasn't reached through. Without create, nothing is made. A call touches the system.
    fn open_folder(&mut self, at: &Dir, part: &str, create: bool) -> std::result::Result<Dir, io::Error> {
        names::open_folder(at, Path::new(part), create)
    }

    // TRUSTED: open_file through names::open_file: cap-std's open_with without following a link on Linux and macOS,
    // and NtCreateFile relative to the folder's handle with FILE_OPEN_REPARSE_POINT on Windows; a failure's io::ErrorKind
    // read as a read-only volume, a denial or another error, with its raw code. Assumes: A file is opened as it was asked
    // to be. Opening a file makes no folder. A call touches the system.
    fn open_file(&mut self, at: &Dir, name: &str, access: walk::Access) -> std::result::Result<File, (io::Error, WriteError, Option<i32>)> {
        let access = match access {
            walk::Access::Read => Access::Read,
            walk::Access::ReadWrite => Access::ReadWrite,
            walk::Access::CreateNew => Access::CreateNew,
        };
        names::open_file(at, Path::new(name), access).map_err(|error| {
            let kind = match error.kind() {
                io::ErrorKind::ReadOnlyFilesystem => WriteError::ReadOnly,
                io::ErrorKind::PermissionDenied => WriteError::Denied,
                _ => WriteError::Other,
            };
            let code = error.raw_os_error();
            (error, kind, code)
        })
    }

    // TRUSTED: kind_at through names::kind_at: cap-std's symlink_metadata on Linux and macOS, and NtCreateFile with
    // FILE_OPEN_REPARSE_POINT on Windows, the name looked up as itself. Assumes: A lookup makes nothing. A call touches
    // the system.
    fn kind_at(&mut self, at: &Dir, part: &str) -> std::result::Result<Option<walk::Kind>, io::Error> {
        Ok(names::kind_at(at, Path::new(part))?.map(|kind| match kind {
            Kind::File => walk::Kind::File,
            Kind::Folder => walk::Kind::Folder,
            Kind::Link => walk::Kind::Link,
            Kind::Other => walk::Kind::Other,
        }))
    }
}

fn link_refusal(target: &Path, link: &Path, outcome: &str) -> Error {
    Error::from_reason(format!("{} is reached through the symbolic link {}, so {outcome}.", target.display(), link.display()))
}

fn failure(path: &Path, error: io::Error) -> Error {
    Error::from_reason(format!("{}: {error}", path.display()))
}

/// Opens the file to edit it, or only to read it when the system refuses the write, with that refusal, as the kernel's
/// `open_to_edit` decides.
fn open_to_edit(walk: &Walk<'_>, file: &Path, target: &Path) -> Result<(File, Option<WriteRefusal>)> {
    match walk::open_to_edit(&mut Names, walk.last(), &file.to_string_lossy(), cfg!(windows)) {
        Ok((opened, None)) => Ok((opened, None)),
        Ok((opened, Some((refusal, error)))) => {
            let code = match refusal {
                Refusal::Erofs => "EROFS",
                Refusal::Eperm => "EPERM",
                Refusal::Eacces => "EACCES",
            };
            Ok((opened, Some(WriteRefusal { code: code.to_owned(), message: format!("{}: {error}", target.display()) })))
        }
        Err(EditFail::Link) => Err(link_refusal(target, &walk.at.join(file), NOT_WRITTEN)),
        Err(EditFail::Failure(error)) => Err(failure(&walk.at.join(file), error)),
    }
}

/// A folder that [`contained_open`] bound: the handle every write below it walks from, and its path, for messages.
struct Bound {
    root: Dir,
    path: PathBuf,
}

/// The bound folders, by the number [`contained_open`] gave each, until [`contained_close`] lets it go.
static BOUND: Mutex<BTreeMap<u32, Bound>> = Mutex::new(BTreeMap::new());
static NEXT: AtomicU32 = AtomicU32::new(1);

/// A copy of bound folder `folder`'s handle, and its path: a write walks from the copy, so no lock is held while it runs.
fn bound(folder: u32) -> Result<(Dir, PathBuf)> {
    let bound = BOUND.lock().unwrap_or_else(PoisonError::into_inner);
    let found = bound.get(&folder).ok_or_else(|| Error::from_reason("That folder is closed, so nothing was written below it."))?;
    let root = found.root.try_clone().map_err(|error| failure(&found.path, error))?;
    Ok((root, found.path.clone()))
}

/// The folders of `parts` but the last, entered from `root`, at `path`, and the file's name and full path. Every part is
/// one name in a folder, by [`first_not_one_name`] under the rules of the system this runs on, or the walk is refused
/// before it makes or opens any part of the path below the folder it already holds.
fn walk_to<'r, 'p>(root: &'r Dir, path: &Path, parts: &'p [String], create: bool) -> Result<(Walk<'r>, &'p Path, PathBuf)> {
    let target = parts.iter().fold(path.to_path_buf(), |path, part| path.join(part));
    let folders = walk::walk_to(&mut Names, root, parts, create, cfg!(windows)).map_err(|fail| walk_failure(path, parts, &target, fail, NOT_WRITTEN))?;
    walk_of(root, path, parts, folders)
}

/// The message of a walk that stopped as `fail` says, on the way to `target`, with `outcome` saying what didn't happen.
fn walk_failure(path: &Path, parts: &[String], target: &Path, fail: WalkFail<io::Error>, outcome: &str) -> Error {
    let at = |part: usize| parts[..=part].iter().fold(path.to_path_buf(), |path, part| path.join(part));
    match fail {
        WalkFail::NoName => Error::from_reason("no file was named"),
        WalkFail::NotOneName(part) => Error::from_reason(format!("\"{}\" isn't one name in a folder", parts[part])),
        WalkFail::Link(part) => link_refusal(target, &at(part), outcome),
        WalkFail::Failure(part, error) => failure(&at(part), error),
    }
}

/// The walk the kernel's walk entered, `folders`, below `root` at `path`, and the file's name and full path.
fn walk_of<'r, 'p>(root: &'r Dir, path: &Path, parts: &'p [String], folders: Vec<Dir>) -> Result<(Walk<'r>, &'p Path, PathBuf)> {
    let (file, entered) = parts.split_last().ok_or_else(|| Error::from_reason("no file was named"))?;
    let at = entered.iter().fold(path.to_path_buf(), |path, part| path.join(part));
    let target = at.join(file);
    Ok((Walk { root, folders, at }, Path::new(file), target))
}

/// What a write says when it doesn't write through a link.
const NOT_WRITTEN: &str = "nothing was written to it";

/// What a lookup says when it doesn't read through a link.
const NOT_READ: &str = "nothing was read from it";

/// What a removal says when it doesn't remove through a link.
const NOT_REMOVED: &str = "nothing was removed";

/// The walk to `parts` for a lookup: the folders before the last, entered without making any, or nothing when one of them
/// isn't there, or names a file where a folder would be. Every part is one name in a folder, by [`first_not_one_name`] under
/// the rules of the system this runs on, or the lookup is refused before it opens anything; a link on the way is refused,
/// as a write refuses it, with `outcome` saying what didn't happen.
fn walk_existing<'r, 'p>(root: &'r Dir, path: &Path, parts: &'p [String], outcome: &str) -> Result<Option<(Walk<'r>, &'p Path, PathBuf)>> {
    let target = parts.iter().fold(path.to_path_buf(), |path, part| path.join(part));
    match walk::walk_existing(&mut Names, root, parts, cfg!(windows)).map_err(|fail| walk_failure(path, parts, &target, fail, outcome))? {
        Some(folders) => Ok(Some(walk_of(root, path, parts, folders)?)),
        None => Ok(None),
    }
}

/// What is at `parts` below bound folder `folder`, looked up through the same handles a write walks: `missing` when it, or
/// a folder on the way, isn't there, else `file`, `folder` or `other`. A link on the way, or at the name itself, is
/// refused, so what a decision sees is what a write below the same folder would reach.
#[napi(js_name = "containedKind", ts_return_type = "Promise<string>")]
pub fn contained_kind(folder: u32, parts: Vec<String>) -> AsyncTask<OffThread<String>> {
    OffThread::task(move || kind_now(folder, &parts))
}

/// [`contained_kind`], on the thread it runs on.
fn kind_now(folder: u32, parts: &[String]) -> Result<String> {
    let (root, path) = bound(folder)?;
    let Some((walk, file, target)) = walk_existing(&root, &path, parts, NOT_READ)? else { return Ok("missing".to_owned()) };
    let kind = match names::kind_at(walk.last(), file) {
        Err(error) => return Err(failure(&target, error)),
        Ok(None) => "missing",
        Ok(Some(Kind::Link)) => return Err(link_refusal(&target, &target, NOT_READ)),
        Ok(Some(Kind::Folder)) => "folder",
        Ok(Some(Kind::File)) => "file",
        Ok(Some(Kind::Other)) => "other",
    };
    Ok(kind.to_owned())
}

/// A file's text, and which file it was read from.
#[napi(object)]
pub struct ContainedText {
    pub text: String,
    /// The file the text was read from, as its device and file number (on Windows, its volume's serial number and file
    /// index), from the very handle the text was read through: two names of one file, as a folder that compares names
    /// without case, a short alias or a hard link gives, read as one file.
    pub file: String,
}

/// The UTF-8 text of the regular file `parts` names below bound folder `folder`, read through the same handles a write
/// walks, and which file it is, or nothing when it, or a folder on the way, isn't there. A link on the way, or at the
/// file, is refused, and so is anything but a regular file.
#[napi(js_name = "containedRead", ts_return_type = "Promise<ContainedText | null>")]
pub fn contained_read(folder: u32, parts: Vec<String>) -> AsyncTask<OffThread<Option<ContainedText>>> {
    OffThread::task(move || read_now(folder, &parts))
}

/// [`contained_read`], on the thread it runs on.
fn read_now(folder: u32, parts: &[String]) -> Result<Option<ContainedText>> {
    let (root, path) = bound(folder)?;
    let Some((walk, file, target)) = walk_existing(&root, &path, parts, NOT_READ)? else { return Ok(None) };
    match names::kind_at(walk.last(), file) {
        Err(error) => return Err(failure(&target, error)),
        Ok(None) => return Ok(None),
        Ok(Some(Kind::Link)) => return Err(link_refusal(&target, &target, NOT_READ)),
        Ok(Some(Kind::File)) => {}
        Ok(Some(_)) => return Err(Error::from_reason(format!("{} isn't a file, so {NOT_READ}.", target.display()))),
    }
    let mut opened = match names::open_file(walk.last(), file, Access::Read) {
        Ok(opened) => opened,
        Err(error) if error.kind() == io::ErrorKind::NotFound => return Ok(None),
        Err(error) => return Err(walk.refusal_saying(file, &target, error, NOT_READ)),
    };
    let opened_as = opened.metadata().map_err(|error| failure(&target, error))?;
    if !opened_as.is_file() {
        return Err(Error::from_reason(format!("{} isn't a file, so {NOT_READ}.", target.display())));
    }
    let mut bytes = Vec::new();
    opened.read_to_end(&mut bytes).map_err(|error| failure(&target, error))?;
    let text = String::from_utf8(bytes).map_err(|_| Error::from_reason(format!("{} isn't UTF-8 text.", target.display())))?;
    Ok(Some(ContainedText { text, file: format!("{}:{}", opened_as.dev(), opened_as.ino()) }))
}

/// The identity of bound folder `folder`, its device and file number as `device:number`, read from its handle: the
/// folder a path names is the bound one exactly when Node's `stat` of the path gives the same two numbers.
#[napi(js_name = "containedIdentity")]
pub fn contained_identity(folder: u32) -> Result<String> {
    let (root, path) = bound(folder)?;
    let found = root.dir_metadata().map_err(|error| failure(&path, error))?;
    Ok(format!("{}:{}", found.dev(), found.ino()))
}

/// One entry of a folder a listing read: its name, and `file`, `folder`, `link` or `other`.
#[napi(object)]
pub struct ContainedEntry {
    pub name: String,
    /// `link` is a link at that name, never followed.
    pub kind: String,
}

/// The entries of the folder `parts` names below bound folder `folder`, read through the same handles a write walks and
/// sorted by name, or nothing when it, or a folder on the way, isn't there or is a file. A link on the way, or at the
/// folder itself, is refused. Each entry's kind is read without following it, so a link in the folder is `link`. A name
/// that isn't valid Unicode, or that the one-name rule refuses under the rules of the system this runs on (on Windows,
/// one ending in a dot or a space), is left out, so every name listed can be removed by that name.
#[napi(js_name = "containedList", ts_return_type = "Promise<Array<ContainedEntry> | null>")]
pub fn contained_list(folder: u32, parts: Vec<String>) -> AsyncTask<OffThread<Option<Vec<ContainedEntry>>>> {
    OffThread::task(move || list_now(folder, &parts))
}

/// [`contained_list`], on the thread it runs on.
fn list_now(folder: u32, parts: &[String]) -> Result<Option<Vec<ContainedEntry>>> {
    let (root, path) = bound(folder)?;
    let Some((walk, name, target)) = walk_existing(&root, &path, parts, NOT_READ)? else { return Ok(None) };
    let listed = match names::open_folder(walk.last(), name, false) {
        Ok(listed) => listed,
        Err(error) => {
            walk.absent(name, &target, error, NOT_READ)?;
            return Ok(None);
        }
    };
    let mut entries: Vec<ContainedEntry> = names::entries(&listed)
        .map_err(|error| failure(&target, error))?
        .into_iter()
        .filter(|(name, _)| is_one_name(name, cfg!(windows)))
        .map(|(name, kind)| {
            let kind = match kind {
                Kind::Link => "link",
                Kind::Folder => "folder",
                Kind::File => "file",
                Kind::Other => "other",
            };
            ContainedEntry { name, kind: kind.to_owned() }
        })
        .collect();
    entries.sort_by(|one, other| one.name.cmp(&other.name));
    Ok(Some(entries))
}

/// Removes what `parts` names below bound folder `folder`, through the same handles a write walks: a file; a link as
/// itself, never what it leads to; or a folder with everything in it, each link inside removed as itself. False when it,
/// or a folder on the way, isn't there. A link on the way is refused and nothing is removed; there is no fallback to a
/// path.
#[napi(js_name = "containedRemove", ts_return_type = "Promise<boolean>")]
pub fn contained_remove(folder: u32, parts: Vec<String>) -> AsyncTask<OffThread<bool>> {
    OffThread::task(move || remove_now(folder, &parts))
}

/// [`contained_remove`], on the thread it runs on.
fn remove_now(folder: u32, parts: &[String]) -> Result<bool> {
    let (root, path) = bound(folder)?;
    let Some((walk, name, target)) = walk_existing(&root, &path, parts, NOT_REMOVED)? else { return Ok(false) };
    names::remove(walk.last(), name).map_err(|error| failure(&target, error))
}

/// A folder [`contained_open`] bound: the number the writes below it name it by, and the folder it checked it is, as
/// `device:number`, the one it was given.
#[napi(object)]
pub struct ContainedBound {
    pub folder: u32,
    pub checked: String,
}

/// Binds the folder at `from`, following a link the person made to it, if any, this once, and returns the number the
/// writes below it name it by, with the folder it checked. `found` is the folder found there, as `device:number`: the
/// folder opened must be it.
#[napi(js_name = "containedOpen", ts_return_type = "Promise<ContainedBound>")]
pub fn contained_open(from: String, found: String) -> AsyncTask<OffThread<ContainedBound>> {
    OffThread::task(move || open_now(from, found))
}

/// [`contained_open`], on the thread it runs on. The folder opened must be `found`, the folder found at `from` as
/// `device:number` (as [`contained_identity`] gives it), or it is let go and the binding refused: a folder put at the
/// path since it was found is never bound.
fn open_now(from: String, found: String) -> Result<ContainedBound> {
    let root = Dir::open_ambient_dir(&from, ambient_authority()).map_err(|error| failure(Path::new(&from), error))?;
    let opened = root.dir_metadata().map_err(|error| failure(Path::new(&from), error))?;
    if format!("{}:{}", opened.dev(), opened.ino()) != found {
        return Err(Error::from_reason(format!("{from} changed between finding it and binding it, so nothing was read or written below it.")));
    }
    let folder = NEXT.fetch_add(1, Ordering::Relaxed);
    BOUND.lock().unwrap_or_else(PoisonError::into_inner).insert(folder, Bound { root, path: PathBuf::from(from) });
    Ok(ContainedBound { folder, checked: found })
}

/// Lets bound folder `folder` go; a write below it after this fails.
#[napi(js_name = "containedClose")]
pub fn contained_close(folder: u32) {
    BOUND.lock().unwrap_or_else(PoisonError::into_inner).remove(&folder);
}

/// Creates the file `parts` names below bound folder `folder`, with every missing folder on the way, and writes `text`
/// to it, unless something is already there under its name, even a link: false then. A folder on the way that is a link
/// is refused.
#[napi(js_name = "containedWriteNew", ts_return_type = "Promise<boolean>")]
pub fn contained_write_new(folder: u32, parts: Vec<String>, text: String) -> AsyncTask<OffThread<bool>> {
    OffThread::task(move || write_new_now(folder, &parts, &text))
}

/// [`contained_write_new`], on the thread it runs on.
fn write_new_now(folder: u32, parts: &[String], text: &str) -> Result<bool> {
    let (root, path) = bound(folder)?;
    let (walk, file, target) = walk_to(&root, &path, parts, true)?;
    let mut created = match names::open_file(walk.last(), file, Access::CreateNew) {
        Ok(created) => created,
        Err(error) if error.kind() == io::ErrorKind::AlreadyExists => return Ok(false),
        Err(error) => return Err(walk.refusal(file, &target, error)),
    };
    created.write_all(text.as_bytes()).map_err(|error| failure(&target, error))?;
    Ok(true)
}

/// The name of what process `pid` stages for its `count`th replace, on Windows when `windows` is set. It has a fixed
/// length whatever the file it replaces is named, so a file with any name a folder holds can be replaced. It is made only
/// of characters no other character case-folds to, so a folder that compares names without case takes it for another
/// name only when [`may_name`] says so:
///
/// - elsewhere, `.pdd.<pid>.<count>.tmp` in lowercase hex, 26 bytes, hidden by its leading dot;
/// - on Windows, `PD<six hex digits>.PDD` in uppercase, 12 bytes: a valid 8.3 name with no `~`, so the volume gives it no
///   short alias of its own, and it is no other file's short alias, since a short alias has a `~`.
fn staging_name(pid: u32, count: u32, windows: bool) -> String {
    if windows {
        format!("PD{:06X}.PDD", (pid.wrapping_mul(0x9E37_79B1) ^ count) & 0xFF_FFFF)
    } else {
        format!(".pdd.{pid:08x}.{count:08x}.tmp")
    }
}

/// The name of what this process stages for its `count`th replace: [`staging_name`] for the system it runs on.
fn temp_name(count: u32) -> String {
    staging_name(std::process::id(), count, cfg!(windows))
}

/// Whether a folder might take `file` for the staging name `name`: the same name, or the same without case under
/// Unicode's lower- or upper-case mapping, as Windows and macOS compare names by default, once every character Unicode
/// calls default-ignorable is left out of `file`, as HFS Plus leaves some out when it compares names. A staging name is
/// ASCII, so normalization leaves it as it is.
fn may_name(file: &str, name: &str) -> bool {
    let file: String = file.chars().filter(|&character| !ignorable(character)).collect();
    file.to_lowercase() == name.to_lowercase() || file.to_uppercase() == name.to_uppercase()
}

/// Whether Unicode 18 calls `character` a default-ignorable code point (`Default_Ignorable_Code_Point` in
/// DerivedCoreProperties.txt).
fn ignorable(character: char) -> bool {
    matches!(
        character,
        '\u{00AD}'
            | '\u{034F}'
            | '\u{061C}'
            | '\u{115F}'..='\u{1160}'
            | '\u{17B4}'..='\u{17B5}'
            | '\u{180B}'..='\u{180F}'
            | '\u{200B}'..='\u{200F}'
            | '\u{202A}'..='\u{202E}'
            | '\u{2060}'..='\u{206F}'
            | '\u{3164}'
            | '\u{FE00}'..='\u{FE0F}'
            | '\u{FEFF}'
            | '\u{FFA0}'
            | '\u{FFF0}'..='\u{FFF8}'
            | '\u{1BCA0}'..='\u{1BCA3}'
            | '\u{1D173}'..='\u{1D17A}'
            | '\u{E0000}'..='\u{E0FFF}'
    )
}

/// Whether `file`'s name in `folder` reaches `staged`, the identity of what a replace just staged beside it under another
/// name: as a folder that compares names without case, or gives a file a short alias, can take one name for another.
/// The folder decides, by which entry the name opens.
fn reaches(folder: &Dir, file: &Path, staged: (u64, u64)) -> io::Result<bool> {
    Ok(names::identity_at(folder, file)? == Some(staged))
}

static TEMP: AtomicU32 = AtomicU32::new(0);

/// Stages something new beside `file` in `folder` under a fresh [`temp_name`]: `create` makes it, and its name is
/// returned with it. A name a folder [`may_name`] for `file`'s is passed over before anything is made, so with the case
/// folding and 8.3 aliases [`staging_name`] rules out, nothing is staged at `file`'s name and only the move puts the new
/// file there. For any other rule a file system may have, what's made is checked too, before anything is written to it:
/// when `reached` says `file`'s own name [`reaches`] it, `remove` removes it, given with its name, while it's still
/// empty, and the next name is tried. `target` is the file it's staged for, which a failure names.
fn create_beside<T>(
    file: &Path,
    target: &Path,
    create: impl Fn(&Path) -> io::Result<T>,
    reached: impl Fn(&T) -> io::Result<bool>,
    remove: impl Fn(T, &Path),
) -> Result<(PathBuf, T)> {
    let own = file.to_string_lossy();
    let mut taken = 0;
    loop {
        let name = temp_name(TEMP.fetch_add(1, Ordering::Relaxed));
        if may_name(&own, &name) {
            continue;
        }
        let name = PathBuf::from(name);
        let created = match create(&name) {
            Ok(created) => created,
            Err(error) if error.kind() == io::ErrorKind::AlreadyExists && taken < 16 => {
                taken += 1;
                continue;
            }
            Err(error) => return Err(failure(target, error)),
        };
        let reached = reached(&created);
        if let Ok(false) = reached {
            return Ok((name, created));
        }
        remove(created, &name);
        match reached {
            Ok(_) if taken < 16 => taken += 1,
            Ok(_) => return Err(Error::from_reason(format!("{}: every name to stage it under is its own, so {NOT_WRITTEN}.", target.display()))),
            Err(error) => return Err(failure(target, error)),
        }
    }
}

/// Replaces the file `parts` names below bound folder `folder` with `bytes`, making every missing folder on the way.
/// The bytes are staged in a new file that no other user can change or swap, synced, given the access the replaced file
/// gives, and then moved over the name through the folder's handle. So the name holds the old file or the new one
/// whole, never part of either, and never a file another user staged. A link, or anything but a regular file, already
/// at the name is refused, and so is a file whose access the new one can't be given; a link put there while this runs
/// is replaced by the move, never followed. A folder on the way that is a link is refused. When the replace fails, what
/// it staged is removed. A crash can leave it in the file's folder: a hidden folder named `.pdd.<…>.tmp` holding the
/// file, or on Windows a file named `PD<…>.PDD`, hidden unless the crash came after the file was made ordinary again,
/// just before the move.
///
/// The move takes the name from whatever file holds it then, as a rename does: a file another process puts at the name
/// after it was checked is replaced, and a process that can do that could remove the file anyway. On Windows the file
/// checked is held open until the move is done, and a move that replaced another file fails, saying so, with the new
/// file in place; one whose checked file was removed, rather than moved away, isn't seen.
#[napi(js_name = "containedReplace", ts_return_type = "Promise<void>")]
pub fn contained_replace(folder: u32, parts: Vec<String>, bytes: Buffer) -> AsyncTask<OffThread<()>> {
    let bytes = bytes.to_vec();
    OffThread::task(move || replace_now(folder, &parts, &bytes))
}

/// [`contained_replace`], on the thread it runs on.
fn replace_now(folder: u32, parts: &[String], bytes: &[u8]) -> Result<()> {
    let (root, path) = bound(folder)?;
    let (walk, file, target) = walk_to(&root, &path, parts, true)?;
    staged::replace(walk.last(), file, &target, bytes)
}

/// Why a replace refuses what it found at the name: a link, or anything but a regular file.
fn not_replaceable(kind: Kind, target: &Path) -> Error {
    if kind == Kind::Link {
        link_refusal(target, target, NOT_WRITTEN)
    } else {
        Error::from_reason(format!("{} isn't a file, so {NOT_WRITTEN}.", target.display()))
    }
}

/// Staging on Unix: a new folder beside the file, made `0700`, checked to be this user's own and cleared of any access
/// control list it inherited, on a volume that honors ownership, so no other user can add, remove or swap anything in
/// it, holds the new file until a `renameat` between the two folders' handles moves it. A file that replaces another gets
/// its owner, group, access control list and read, write and run bits.
#[cfg(unix)]
mod staged {
    use std::io::{self, Write};
    use std::os::fd::AsRawFd;
    use std::path::Path;

    use cap_fs_ext::{FollowSymlinks, OpenOptionsFollowExt};
    use cap_std::fs::{Dir, DirBuilder, DirBuilderExt, File, Metadata, MetadataExt, OpenOptions, OpenOptionsExt, Permissions, PermissionsExt};
    use napi::{Error, Result};

    use super::{create_beside, failure, not_replaceable, reaches, Kind, NOT_WRITTEN};

    pub(super) fn replace(folder: &Dir, file: &Path, target: &Path, bytes: &[u8]) -> Result<()> {
        let replaced = match folder.symlink_metadata(file) {
            Err(error) if error.kind() == io::ErrorKind::NotFound => None,
            Err(error) => return Err(failure(target, error)),
            Ok(found) if found.file_type().is_symlink() => return Err(not_replaceable(Kind::Link, target)),
            Ok(found) if !found.is_file() => return Err(not_replaceable(Kind::Other, target)),
            Ok(found) => Some(found),
        };
        let mut builder = DirBuilder::new();
        builder.mode(0o700);
        // Opened to read, not as a path only, so its access control list can be read and cleared through it.
        let mut options = OpenOptions::new();
        options.read(true).follow(FollowSymlinks::No).custom_flags(libc::O_DIRECTORY);
        let (name, opened) = create_beside(
            file,
            target,
            |name| {
                folder.create_dir_with(name, &builder)?;
                folder.open_with(name, &options).inspect_err(|_| {
                    let _ = folder.remove_dir(name);
                })
            },
            |opened| {
                let staged = opened.metadata()?;
                reaches(folder, file, (staged.dev(), staged.ino()))
            },
            |opened, name| {
                drop(opened);
                let _ = folder.remove_dir(name);
            },
        )?;
        let mine = opened.metadata().map_err(|error| failure(target, error))?;
        // SAFETY: geteuid has no preconditions and can't fail.
        if !mine.is_dir() || mine.uid() != unsafe { libc::geteuid() } || mine.mode() & 0o077 != 0 {
            return Err(Error::from_reason(format!("{}: the folder made to stage it changed, so {NOT_WRITTEN}.", target.display())));
        }
        let moved = keep_private(&opened).and_then(|()| {
            let staging = Dir::from_std_file(opened.into_std());
            let moved = stage_and_move(&staging, folder, file, replaced.as_ref(), bytes);
            if moved.is_err() {
                let _ = staging.remove_file(file);
            }
            moved
        });
        let _ = folder.remove_dir(&name);
        moved.map_err(|error| failure(target, error))
    }

    /// Makes sure no other user can change anything in `staging`, this user's own `0700` folder: it keeps no access
    /// control list, and its volume honors who owns what.
    fn keep_private(staging: &File) -> io::Result<()> {
        acl::strip(staging)?;
        if acl::present(staging)? || !acl::ownership_honored(staging)? {
            return Err(io::Error::other(format!("the folder made to stage it can't be kept private to this user, so {NOT_WRITTEN}")));
        }
        Ok(())
    }

    /// Writes `bytes` to `file` in `staging`, with the access that `replaced`, the regular file it replaces in `folder` as
    /// the caller found it, gives, syncs it, and moves it there.
    fn stage_and_move(staging: &Dir, folder: &Dir, file: &Path, replaced: Option<&Metadata>, bytes: &[u8]) -> io::Result<()> {
        let mut options = OpenOptions::new();
        options.write(true).create_new(true).follow(FollowSymlinks::No);
        let mut staged = staging.open_with(file, &options)?;
        if let Some(replaced) = replaced {
            keep_access(folder, file, replaced, &staged)?;
        }
        staged.write_all(bytes)?;
        staged.sync_all()?;
        staging.rename(file, folder, file)
    }

    /// Gives `staged` the owner, group, access control list and read, write and run bits of `replaced`, the regular file
    /// `file` in `folder`, read through one handle checked to be that file; never its set-user, set-group or sticky bits.
    /// One another user owns, whose group or list can't be given, or that changed is refused; one that is gone leaves
    /// `staged` an ordinary new file.
    fn keep_access(folder: &Dir, file: &Path, replaced: &Metadata, staged: &File) -> io::Result<()> {
        let mut options = OpenOptions::new();
        options.read(true).follow(FollowSymlinks::No).custom_flags(libc::O_NONBLOCK);
        let old = match folder.open_with(file, &options) {
            Err(error) if error.kind() == io::ErrorKind::NotFound => return Ok(()),
            opened => opened?,
        };
        let found = old.metadata()?;
        if found.dev() != replaced.dev() || found.ino() != replaced.ino() {
            return Err(io::Error::other(format!("it changed while it was replaced, so {NOT_WRITTEN}")));
        }
        let new = staged.metadata()?;
        if found.uid() != new.uid() {
            return Err(io::Error::other(format!("another user owns it, and a replace can't keep that, so {NOT_WRITTEN}")));
        }
        // SAFETY: the descriptor is open, and an owner of -1 leaves the owner as it is.
        if found.gid() != new.gid() && unsafe { libc::fchown(staged.as_raw_fd(), libc::uid_t::MAX, found.gid()) } != 0 {
            return Err(io::Error::other(format!("its group can't be given to the new file ({}), so {NOT_WRITTEN}", io::Error::last_os_error())));
        }
        acl::copy(&old, staged)?;
        staged.set_permissions(Permissions::from_mode(found.mode() & 0o777))
    }

    /// POSIX access control lists, kept as the `system.posix_acl_access` attribute.
    #[cfg(target_os = "linux")]
    mod acl {
        use std::io;
        use std::os::fd::AsRawFd;
        use std::ptr::null_mut;

        const ACCESS: &[u8] = b"system.posix_acl_access\0";

        /// Whether the system says a file has no such attribute, or can't hold one.
        fn none(error: &io::Error) -> bool {
            matches!(error.raw_os_error(), Some(code) if code == libc::ENODATA || code == libc::ENOTSUP || code == libc::EOPNOTSUPP)
        }

        pub(super) fn present(file: &impl AsRawFd) -> io::Result<bool> {
            // SAFETY: the descriptor is open and the name ends in NUL; a null buffer of size 0 asks only for the size.
            if unsafe { libc::fgetxattr(file.as_raw_fd(), ACCESS.as_ptr().cast(), null_mut(), 0) } >= 0 {
                return Ok(true);
            }
            let error = io::Error::last_os_error();
            if none(&error) { Ok(false) } else { Err(error) }
        }

        pub(super) fn ownership_honored(_folder: &impl AsRawFd) -> io::Result<bool> {
            Ok(true)
        }

        /// Gives `to` the list `from` has, or none when it has none.
        pub(super) fn copy(from: &impl AsRawFd, to: &impl AsRawFd) -> io::Result<()> {
            let mut value: Vec<u8> = Vec::new();
            let size = loop {
                // SAFETY: the descriptor is open, the name ends in NUL and the buffer is valid for its length; an empty
                // one asks only for the size.
                let got = unsafe { libc::fgetxattr(from.as_raw_fd(), ACCESS.as_ptr().cast(), value.as_mut_ptr().cast(), value.len()) };
                if got < 0 {
                    let error = io::Error::last_os_error();
                    if none(&error) {
                        return strip(to);
                    }
                    if error.raw_os_error() != Some(libc::ERANGE) {
                        return Err(error);
                    }
                    // It grew since its size was asked, so ask again.
                    value = Vec::new();
                } else if value.is_empty() && got > 0 {
                    value = vec![0u8; got as usize];
                } else {
                    break got as usize;
                }
            };
            if size == 0 {
                return strip(to);
            }
            // SAFETY: the descriptor is open, the name ends in NUL and the value is valid for `size` bytes.
            if unsafe { libc::fsetxattr(to.as_raw_fd(), ACCESS.as_ptr().cast(), value.as_ptr().cast(), size, 0) } == 0 {
                Ok(())
            } else {
                Err(io::Error::last_os_error())
            }
        }

        pub(super) fn strip(file: &impl AsRawFd) -> io::Result<()> {
            // SAFETY: the descriptor is open and the name ends in NUL.
            if unsafe { libc::fremovexattr(file.as_raw_fd(), ACCESS.as_ptr().cast()) } == 0 {
                return Ok(());
            }
            let error = io::Error::last_os_error();
            if none(&error) { Ok(()) } else { Err(error) }
        }
    }

    /// macOS extended access control lists, which a new file or folder inherits from its folder.
    #[cfg(target_os = "macos")]
    mod acl {
        use std::ffi::c_void;
        use std::io;
        use std::os::fd::AsRawFd;
        use std::ptr::null_mut;

        // As in Apple's Libc/include/sys/acl.h.
        const ACL_TYPE_EXTENDED: u32 = 0x0000_0100;
        const ACL_FIRST_ENTRY: libc::c_int = 0;

        /// Whether the system says a file has no list, or can't hold one.
        fn none(error: &io::Error) -> bool {
            matches!(error.raw_os_error(), Some(code) if code == libc::ENOENT || code == libc::ENOTSUP || code == libc::EOPNOTSUPP)
        }

        extern "C" {
            fn acl_get_fd_np(fd: libc::c_int, acl_type: u32) -> *mut c_void;
            fn acl_get_entry(acl: *mut c_void, entry_id: libc::c_int, entry_p: *mut *mut c_void) -> libc::c_int;
            fn acl_init(count: libc::c_int) -> *mut c_void;
            fn acl_set_fd_np(fd: libc::c_int, acl: *mut c_void, acl_type: u32) -> libc::c_int;
            fn acl_free(obj_p: *mut c_void) -> libc::c_int;
        }

        pub(super) fn present(file: &impl AsRawFd) -> io::Result<bool> {
            // SAFETY: the descriptor is open.
            let acl = unsafe { acl_get_fd_np(file.as_raw_fd(), ACL_TYPE_EXTENDED) };
            if acl.is_null() {
                let error = io::Error::last_os_error();
                return if none(&error) { Ok(false) } else { Err(error) };
            }
            let mut entry = null_mut();
            // SAFETY: `acl` is the list acl_get_fd_np returned, freed right after.
            let any = unsafe { acl_get_entry(acl, ACL_FIRST_ENTRY, &mut entry) } == 0;
            unsafe { acl_free(acl) };
            Ok(any)
        }

        /// Whether the volume `folder` is on honors who owns what, which a volume mounted to ignore ownership doesn't.
        pub(super) fn ownership_honored(folder: &impl AsRawFd) -> io::Result<bool> {
            // SAFETY: an all-zero statfs is valid to fill.
            let mut volume: libc::statfs = unsafe { std::mem::zeroed() };
            // SAFETY: the descriptor is open and `volume` is valid to write.
            if unsafe { libc::fstatfs(folder.as_raw_fd(), &mut volume) } != 0 {
                return Err(io::Error::last_os_error());
            }
            Ok(volume.f_flags & (libc::MNT_IGNORE_OWNERSHIP as u32) == 0)
        }

        /// Gives `to` the list `from` has, or none when it has none.
        pub(super) fn copy(from: &impl AsRawFd, to: &impl AsRawFd) -> io::Result<()> {
            // SAFETY: the descriptor is open.
            let acl = unsafe { acl_get_fd_np(from.as_raw_fd(), ACL_TYPE_EXTENDED) };
            if acl.is_null() {
                let error = io::Error::last_os_error();
                return if none(&error) { strip(to) } else { Err(error) };
            }
            // SAFETY: the descriptor is open and `acl` is the list acl_get_fd_np returned, freed right after.
            let set = unsafe { acl_set_fd_np(to.as_raw_fd(), acl, ACL_TYPE_EXTENDED) };
            let error = io::Error::last_os_error();
            unsafe { acl_free(acl) };
            if set == 0 { Ok(()) } else { Err(error) }
        }

        pub(super) fn strip(file: &impl AsRawFd) -> io::Result<()> {
            if !present(file)? {
                return Ok(());
            }
            // SAFETY: acl_init makes an empty list, which is freed once it is set.
            let empty = unsafe { acl_init(0) };
            if empty.is_null() {
                return Err(io::Error::last_os_error());
            }
            // SAFETY: the descriptor is open and `empty` is a valid list.
            let set = unsafe { acl_set_fd_np(file.as_raw_fd(), empty, ACL_TYPE_EXTENDED) };
            let error = io::Error::last_os_error();
            unsafe { acl_free(empty) };
            if set == 0 { Ok(()) } else { Err(error) }
        }
    }
}

/// Staging on Windows: a new hidden file beside the file, opened without sharing, so no other process can open, change,
/// rename or remove it, gets the replaced file's access control list, is made an ordinary file again and is then renamed
/// over the name through its own handle, into the folder's handle. The file it replaces is opened as itself when it's
/// checked, and held open until the move is done: its access is read from that file, and the move is checked to have
/// taken the name from it.
#[cfg(windows)]
mod staged {
    use std::fs::File;
    use std::io::{self, Write};
    use std::mem::{offset_of, size_of};
    use std::os::windows::ffi::OsStrExt;
    use std::os::windows::io::AsRawHandle;
    use std::path::Path;
    use std::ptr::{addr_of_mut, copy_nonoverlapping, null, null_mut};

    use cap_std::fs::Dir;
    use napi::{Error, Result};
    use windows_sys::Wdk::Storage::FileSystem::{
        FileRenameInformation, FileRenameInformationEx, NtSetInformationFile, FILE_CREATE, FILE_NON_DIRECTORY_FILE, FILE_OPEN, FILE_RENAME_INFORMATION,
        FILE_RENAME_INFORMATION_0, FILE_RENAME_POSIX_SEMANTICS, FILE_RENAME_REPLACE_IF_EXISTS,
    };
    use windows_sys::Win32::Foundation::{
        LocalFree, HANDLE, NTSTATUS, STATUS_INVALID_INFO_CLASS, STATUS_INVALID_PARAMETER, STATUS_NOT_IMPLEMENTED, STATUS_NOT_SUPPORTED,
    };
    use windows_sys::Win32::Security::Authorization::{GetSecurityInfo, SetSecurityInfo, SE_FILE_OBJECT};
    use windows_sys::Win32::Security::{
        EqualSid, GetSecurityDescriptorControl, ACL, DACL_SECURITY_INFORMATION, OWNER_SECURITY_INFORMATION,
        PROTECTED_DACL_SECURITY_INFORMATION, PSECURITY_DESCRIPTOR, PSID, SE_DACL_PROTECTED, UNPROTECTED_DACL_SECURITY_INFORMATION,
    };
    use windows_sys::Win32::Storage::FileSystem::{
        FileBasicInfo, SetFileInformationByHandle, DELETE, FILE_ATTRIBUTE_ARCHIVE, FILE_ATTRIBUTE_HIDDEN, FILE_BASIC_INFO, FILE_GENERIC_WRITE,
        FILE_READ_ATTRIBUTES, READ_CONTROL, WRITE_DAC,
    };
    use windows_sys::Win32::System::IO::IO_STATUS_BLOCK;

    use super::nt::{self, SHARE_ALL};
    use super::{create_beside, failure, not_replaceable, reaches, Kind, NOT_WRITTEN};

    pub(super) fn replace(folder: &Dir, file: &Path, target: &Path, bytes: &[u8]) -> Result<()> {
        let mut replaced = match nt::open_child(folder, file, READ_CONTROL | FILE_READ_ATTRIBUTES, SHARE_ALL, FILE_OPEN, 0, 0) {
            Err(error) if error.kind() == io::ErrorKind::NotFound => None,
            Err(error) => return Err(failure(target, error)),
            Ok(found) => match nt::classify(&found).map_err(|error| failure(target, error))? {
                Kind::File => Some(found),
                kind => return Err(not_replaceable(kind, target)),
            },
        };
        let (_, mut staged) = create_beside(
            file,
            target,
            // Shared with no one while it's staged: a reader that opened it before it has the replaced file's access
            // control list would keep the access it was given.
            |name| nt::open_child(folder, name, FILE_GENERIC_WRITE | FILE_READ_ATTRIBUTES | DELETE | WRITE_DAC, 0, FILE_CREATE, FILE_NON_DIRECTORY_FILE, FILE_ATTRIBUTE_HIDDEN),
            |staged| reaches(folder, file, nt::identity(staged)?),
            |staged, _| {
                let _ = nt::delete(&staged);
            },
        )?;
        let moved = (|| -> io::Result<Option<u32>> {
            if let Some(replaced) = &replaced {
                copy_access_control(replaced, &staged)?;
            }
            staged.write_all(bytes)?;
            unhide(&staged)?;
            staged.sync_all()?;
            rename_over(&staged, folder, file, &mut replaced)
        })();
        let before = match moved {
            Ok(before) => before,
            Err(error) => {
                let _ = nt::delete(&staged);
                return Err(failure(target, error));
            }
        };
        match (&replaced, before) {
            (Some(replaced), Some(before)) if !took(replaced, before).map_err(|error| failure(target, error))? => Err(Error::from_reason(format!(
                "{}: it changed while it was replaced: the new file is in place, but the file it replaced isn't the one that was checked.",
                target.display()
            ))),
            _ => Ok(()),
        }
    }

    /// Gives `staged` the access control list of `replaced`, the file checked, inherited entries and protection included.
    /// One another user owns is refused, as on Linux and macOS: the new file is this user's, and a file's owner can change
    /// its list whatever the list says.
    fn copy_access_control(replaced: &File, staged: &File) -> io::Result<()> {
        let mut owner: PSID = null_mut();
        let mut dacl: *mut ACL = null_mut();
        let mut descriptor: PSECURITY_DESCRIPTOR = null_mut();
        // SAFETY: the handle is open with READ_CONTROL, and the out pointers are valid.
        let status = unsafe {
            GetSecurityInfo(
                replaced.as_raw_handle() as HANDLE,
                SE_FILE_OBJECT,
                OWNER_SECURITY_INFORMATION | DACL_SECURITY_INFORMATION,
                &mut owner,
                null_mut(),
                &mut dacl,
                null_mut(),
                &mut descriptor,
            )
        };
        if status != 0 {
            return Err(io::Error::from_raw_os_error(status as i32));
        }
        let mut control = 0u16;
        let mut revision = 0u32;
        // SAFETY: `descriptor` is the one GetSecurityInfo returned, and the out pointers are valid.
        let read = unsafe { GetSecurityDescriptorControl(descriptor, &mut control, &mut revision) } != 0;
        let copied = if !read {
            Err(io::Error::last_os_error())
        } else if let Err(error) = owned_alike(owner, staged) {
            Err(error)
        } else {
            let protection = if control & SE_DACL_PROTECTED != 0 { PROTECTED_DACL_SECURITY_INFORMATION } else { UNPROTECTED_DACL_SECURITY_INFORMATION };
            // SAFETY: the handle is open with WRITE_DAC, and `dacl` points into `descriptor`, which is freed only afterwards.
            let status = unsafe { SetSecurityInfo(staged.as_raw_handle() as HANDLE, SE_FILE_OBJECT, DACL_SECURITY_INFORMATION | protection, null_mut(), null_mut(), dacl, null()) };
            if status == 0 { Ok(()) } else { Err(io::Error::from_raw_os_error(status as i32)) }
        };
        // SAFETY: `descriptor` was allocated by GetSecurityInfo with LocalAlloc.
        unsafe { LocalFree(descriptor as _) };
        copied
    }

    /// Refuses unless `staged` has `owner`, the owner of the file it replaces.
    fn owned_alike(owner: PSID, staged: &File) -> io::Result<()> {
        let mut mine: PSID = null_mut();
        let mut descriptor: PSECURITY_DESCRIPTOR = null_mut();
        // SAFETY: the handle is open with READ_CONTROL, part of FILE_GENERIC_WRITE, and the out pointers are valid.
        let status = unsafe {
            GetSecurityInfo(staged.as_raw_handle() as HANDLE, SE_FILE_OBJECT, OWNER_SECURITY_INFORMATION, &mut mine, null_mut(), null_mut(), null_mut(), &mut descriptor)
        };
        if status != 0 {
            return Err(io::Error::from_raw_os_error(status as i32));
        }
        // A volume that keeps no owners, such as FAT, gives none for either file, and EqualSid reads both, so it's asked only
        // when both have one.
        let alike = if owner.is_null() || mine.is_null() {
            owner.is_null() && mine.is_null()
        } else {
            // SAFETY: `owner` points into the replaced file's descriptor and `mine` into this one, both freed only afterwards.
            unsafe { EqualSid(owner, mine) != 0 }
        };
        // SAFETY: `descriptor` was allocated by GetSecurityInfo with LocalAlloc.
        unsafe { LocalFree(descriptor as _) };
        if alike { Ok(()) } else { Err(io::Error::other(format!("another user owns it, and a replace can't keep that, so {NOT_WRITTEN}"))) }
    }

    /// Gives `staged`, made hidden while it's staged, the attributes of an ordinary new file, so the file it becomes isn't
    /// hidden.
    fn unhide(staged: &File) -> io::Result<()> {
        // Times of 0 leave them as they are.
        let info = FILE_BASIC_INFO { CreationTime: 0, LastAccessTime: 0, LastWriteTime: 0, ChangeTime: 0, FileAttributes: FILE_ATTRIBUTE_ARCHIVE };
        // SAFETY: the handle is open with FILE_WRITE_ATTRIBUTES, and `info` is valid for its size.
        let set = unsafe {
            SetFileInformationByHandle(staged.as_raw_handle() as HANDLE, FileBasicInfo, (&raw const info).cast(), size_of::<FILE_BASIC_INFO>() as u32)
        };
        if set != 0 { Ok(()) } else { Err(io::Error::last_os_error()) }
    }

    /// Whether `status` says the system, or the volume, has no such rename.
    fn unsupported(status: NTSTATUS) -> bool {
        [STATUS_INVALID_INFO_CLASS, STATUS_INVALID_PARAMETER, STATUS_NOT_IMPLEMENTED, STATUS_NOT_SUPPORTED].contains(&status)
    }

    /// Renames `staged` to `file` in `folder`, through `staged`'s own handle and `folder`'s: over the file there when one
    /// was `replaced`, and only to a name nothing holds otherwise, so a file put at a name that was free is never replaced.
    /// Returns how many names the replaced file had just before, for [`took`] to check it lost one, or nothing when that
    /// can't be checked: where the system or the volume has no POSIX rename, the older rename can't replace a file another
    /// handle holds open, so the replaced file is let go first.
    pub(super) fn rename_over(staged: &File, folder: &Dir, file: &Path, replaced: &mut Option<File>) -> io::Result<Option<u32>> {
        let replace = replaced.is_some();
        let before = replaced.as_ref().map(nt::links).transpose()?.map(|(links, _)| links);
        let wide: Vec<u16> = file.as_os_str().encode_wide().collect();
        let name_bytes = wide.len() * 2;
        let total = (offset_of!(FILE_RENAME_INFORMATION, FileName) + name_bytes).max(size_of::<FILE_RENAME_INFORMATION>());
        let mut backing = vec![0usize; total.div_ceil(size_of::<usize>())];
        let info = backing.as_mut_ptr().cast::<FILE_RENAME_INFORMATION>();
        // SAFETY: `backing` is zeroed, aligned for the structure and long enough for it and the name. A name of one part
        // with the folder's handle as its root names the file in that folder.
        unsafe {
            (*info).Anonymous = FILE_RENAME_INFORMATION_0 { Flags: (if replace { FILE_RENAME_REPLACE_IF_EXISTS } else { 0 }) | FILE_RENAME_POSIX_SEMANTICS };
            (*info).RootDirectory = folder.as_raw_handle() as HANDLE;
            (*info).FileNameLength = name_bytes as u32;
            copy_nonoverlapping(wide.as_ptr(), addr_of_mut!((*info).FileName).cast::<u16>(), wide.len());
        }
        let handle = staged.as_raw_handle() as HANDLE;
        // SAFETY: an all-zero IO_STATUS_BLOCK is valid, the handle is open with DELETE, and `info` is valid for `total` bytes.
        let mut status_block: IO_STATUS_BLOCK = unsafe { std::mem::zeroed() };
        let status = unsafe { NtSetInformationFile(handle, &mut status_block, info.cast(), total as u32, FileRenameInformationEx) };
        if !unsupported(status) {
            return if status < 0 { Err(io::Error::other(format!("the rename failed (NTSTATUS 0x{:08X})", status as u32))) } else { Ok(before) };
        }
        *replaced = None;
        // SAFETY: as above, with the older structure's flag in place of the flags.
        let status = unsafe {
            (*info).Anonymous = FILE_RENAME_INFORMATION_0 { ReplaceIfExists: u8::from(replace) };
            NtSetInformationFile(handle, &mut status_block, info.cast(), total as u32, FileRenameInformation)
        };
        if status < 0 {
            return Err(io::Error::other(format!("the rename failed (NTSTATUS 0x{:08X})", status as u32)));
        }
        Ok(None)
    }

    /// Whether a move took the name from `replaced`, which had `before` names just before it: the file lost a name, or
    /// lost its last and is to be deleted once its last handle closes.
    pub(super) fn took(replaced: &File, before: u32) -> io::Result<bool> {
        let (after, pending) = nt::links(replaced)?;
        Ok(pending || after < before)
    }
}

/// Edits the regular file `parts` names below bound folder `folder` through one handle: `change` gets its text and
/// returns the new text, or nothing to leave it. A file that can't be written still reads, and is refused only when the
/// edit changes it.
#[napi(js_name = "containedEdit")]
pub fn contained_edit(folder: u32, parts: Vec<String>, change: Function<'_, String, Option<String>>) -> Result<ContainedEdit> {
    let (root, path) = bound(folder)?;
    let (walk, file, target) = walk_to(&root, &path, &parts, false)?;
    let (mut opened, refused) = open_to_edit(&walk, file, &target)?;
    if !opened.metadata().map_err(|error| failure(&target, error))?.is_file() {
        return Err(Error::from_reason(format!("{} isn't a file, so nothing was written to it.", target.display())));
    }
    let mut bytes = Vec::new();
    opened.read_to_end(&mut bytes).map_err(|error| failure(&target, error))?;
    let text = String::from_utf8(bytes).map_err(|_| Error::from_reason(format!("{} isn't UTF-8 text, so nothing was written to it.", target.display())))?;
    let edited = change.call(text.clone())?;
    match edited.as_deref() {
        Some(changed) if changed != text => {
            if refused.is_some() {
                return Ok(ContainedEdit { text: edited, refused });
            }
            opened.set_len(0).map_err(|error| failure(&target, error))?;
            opened.seek(SeekFrom::Start(0)).map_err(|error| failure(&target, error))?;
            opened.write_all(changed.as_bytes()).map_err(|error| failure(&target, error))?;
            Ok(ContainedEdit { text: edited, refused: None })
        }
        _ => Ok(ContainedEdit { text: edited, refused: None }),
    }
}

#[cfg(test)]
mod tests {
    use std::path::Path;
    use std::sync::atomic::Ordering;

    use cap_fs_ext::MetadataExt;
    use cap_std::ambient_authority;
    use cap_std::fs::Dir;
    use pdd_kit_natives_kernel::contained::is_one_name;
    use tempfile::tempdir;

    use super::{may_name, reaches, staged, staging_name, temp_name, TEMP};

    const PIDS: [u32; 4] = [0, 1, 0x0024_c101, u32::MAX];
    const COUNTS: [u32; 5] = [0, 1, 7, 0xff_ffff, u32::MAX];

    #[test]
    fn a_staging_name_is_hidden_with_a_fixed_length_elsewhere() {
        for pid in PIDS {
            for count in COUNTS {
                let name = staging_name(pid, count, false);
                assert_eq!(name.len(), 26, "{name:?}");
                assert!(name.starts_with(".pdd.") && name.ends_with(".tmp"), "{name:?}");
                assert!(is_one_name(&name, false), "{name:?}");
            }
        }
        assert_ne!(staging_name(7, 1, false), staging_name(7, 2, false));
    }

    #[test]
    fn a_staging_name_on_windows_is_a_valid_8_3_name_with_no_tilde() {
        for pid in PIDS {
            for count in COUNTS {
                let name = staging_name(pid, count, true);
                let (base, extension) = name.split_once('.').unwrap();
                assert_eq!((base.len(), extension), (8, "PDD"), "{name:?}");
                assert!(base.starts_with("PD") && base.bytes().all(|byte| byte.is_ascii_digit() || byte.is_ascii_uppercase()), "{name:?}");
                assert!(!name.contains('~') && is_one_name(&name, true), "{name:?}");
            }
        }
        let mut seen = std::collections::BTreeSet::new();
        for count in 0..4096 {
            assert!(seen.insert(staging_name(0x0024_c101, count, true)), "a process's names repeat within 4096");
        }
    }

    /// Every character of the staging names on both systems, checked against every code point: none but itself, and its
    /// ASCII other case, lower- or upper-cases to it, so case folding can't make another name equal a staging name.
    #[test]
    fn no_other_character_case_maps_to_one_in_a_staging_name() {
        let used: std::collections::BTreeSet<char> = PIDS
            .iter()
            .flat_map(|&pid| COUNTS.iter().flat_map(move |&count| [staging_name(pid, count, false), staging_name(pid, count, true)]))
            .flat_map(|name| name.chars().collect::<Vec<_>>())
            .chain("0123456789abcdefABCDEF".chars())
            .collect();
        for code in 0..=0x10_ffff_u32 {
            let Some(other) = char::from_u32(code) else { continue };
            if other.is_ascii() {
                continue;
            }
            for mapped in [other.to_lowercase().collect::<Vec<_>>(), other.to_uppercase().collect::<Vec<_>>()] {
                if let [one] = mapped[..] {
                    assert!(!used.contains(&one) && !used.contains(&one.to_ascii_lowercase()), "{other:?} case-maps to {one:?}");
                }
            }
        }
    }

    #[test]
    fn a_folder_may_take_a_name_for_a_staging_name_only_when_it_matches_without_case_or_ignorable_characters() {
        for windows in [false, true] {
            let name = staging_name(0x0024_c101, 7, windows);
            let spaced = format!("{}\u{200B}{}\u{FEFF}", &name[..3], &name[3..]);
            for same in [name.clone(), name.to_uppercase(), name.to_lowercase(), spaced] {
                assert!(may_name(&same, &name), "{same:?} may be {name:?}");
            }
            for other in ["cap.png".to_string(), staging_name(0x0024_c101, 8, windows), format!("{name}x"), name[1..].to_string()] {
                assert!(!may_name(&other, &name), "{other:?} isn't {name:?}");
            }
        }
    }

    #[test]
    fn a_name_reaches_what_it_opens_and_nothing_else() {
        let dir = tempdir().unwrap();
        let folder = Dir::open_ambient_dir(dir.path(), ambient_authority()).unwrap();
        folder.write("one", b"1").unwrap();
        folder.write("two", b"2").unwrap();
        let one = folder.open("one").unwrap().metadata().unwrap();
        let one = (one.dev(), one.ino());
        assert!(reaches(&folder, Path::new("one"), one).unwrap());
        assert!(!reaches(&folder, Path::new("two"), one).unwrap());
        assert!(!reaches(&folder, Path::new("three"), one).unwrap());
    }

    #[test]
    fn a_file_named_as_the_next_staging_name_is_replaced_and_nothing_is_left_staged() {
        let dir = tempdir().unwrap();
        let folder = Dir::open_ambient_dir(dir.path(), ambient_authority()).unwrap();
        let next = temp_name(TEMP.load(Ordering::Relaxed));
        staged::replace(&folder, Path::new(&next), Path::new(&next), b"new").unwrap();
        assert_eq!(folder.read(&next).unwrap(), b"new");
        assert_eq!(folder.entries().unwrap().count(), 1, "nothing staged is left");
    }

    /// A file checked and held open, moved away and swapped for another before the move: the move replaces the other,
    /// and the check after it sees that the checked file kept its name. With no swap, it sees the checked file lose it.
    #[cfg(windows)]
    #[test]
    fn a_move_over_a_file_swapped_in_after_the_check_is_seen_and_one_over_the_checked_file_is_not() {
        use std::io::Write;

        use windows_sys::Wdk::Storage::FileSystem::{FILE_CREATE, FILE_NON_DIRECTORY_FILE, FILE_OPEN};
        use windows_sys::Win32::Storage::FileSystem::{DELETE, FILE_GENERIC_WRITE, FILE_READ_ATTRIBUTES, READ_CONTROL};

        use super::nt::{self, SHARE_ALL};

        let dir = tempdir().unwrap();
        let folder = Dir::open_ambient_dir(dir.path(), ambient_authority()).unwrap();
        let file = Path::new("file");
        let move_new = |name: &str, replaced: &mut Option<std::fs::File>| {
            let mut staged = nt::open_child(&folder, Path::new(name), FILE_GENERIC_WRITE | FILE_READ_ATTRIBUTES | DELETE, 0, FILE_CREATE, FILE_NON_DIRECTORY_FILE, 0).unwrap();
            staged.write_all(b"new").unwrap();
            let before = staged::rename_over(&staged, &folder, file, replaced).unwrap().expect("a POSIX rename");
            staged::took(replaced.as_ref().unwrap(), before).unwrap()
        };
        let check = || Some(nt::open_child(&folder, file, READ_CONTROL | FILE_READ_ATTRIBUTES, SHARE_ALL, FILE_OPEN, 0, 0).unwrap());

        folder.write(file, b"checked").unwrap();
        let mut checked = check();
        folder.rename(file, &folder, "aside").unwrap();
        folder.write(file, b"swapped").unwrap();
        assert!(!move_new("one", &mut checked), "the move replaced the file swapped in");
        assert_eq!(folder.read(file).unwrap(), b"new");
        assert_eq!(folder.read("aside").unwrap(), b"checked");

        let mut checked = check();
        assert!(move_new("two", &mut checked), "the move replaced the file checked");
        assert_eq!(folder.read(file).unwrap(), b"new");
    }
}
