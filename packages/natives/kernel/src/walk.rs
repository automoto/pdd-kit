//! The walk to a name below a bound folder, for the writes and lookups `contained.rs` makes: each part opened by its one
//! name in the folder before it, through that folder's handle, never through a link. `../src/contained.rs` makes each
//! file-system call through [`FolderSystem`], whose contracts say what is assumed of each call. Verus proves these
//! functions; the calls themselves are trusted.

use crate::contained::first_not_one_name;
#[cfg(verus_only)]
use crate::contained::names_one_entry;
use vstd::prelude::*;
#[cfg(verus_only)]
use vstd::utf8::encode_utf8;

verus! {

/// What a name in a folder is, looked up as itself, without following it.
pub enum Kind {
    File,
    Folder,
    Link,
    Other,
}

/// How a file is opened.
pub enum Access {
    /// To read it.
    Read,
    /// To read and write it.
    ReadWrite,
    /// To write a file made by this open, which fails when one is there.
    CreateNew,
}

/// The file-system calls of a walk, one method for each. The native module's implementation in `../src/contained.rs`
/// makes the call each method names; Verus doesn't check it, so each of its methods carries a `// TRUSTED:` reason
/// naming the call and the clauses of the contract here that it assumes. Each contract says only what the call
/// promises.
pub trait FolderSystem {
    /// A handle of an open folder.
    type Dir;
    /// A handle of an open file.
    type File;
    /// An error the system gave.
    type Fail;

    /// How the file `file` is a handle of was opened.
    spec fn opened_as(file: &Self::File) -> Access;

    /// The names by which the folder `dir` is a handle of was opened below the bound folder, each in the folder before it:
    /// empty for the bound folder.
    spec fn reached_by(dir: &Self::Dir) -> Seq<Seq<char>>;

    /// Whether a link was followed on the way to the folder `dir` is a handle of, the bound folder's own path included.
    spec fn through_link(dir: &Self::Dir) -> bool;

    /// How many folders this system has made.
    spec fn made(&self) -> nat;

    /// Whether this system has had a call.
    spec fn touched(&self) -> bool;

    /// open_folder of `part` in the folder `at`, made first when `create` and nothing is there, without following a link
    /// at the name: the folder's handle, or the system's error.
    fn open_folder(&mut self, at: &Self::Dir, part: &str, create: bool) -> (r: Result<Self::Dir, Self::Fail>)
        ensures
            // Note: A folder opened by its name in a folder is reached by that name, through no link the folder before it wasn't reached through.
            r matches Ok(dir) ==> Self::reached_by(&dir) == Self::reached_by(at).push(part@) && Self::through_link(&dir)
                == Self::through_link(at),
            // Note: Without create, nothing is made.
            !create ==> final(self).made() == old(self).made(),
            // Note: A call touches the system.
            final(self).touched(),
    ;

    /// open_file of `name` in the folder `at` as `access` says, without following a link at the name: the file's handle,
    /// or the system's error with what kind of error it is for a write and its raw code.
    fn open_file(&mut self, at: &Self::Dir, name: &str, access: Access) -> (r: Result<Self::File, (Self::Fail, WriteError, Option<i32>)>)
        ensures
            // Note: A file is opened as it was asked to be.
            r matches Ok(file) ==> Self::opened_as(&file) == access,
            // Note: Opening a file makes no folder.
            final(self).made() == old(self).made(),
            // Note: A call touches the system.
            final(self).touched(),
    ;

    /// kind_at of `part` in the folder `at`, looked up as itself: what is there, nothing when nothing is, or the system's
    /// error.
    fn kind_at(&mut self, at: &Self::Dir, part: &str) -> (r: Result<Option<Kind>, Self::Fail>)
        ensures
            // Note: A lookup makes nothing.
            final(self).made() == old(self).made(),
            // Note: A call touches the system.
            final(self).touched(),
    ;
}

/// Why a walk stopped: no name was given, a part isn't one name in a folder (its index), a part's open met a link
/// (its index), or the system's error opening a part (its index and the error).
pub enum WalkFail<F> {
    NoName,
    NotOneName(usize),
    Link(usize),
    Failure(usize, F),
}

/// What a part that couldn't be opened to look in is, by what is there: nothing on the way (`Missing`), a link, or a
/// failure the system's error says.
pub enum Absent {
    Missing,
    Link,
    Failure,
}

/// Why the folder a lookup walks to couldn't be opened, by what `kind_at` found at its name.
pub fn absent<F>(found: &Result<Option<Kind>, F>) -> (r: Absent)
    ensures
        // A part a lookup can't open is missing when nothing, a file or another kind is there, a link refused when a link is, and a failure otherwise
        r == match found {
            Ok(None) => Absent::Missing,
            Ok(Some(Kind::File)) => Absent::Missing,
            Ok(Some(Kind::Other)) => Absent::Missing,
            Ok(Some(Kind::Link)) => Absent::Link,
            _ => Absent::Failure,
        },
{
    match found {
        Ok(None) => Absent::Missing,
        Ok(Some(Kind::File)) => Absent::Missing,
        Ok(Some(Kind::Other)) => Absent::Missing,
        Ok(Some(Kind::Link)) => Absent::Link,
        _ => Absent::Failure,
    }
}

/// Whether what `kind_at` found at a name a write couldn't open is a link, so the write is refused as one.
pub fn is_link<F>(found: &Result<Option<Kind>, F>) -> (r: bool)
    ensures
        // A write that can't open a part is refused as reached through a link only when a link is at its name
        r == (found matches Ok(Some(Kind::Link))),
{
    match found {
        Ok(Some(Kind::Link)) => true,
        _ => false,
    }
}

/// What kind of error the system gave a write: the volume is read-only, the write isn't permitted, or another.
pub enum WriteError {
    ReadOnly,
    Denied,
    Other,
}

/// The code Node names a refused write by.
pub enum Refusal {
    Erofs,
    Eperm,
    Eacces,
}

/// Whether the system's error `error`, with its raw code `code`, means the file can't be written though it reads, and
/// the code Node names it by: EROFS on a read-only volume, EPERM on Windows or for errno 1, EACCES otherwise.
pub fn write_refused(error: WriteError, code: Option<i32>, windows: bool) -> (r: Option<Refusal>)
    ensures
        // A write the system refuses is EROFS on a read-only volume, EPERM on Windows or for errno 1, EACCES for another denial, and any other error isn't a refusal
        r == match error {
            WriteError::ReadOnly => Some(Refusal::Erofs),
            WriteError::Denied => if windows || code == Some(1i32) { Some(Refusal::Eperm) } else { Some(Refusal::Eacces) },
            WriteError::Other => None::<Refusal>,
        },
{
    match error {
        WriteError::ReadOnly => Some(Refusal::Erofs),
        WriteError::Denied => {
            if windows || matches!(code, Some(1)) {
                Some(Refusal::Eperm)
            } else {
                Some(Refusal::Eacces)
            }
        },
        WriteError::Other => None,
    }
}

/// The folders a walk to `parts` enters, `parts` but the last, each opened by its name in the folder before it from
/// `root`, made first when `create` and nothing is there. Every part is one name in a folder under `windows`'s rules,
/// or the walk is refused before it opens anything.
pub fn walk_to<S: FolderSystem>(system: &mut S, root: &S::Dir, parts: &[String], create: bool, windows: bool) -> (r: Result<
    Vec<S::Dir>,
    WalkFail<S::Fail>,
>)
    ensures
        // A walk opens nothing unless every part is one name in a folder
        (r matches Err(WalkFail::NoName) || r matches Err(WalkFail::NotOneName(_))) ==> final(system).touched() == old(system).touched(),
        // Note: a walk that goes on past the names had a name, and every part is one name in a folder.
        !(r matches Err(WalkFail::NoName) || r matches Err(WalkFail::NotOneName(_))) ==> parts@.len() > 0 && forall|i: int|
            0 <= i < parts@.len() ==> names_one_entry(encode_utf8(#[trigger] parts@[i]@), windows),
        // Each folder a walk enters is opened by its name in the folder before it, and none through a link
        r matches Ok(folders) ==> folders@.len() + 1 == parts@.len() && forall|i: int|
            0 <= i < folders@.len() ==> S::reached_by(&#[trigger] folders@[i]) == S::reached_by(root) + parts@.subrange(0, i + 1).map_values(
                |part: String| part@,
            ) && S::through_link(&folders@[i]) == S::through_link(root),
        // Note: a walk that doesn't create makes nothing.
        !create ==> final(system).made() == old(system).made(),
{
    if parts.len() == 0 {
        return Err(WalkFail::NoName);
    }
    if let Some(at) = first_not_one_name(parts, windows) {
        return Err(WalkFail::NotOneName(at));
    }
    let mut folders: Vec<S::Dir> = Vec::new();
    let last = parts.len() - 1;
    let mut k: usize = 0;
    while k < last
        invariant
            // Every part is one name in a folder, and the folders before `k` are entered.
            forall|i: int| 0 <= i < parts@.len() ==> names_one_entry(encode_utf8(#[trigger] parts@[i]@), windows),
            k <= last,
            last + 1 == parts@.len(),
            folders@.len() == k,
            forall|i: int|
                0 <= i < k ==> S::reached_by(&#[trigger] folders@[i]) == S::reached_by(root) + parts@.subrange(0, i + 1).map_values(
                    |part: String| part@,
                ) && S::through_link(&folders@[i]) == S::through_link(root),
            !create ==> system.made() == old(system).made(),
        decreases last - k,
    {
        let opened = if k == 0 {
            system.open_folder(root, parts[k].as_str(), create)
        } else {
            system.open_folder(&folders[k - 1], parts[k].as_str(), create)
        };
        match opened {
            Ok(folder) => {
                proof {
                    assert(parts@.subrange(0, k + 1).map_values(|part: String| part@) =~= parts@.subrange(0, k as int).map_values(
                        |part: String| part@,
                    ).push(parts@[k as int]@));
                }
                folders.push(folder);
            },
            Err(error) => {
                let found = if k == 0 {
                    system.kind_at(root, parts[k].as_str())
                } else {
                    system.kind_at(&folders[k - 1], parts[k].as_str())
                };
                if is_link(&found) {
                    return Err(WalkFail::Link(k));
                }
                return Err(WalkFail::Failure(k, error));
            },
        }
        k += 1;
    }
    Ok(folders)
}

/// The folders a lookup's walk to `parts` enters, `parts` but the last, each opened by its name in the folder before
/// it from `root` and none made, or `None` when one of them isn't there or names a file where a folder would be. Every
/// part is one name in a folder under `windows`'s rules, or the lookup is refused before it opens anything; a link on
/// the way is refused.
pub fn walk_existing<S: FolderSystem>(system: &mut S, root: &S::Dir, parts: &[String], windows: bool) -> (r: Result<
    Option<Vec<S::Dir>>,
    WalkFail<S::Fail>,
>)
    ensures
        // Note: a lookup opens nothing unless every part is one name in a folder.
        (r matches Err(WalkFail::NoName) || r matches Err(WalkFail::NotOneName(_))) ==> final(system).touched() == old(system).touched(),
        // Note: a lookup that goes on past the names had a name, and every part is one name in a folder.
        !(r matches Err(WalkFail::NoName) || r matches Err(WalkFail::NotOneName(_))) ==> parts@.len() > 0 && forall|i: int|
            0 <= i < parts@.len() ==> names_one_entry(encode_utf8(#[trigger] parts@[i]@), windows),
        // A lookup's walk makes nothing, and each folder it enters is opened by its name in the folder before it, none through a link
        final(system).made() == old(system).made(),
        r matches Ok(Some(folders)) ==> folders@.len() + 1 == parts@.len() && forall|i: int|
            0 <= i < folders@.len() ==> S::reached_by(&#[trigger] folders@[i]) == S::reached_by(root) + parts@.subrange(0, i + 1).map_values(
                |part: String| part@,
            ) && S::through_link(&folders@[i]) == S::through_link(root),
{
    if parts.len() == 0 {
        return Err(WalkFail::NoName);
    }
    if let Some(at) = first_not_one_name(parts, windows) {
        return Err(WalkFail::NotOneName(at));
    }
    let mut folders: Vec<S::Dir> = Vec::new();
    let last = parts.len() - 1;
    let mut k: usize = 0;
    while k < last
        invariant
            // Every part is one name in a folder, and the folders before `k` are entered.
            forall|i: int| 0 <= i < parts@.len() ==> names_one_entry(encode_utf8(#[trigger] parts@[i]@), windows),
            k <= last,
            last + 1 == parts@.len(),
            folders@.len() == k,
            forall|i: int|
                0 <= i < k ==> S::reached_by(&#[trigger] folders@[i]) == S::reached_by(root) + parts@.subrange(0, i + 1).map_values(
                    |part: String| part@,
                ) && S::through_link(&folders@[i]) == S::through_link(root),
            system.made() == old(system).made(),
        decreases last - k,
    {
        let opened = if k == 0 {
            system.open_folder(root, parts[k].as_str(), false)
        } else {
            system.open_folder(&folders[k - 1], parts[k].as_str(), false)
        };
        match opened {
            Ok(folder) => {
                proof {
                    assert(parts@.subrange(0, k + 1).map_values(|part: String| part@) =~= parts@.subrange(0, k as int).map_values(
                        |part: String| part@,
                    ).push(parts@[k as int]@));
                }
                folders.push(folder);
            },
            Err(error) => {
                let found = if k == 0 {
                    system.kind_at(root, parts[k].as_str())
                } else {
                    system.kind_at(&folders[k - 1], parts[k].as_str())
                };
                return match absent(&found) {
                    Absent::Missing => Ok(None),
                    Absent::Link => Err(WalkFail::Link(k)),
                    Absent::Failure => Err(WalkFail::Failure(k, error)),
                };
            },
        }
        k += 1;
    }
    Ok(Some(folders))
}

/// Why an edit couldn't open its file: a link is at its name, or the system's error.
pub enum EditFail<F> {
    Link,
    Failure(F),
}

/// Opens the file `name` in the folder `at` to edit it, or only to read it when the system refuses the write, with the
/// code that refusal is named by and the system's error.
pub fn open_to_edit<S: FolderSystem>(system: &mut S, at: &S::Dir, name: &str, windows: bool) -> (r: Result<
    (S::File, Option<(Refusal, S::Fail)>),
    EditFail<S::Fail>,
>)
    ensures
        // An edit's file is opened to write, or only to read with the refusal that says why
        r matches Ok((file, refused)) ==> (refused is None ==> S::opened_as(&file) is ReadWrite) && (refused is Some
            ==> S::opened_as(&file) is Read),
        // Note: an edit makes no folder.
        final(system).made() == old(system).made(),
{
    match system.open_file(at, name, Access::ReadWrite) {
        Ok(file) => Ok((file, None)),
        Err((error, kind, code)) => {
            match write_refused(kind, code, windows) {
                Some(refusal) => match system.open_file(at, name, Access::Read) {
                    Ok(file) => Ok((file, Some((refusal, error)))),
                    Err((again, _, _)) => {
                        let found = system.kind_at(at, name);
                        if is_link(&found) {
                            Err(EditFail::Link)
                        } else {
                            Err(EditFail::Failure(again))
                        }
                    },
                },
                None => {
                    let found = system.kind_at(at, name);
                    if is_link(&found) {
                        Err(EditFail::Link)
                    } else {
                        Err(EditFail::Failure(error))
                    }
                },
            }
        },
    }
}

} // verus!
