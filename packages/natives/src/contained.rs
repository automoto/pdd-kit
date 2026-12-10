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

use cap_fs_ext::{DirExt, FollowSymlinks, MetadataExt, OpenOptionsFollowExt};
use cap_std::ambient_authority;
use cap_std::fs::{Dir, File, Metadata, OpenOptions};
#[cfg(unix)]
use cap_std::fs::OpenOptionsExt;
use napi::bindgen_prelude::{Buffer, Function};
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
        self.refusal_saying(part, target, error, NOT_WRITTEN)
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

/// What a write says when it doesn't write through a link.
const NOT_WRITTEN: &str = "nothing was written to it";

/// What a lookup says when it doesn't read through a link.
const NOT_READ: &str = "nothing was read from it";

/// The walk to `parts` for a lookup: the folders before the last, entered without making any, or nothing when one of them
/// isn't there, or names a file where a folder would be. Every part is one name in a folder, by [`first_not_one_name`] under
/// the rules of the system this runs on, or the lookup is refused before it opens anything; a link on the way is refused,
/// as a write refuses it.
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
/// walks, or nothing when it, or a folder on the way, isn't there. A link on the way, or at the file, is refused, and so
/// is anything but a regular file.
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

/// Whether `file`'s name in `folder` reaches `staged`, what a replace just staged beside it under another name: as a
/// folder that compares names without case, or gives a file a short alias, can take one name for another. The folder
/// decides, by which entry the name opens.
fn reaches(folder: &Dir, file: &Path, staged: &Metadata) -> io::Result<bool> {
    match folder.symlink_metadata(file) {
        Err(error) if error.kind() == io::ErrorKind::NotFound => Ok(false),
        Err(error) => Err(error),
        Ok(found) => Ok(found.dev() == staged.dev() && found.ino() == staged.ino()),
    }
}

static TEMP: AtomicU32 = AtomicU32::new(0);

