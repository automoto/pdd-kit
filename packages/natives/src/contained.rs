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

use std::collections::BTreeMap;
use std::io::{self, Read, Seek, SeekFrom, Write};
use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicU32, Ordering};
use std::sync::{Mutex, PoisonError};

use cap_fs_ext::{DirExt, FollowSymlinks, OpenOptionsFollowExt};
use cap_std::ambient_authority;
use cap_std::fs::{Dir, File, OpenOptions};
#[cfg(unix)]
use cap_std::fs::OpenOptionsExt;
use napi::bindgen_prelude::Function;
use napi::{Error, Result};
use napi_derive::napi;
use pdd_kit_natives_kernel::contained::first_not_one_name;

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

    /// Opens the folder `part`, one name, inside the walk's last folder, without following a link there.
    fn enter(&mut self, part: &Path, create: bool, target: &Path) -> Result<()> {
        if create {
            if let Err(error) = self.last().create_dir(part) {
                if error.kind() != io::ErrorKind::AlreadyExists {
                    return Err(failure(&self.at.join(part), error));
                }
            }
        }
        match self.last().open_dir_nofollow(part) {
            Ok(folder) => {
                self.folders.push(folder);
                self.at.push(part);
                Ok(())
            }
            Err(error) => Err(self.refusal(part, target, error)),
        }
    }

    /// Why `part` in the last folder couldn't be opened: a link on the way to `target`, or the system's own error.
    fn refusal(&self, part: &Path, target: &Path, error: io::Error) -> Error {
        self.refusal_saying(part, target, error, "nothing was written to it")
    }

    /// [`Walk::refusal`], with `outcome` saying what didn't happen.
    fn refusal_saying(&self, part: &Path, target: &Path, error: io::Error, outcome: &str) -> Error {
        let at = self.at.join(part);
        if self.last().symlink_metadata(part).is_ok_and(|found| found.file_type().is_symlink()) {
            link_refusal(target, &at, outcome)
        } else {
            failure(&at, error)
        }
    }
}

fn link_refusal(target: &Path, link: &Path, outcome: &str) -> Error {
    Error::from_reason(format!("{} is reached through the symbolic link {}, so {outcome}.", target.display(), link.display()))
}

fn failure(path: &Path, error: io::Error) -> Error {
    Error::from_reason(format!("{}: {error}", path.display()))
}

/// The system's error code for a file that can't be written, as Node names it, or none for any other error.
fn write_refused(error: &io::Error) -> Option<&'static str> {
    match error.kind() {
        io::ErrorKind::ReadOnlyFilesystem => Some("EROFS"),
        io::ErrorKind::PermissionDenied if cfg!(windows) || error.raw_os_error() == Some(1) => Some("EPERM"),
        io::ErrorKind::PermissionDenied => Some("EACCES"),
        _ => None,
    }
}