/// Stages something new beside `file` in `folder` under a fresh [`temp_name`]: `create` makes it, and its name is
/// returned with it. A name a folder [`may_name`] for `file`'s is passed over before anything is made, so with the case
/// folding and 8.3 aliases [`staging_name`] rules out, nothing is staged at `file`'s name and only the move puts the new
/// file there. For any other rule a file system may have, what's made is checked too, before anything is written to it:
/// `metadata` reads it, and when `file`'s own name [`reaches`] it, `remove` removes it while it's still empty, and the
/// next name is tried. `target` is the file it's staged for, which a failure names.
fn create_beside<T>(
    folder: &Dir,
    file: &Path,
    target: &Path,
    create: impl Fn(&Path) -> io::Result<T>,
    metadata: impl Fn(&T) -> io::Result<Metadata>,
    remove: impl Fn(&Path),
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
        let reached = metadata(&created).and_then(|staged| reaches(folder, file, &staged));
        if let Ok(false) = reached {
            return Ok((name, created));
        }
        drop(created);
        remove(&name);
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
#[napi(js_name = "containedReplace")]
pub fn contained_replace(folder: u32, parts: Vec<String>, bytes: Buffer) -> Result<()> {
    let (root, path) = bound(folder)?;
    let (walk, file, target) = walk_to(&root, &path, &parts, true)?;
    let replaced = match walk.last().symlink_metadata(file) {
        Err(error) if error.kind() == io::ErrorKind::NotFound => None,
        Err(error) => return Err(failure(&target, error)),
        Ok(found) if found.file_type().is_symlink() => return Err(link_refusal(&target, &target, NOT_WRITTEN)),
        Ok(found) if !found.is_file() => return Err(Error::from_reason(format!("{} isn't a file, so {NOT_WRITTEN}.", target.display()))),
        Ok(found) => Some(found),
    };
    staged::replace(walk.last(), file, &target, replaced.as_ref(), &bytes)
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

    use super::{create_beside, failure, NOT_WRITTEN};

    pub(super) fn replace(folder: &Dir, file: &Path, target: &Path, replaced: Option<&Metadata>, bytes: &[u8]) -> Result<()> {
        let mut builder = DirBuilder::new();
        builder.mode(0o700);
        // Opened to read, not as a path only, so its access control list can be read and cleared through it.
        let mut options = OpenOptions::new();
        options.read(true).follow(FollowSymlinks::No).custom_flags(libc::O_DIRECTORY);
        let (name, opened) = create_beside(
            folder,
            file,
            target,
            |name| {
                folder.create_dir_with(name, &builder)?;
                folder.open_with(name, &options).inspect_err(|_| {
                    let _ = folder.remove_dir(name);
                })
            },
            File::metadata,
            |name| {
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
            let moved = stage_and_move(&staging, folder, file, replaced, bytes);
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

/// Staging on Windows: a new hidden file beside the file, opened without sharing write or delete access, so no other
/// process can change, rename or remove it, gets the replaced file's access control list, is made an ordinary file again
/// and is then renamed over the name through its own handle.
#[cfg(windows)]
mod staged {
    use std::io::{self, Write};
    use std::mem::{offset_of, size_of};
    use std::os::windows::ffi::OsStrExt;
    use std::os::windows::io::AsRawHandle;
    use std::path::Path;
    use std::ptr::{addr_of_mut, copy_nonoverlapping, null, null_mut};

    use cap_fs_ext::{FollowSymlinks, MetadataExt, OpenOptionsFollowExt};
    use cap_std::fs::{Dir, File, Metadata, OpenOptions, OpenOptionsExt};
    use napi::Result;
    use windows_sys::Wdk::Storage::FileSystem::{
        FileRenameInformation, FileRenameInformationEx, NtSetInformationFile, FILE_RENAME_INFORMATION, FILE_RENAME_INFORMATION_0,
        FILE_RENAME_POSIX_SEMANTICS, FILE_RENAME_REPLACE_IF_EXISTS,
    };
    use windows_sys::Win32::Foundation::{LocalFree, HANDLE};
    use windows_sys::Win32::Security::Authorization::{GetSecurityInfo, SetSecurityInfo, SE_FILE_OBJECT};
    use windows_sys::Win32::Security::{
        EqualSid, GetSecurityDescriptorControl, ACL, DACL_SECURITY_INFORMATION, OWNER_SECURITY_INFORMATION,
        PROTECTED_DACL_SECURITY_INFORMATION, PSECURITY_DESCRIPTOR, PSID, SE_DACL_PROTECTED, UNPROTECTED_DACL_SECURITY_INFORMATION,
    };
    use windows_sys::Win32::Storage::FileSystem::{
        FileBasicInfo, SetFileInformationByHandle, DELETE, FILE_ATTRIBUTE_ARCHIVE, FILE_ATTRIBUTE_HIDDEN, FILE_BASIC_INFO,
        FILE_GENERIC_WRITE, FILE_SHARE_DELETE, FILE_SHARE_READ, FILE_SHARE_WRITE, READ_CONTROL, WRITE_DAC,
    };
    use windows_sys::Win32::System::IO::IO_STATUS_BLOCK;

    use super::{create_beside, failure, NOT_WRITTEN};

    pub(super) fn replace(folder: &Dir, file: &Path, target: &Path, replaced: Option<&Metadata>, bytes: &[u8]) -> Result<()> {
        let mut options = OpenOptions::new();
        options
            .write(true)
            .create_new(true)
            .follow(FollowSymlinks::No)
            .access_mode(FILE_GENERIC_WRITE | DELETE | WRITE_DAC)
            // Shared with no one while it's staged: a reader that opened it before it has the replaced file's access
            // control list would keep the access it was given.
            .share_mode(0)
            .attributes(FILE_ATTRIBUTE_HIDDEN);
        let (name, mut staged) = create_beside(folder, file, target, |name| folder.open_with(name, &options), File::metadata, |name| {
            let _ = folder.remove_file(name);
        })?;
        let moved = (|| -> io::Result<()> {
            if let Some(replaced) = replaced {
                copy_access_control(folder, file, replaced, &staged)?;
            }
            staged.write_all(bytes)?;
            unhide(&staged)?;
            staged.sync_all()?;
            rename_over(&staged, file)
        })();
        if let Err(error) = moved {
            drop(staged);
            let _ = folder.remove_file(&name);
            return Err(failure(target, error));
        }
        Ok(())
    }

    /// Gives `staged` the access control list of `replaced`, the regular file `file` in `folder`, inherited entries and
    /// protection included, read through one handle that is checked to be that same file. One another user owns is
    /// refused, as on Linux and macOS: the new file is this user's, and a file's owner can change its list whatever the
    /// list says.
    fn copy_access_control(folder: &Dir, file: &Path, replaced: &Metadata, staged: &File) -> io::Result<()> {
        let mut options = OpenOptions::new();
        options
            .read(true)
            .follow(FollowSymlinks::No)
            .access_mode(READ_CONTROL)
            .share_mode(FILE_SHARE_READ | FILE_SHARE_WRITE | FILE_SHARE_DELETE);
        let old = folder.open_with(file, &options)?;
        let found = old.metadata()?;
        if !found.is_file() {
            return Err(io::Error::other("it changed to something that isn't a file"));
        }
        if found.dev() != replaced.dev() || found.ino() != replaced.ino() {
            return Err(io::Error::other(format!("it changed while it was replaced, so {NOT_WRITTEN}")));
        }
        let mut owner: PSID = null_mut();
        let mut dacl: *mut ACL = null_mut();
        let mut descriptor: PSECURITY_DESCRIPTOR = null_mut();
        // SAFETY: the handle is open for the call, and the out pointers are valid.
        let status = unsafe {
            GetSecurityInfo(
                old.as_raw_handle() as HANDLE,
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

    /// Renames `staged` to `file` in the folder it is in, replacing what is there, through `staged`'s own handle.
    fn rename_over(staged: &File, file: &Path) -> io::Result<()> {
        let wide: Vec<u16> = file.as_os_str().encode_wide().collect();
        let name_bytes = wide.len() * 2;
        let total = (offset_of!(FILE_RENAME_INFORMATION, FileName) + name_bytes).max(size_of::<FILE_RENAME_INFORMATION>());
        let mut backing = vec![0usize; total.div_ceil(size_of::<usize>())];
        let info = backing.as_mut_ptr().cast::<FILE_RENAME_INFORMATION>();
        // SAFETY: `backing` is zeroed, aligned for the structure and long enough for it and the name. A null root
        // directory with a name of one part renames the file in the folder it is in.
        unsafe {
            (*info).Anonymous = FILE_RENAME_INFORMATION_0 { Flags: FILE_RENAME_REPLACE_IF_EXISTS | FILE_RENAME_POSIX_SEMANTICS };
            (*info).RootDirectory = null_mut();
            (*info).FileNameLength = name_bytes as u32;
            copy_nonoverlapping(wide.as_ptr(), addr_of_mut!((*info).FileName).cast::<u16>(), wide.len());
        }
        let handle = staged.as_raw_handle() as HANDLE;
        // SAFETY: an all-zero IO_STATUS_BLOCK is valid, the handle is open with DELETE, and `info` is valid for `total` bytes.
        let mut status_block: IO_STATUS_BLOCK = unsafe { std::mem::zeroed() };
        let mut status = unsafe { NtSetInformationFile(handle, &mut status_block, info.cast(), total as u32, FileRenameInformationEx) };
        if status < 0 {
            // Before Windows 10 1709, only the older rename, which replaces but not with POSIX semantics.
            unsafe {
                (*info).Anonymous = FILE_RENAME_INFORMATION_0 { ReplaceIfExists: true };
                status = NtSetInformationFile(handle, &mut status_block, info.cast(), total as u32, FileRenameInformation);
            }
        }
        if status < 0 {
            return Err(io::Error::other(format!("the rename failed (NTSTATUS 0x{:08X})", status as u32)));
        }
        Ok(())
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
        let one = folder.symlink_metadata("one").unwrap();
        assert!(reaches(&folder, Path::new("one"), &one).unwrap());
        assert!(!reaches(&folder, Path::new("two"), &one).unwrap());
        assert!(!reaches(&folder, Path::new("three"), &one).unwrap());
    }

    #[test]
    fn a_file_named_as_the_next_staging_name_is_replaced_and_nothing_is_left_staged() {
        let dir = tempdir().unwrap();
        let folder = Dir::open_ambient_dir(dir.path(), ambient_authority()).unwrap();
        let next = temp_name(TEMP.load(Ordering::Relaxed));
        staged::replace(&folder, Path::new(&next), Path::new(&next), None, b"new").unwrap();
        assert_eq!(folder.read(&next).unwrap(), b"new");
        assert_eq!(folder.entries().unwrap().count(), 1, "nothing staged is left");
    }
}