/// Opens the file to edit it, or only to read it when the system refuses the write, with that refusal.
fn open_to_edit(walk: &Walk<'_>, file: &Path, target: &Path) -> Result<(File, Option<WriteRefusal>)> {
    let mut options = OpenOptions::new();
    options.read(true).write(true).follow(FollowSymlinks::No);
    match walk.last().open_with(file, &options) {
        Ok(opened) => Ok((opened, None)),
        Err(error) => {
            let Some(code) = write_refused(&error) else { return Err(walk.refusal(file, target, error)) };
            let refused = WriteRefusal { code: code.to_owned(), message: format!("{}: {error}", target.display()) };
            options.write(false);
            let opened = walk.last().open_with(file, &options).map_err(|error| walk.refusal(file, target, error))?;
            Ok((opened, Some(refused)))
        }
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
    let (file, folders) = parts.split_last().ok_or_else(|| Error::from_reason("no file was named"))?;
    if let Some(at) = first_not_one_name(parts, cfg!(windows)) {
        return Err(Error::from_reason(format!("\"{}\" isn't one name in a folder", parts[at])));
    }
    let target = parts.iter().fold(path.to_path_buf(), |path, part| path.join(part));
    let mut walk = Walk { root, folders: Vec::new(), at: path.to_path_buf() };
    for part in folders {
        walk.enter(Path::new(part), create, &target)?;
    }
    Ok((walk, Path::new(file), target))
}

/// What a lookup says when it doesn't read through a link.
const NOT_READ: &str = "nothing was read from it";

/// The walk to `parts` for a lookup: the folders before the last, entered without making any, or nothing when one of them
/// isn't there, or names a file where a folder would be. A link on the way is refused, as a write refuses it.
fn walk_existing<'r, 'p>(root: &'r Dir, path: &Path, parts: &'p [String]) -> Result<Option<(Walk<'r>, &'p Path, PathBuf)>> {
    let (file, folders) = parts.split_last().ok_or_else(|| Error::from_reason("no file was named"))?;
    if let Some(at) = first_not_one_name(parts, cfg!(windows)) {
        return Err(Error::from_reason(format!("\"{}\" isn't one name in a folder", parts[at])));
    }
    let target = parts.iter().fold(path.to_path_buf(), |path, part| path.join(part));
    let mut walk = Walk { root, folders: Vec::new(), at: path.to_path_buf() };
    for part in folders {
        let part = Path::new(part);
        match walk.last().open_dir_nofollow(part) {
            Ok(folder) => {
                walk.folders.push(folder);
                walk.at.push(part);
            }
            Err(error) => match walk.last().symlink_metadata(part) {
                Err(found) if found.kind() == io::ErrorKind::NotFound => return Ok(None),
                Ok(found) if found.file_type().is_symlink() => return Err(link_refusal(&target, &walk.at.join(part), NOT_READ)),
                Ok(found) if !found.is_dir() => return Ok(None),
                _ => return Err(failure(&walk.at.join(part), error)),
            },
        }
    }
    Ok(Some((walk, Path::new(file), target)))
}

/// What is at `parts` below bound folder `folder`, looked up through the same handles a write walks: `missing` when it, or
/// a folder on the way, isn't there, else `file`, `folder` or `other`. A link on the way, or at the name itself, is
/// refused, so what a decision sees is what a write below the same folder would reach.
#[napi(js_name = "containedKind")]
pub fn contained_kind(folder: u32, parts: Vec<String>) -> Result<String> {
    let (root, path) = bound(folder)?;
    let Some((walk, file, target)) = walk_existing(&root, &path, &parts)? else { return Ok("missing".to_owned()) };
    let kind = match walk.last().symlink_metadata(file) {
        Err(error) if error.kind() == io::ErrorKind::NotFound => "missing",
        Err(error) => return Err(failure(&target, error)),
        Ok(found) if found.file_type().is_symlink() => return Err(link_refusal(&target, &target, NOT_READ)),
        Ok(found) if found.is_dir() => "folder",
        Ok(found) if found.is_file() => "file",
        Ok(_) => "other",
    };
    Ok(kind.to_owned())
}

/// The UTF-8 text of the regular file `parts` names below bound folder `folder`, read through the same handles a write
/// walks, or nothing when it, or a folder on the way, isn't there. A link on the way, or at the file, is refused.
#[napi(js_name = "containedRead")]
pub fn contained_read(folder: u32, parts: Vec<String>) -> Result<Option<String>> {
    let (root, path) = bound(folder)?;
    let Some((walk, file, target)) = walk_existing(&root, &path, &parts)? else { return Ok(None) };
    match walk.last().symlink_metadata(file) {
        Err(error) if error.kind() == io::ErrorKind::NotFound => return Ok(None),
        Err(error) => return Err(failure(&target, error)),
        Ok(found) if found.file_type().is_symlink() => return Err(link_refusal(&target, &target, NOT_READ)),
        Ok(found) if !found.is_file() => return Err(Error::from_reason(format!("{} isn't a file, so {NOT_READ}.", target.display()))),
        Ok(_) => {}
    }
    let mut options = OpenOptions::new();
    options.read(true).follow(FollowSymlinks::No);
    // A file swapped for a pipe after the check above must not hold the read open: on Unix the open doesn't wait.
    #[cfg(unix)]
    options.custom_flags(libc::O_NONBLOCK);
    let mut opened = match walk.last().open_with(file, &options) {
        Ok(opened) => opened,
        Err(error) if error.kind() == io::ErrorKind::NotFound => return Ok(None),
        Err(error) => return Err(walk.refusal_saying(file, &target, error, NOT_READ)),
    };
    if !opened.metadata().map_err(|error| failure(&target, error))?.is_file() {
        return Err(Error::from_reason(format!("{} isn't a file, so {NOT_READ}.", target.display())));
    }
    let mut bytes = Vec::new();
    opened.read_to_end(&mut bytes).map_err(|error| failure(&target, error))?;
    String::from_utf8(bytes).map(Some).map_err(|_| Error::from_reason(format!("{} isn't UTF-8 text.", target.display())))
}

/// Binds the folder at `from`, following a link the person made to it, if any, this once, and returns the number the
/// writes below it name it by.
#[napi(js_name = "containedOpen")]
pub fn contained_open(from: String) -> Result<u32> {
    let root = Dir::open_ambient_dir(&from, ambient_authority()).map_err(|error| failure(Path::new(&from), error))?;
    let folder = NEXT.fetch_add(1, Ordering::Relaxed);
    BOUND.lock().unwrap_or_else(PoisonError::into_inner).insert(folder, Bound { root, path: PathBuf::from(from) });
    Ok(folder)
}

/// Lets bound folder `folder` go; a write below it after this fails.
#[napi(js_name = "containedClose")]
pub fn contained_close(folder: u32) {
    BOUND.lock().unwrap_or_else(PoisonError::into_inner).remove(&folder);
}

/// Creates the file `parts` names below bound folder `folder`, with every missing folder on the way, and writes `text`
/// to it, unless something is already there under its name, even a link: false then. A folder on the way that is a link
/// is refused.
#[napi(js_name = "containedWriteNew")]
pub fn contained_write_new(folder: u32, parts: Vec<String>, text: String) -> Result<bool> {
    let (root, path) = bound(folder)?;
    let (walk, file, target) = walk_to(&root, &path, &parts, true)?;
    let mut options = OpenOptions::new();
    options.write(true).create_new(true).follow(FollowSymlinks::No);
    let mut created = match walk.last().open_with(file, &options) {
        Ok(created) => created,
        Err(error) if error.kind() == io::ErrorKind::AlreadyExists => return Ok(false),
        Err(error) => return Err(walk.refusal(file, &target, error)),
    };
    created.write_all(text.as_bytes()).map_err(|error| failure(&target, error))?;
    Ok(true)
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
