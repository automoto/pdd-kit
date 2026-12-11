//! The proof-oriented tests (SPOTs) of a contained walk: Verus proves each from the contracts of `walk.rs` alone, and
//! `cargo test` runs it on the real code. Each refuted one must fail to verify. `Tree` is a file system of set answers,
//! Verus-checked against `FolderSystem`'s contracts.

use pdd_kit_natives_kernel::walk::*;
use vstd::pervasive::runtime_assert;
use vstd::prelude::*;
#[cfg(verus_only)]
use vstd::string::StringSliceAdditionalSpecFns;
#[cfg(verus_only)]
use vstd::string::{is_ascii, is_ascii_spec_bytes};

verus! {

/// A folder of `Tree`: how deep it is below the bound folder, the names it was reached by, and whether a link was
/// followed on the way.
pub struct Folder {
    pub depth: usize,
    pub names: Ghost<Seq<Seq<char>>>,
    pub link: bool,
}

/// A file of `Tree`, and how it was opened: 0 to read, 1 to read and write, 2 made new.
pub struct Opened {
    pub mode: u8,
}

/// A file system of set answers: every folder opens, but at depth `missing` (when set), where the open fails and
/// `found` is what is at the name; files open to write unless `denied`, when a write is refused with errno 13.
pub struct Tree {
    pub missing: Option<usize>,
    pub found: Option<Kind>,
    pub denied: bool,
    pub made: usize,
    pub touched: bool,
}

impl FolderSystem for Tree {
    type Dir = Folder;
    type File = Opened;
    type Fail = u32;

    open spec fn opened_as(file: &Opened) -> Access {
        if file.mode == 0 { Access::Read } else if file.mode == 1 { Access::ReadWrite } else { Access::CreateNew }
    }

    open spec fn reached_by(dir: &Folder) -> Seq<Seq<char>> {
        dir.names@
    }

    open spec fn through_link(dir: &Folder) -> bool {
        dir.link
    }

    open spec fn made(&self) -> nat {
        self.made as nat
    }

    open spec fn touched(&self) -> bool {
        self.touched
    }

    fn open_folder(&mut self, at: &Folder, part: &str, create: bool) -> (r: Result<Folder, u32>) {
        self.touched = true;
        if matches!(self.missing, Some(depth) if depth == at.depth) || at.depth == usize::MAX {
            return Err(2);
        }
        Ok(Folder { depth: at.depth + 1, names: Ghost(at.names@.push(part@)), link: at.link })
    }

    fn open_file(&mut self, at: &Folder, name: &str, access: Access) -> (r: Result<Opened, (u32, WriteError, Option<i32>)>) {
        self.touched = true;
        match access {
            Access::Read => Ok(Opened { mode: 0 }),
            Access::ReadWrite => if self.denied {
                Err((13, WriteError::Denied, Some(13)))
            } else {
                Ok(Opened { mode: 1 })
            },
            Access::CreateNew => Ok(Opened { mode: 2 }),
        }
    }

    fn kind_at(&mut self, at: &Folder, part: &str) -> (r: Result<Option<Kind>, u32>) {
        self.touched = true;
        match self.found {
            Some(Kind::File) => Ok(Some(Kind::File)),
            Some(Kind::Folder) => Ok(Some(Kind::Folder)),
            Some(Kind::Link) => Ok(Some(Kind::Link)),
            Some(Kind::Other) => Ok(Some(Kind::Other)),
            None => Ok(None),
        }
    }
}

/// The bound folder of `Tree`, reached by no name and no link.
fn top() -> (r: Folder)
    ensures
        r.depth == 0 && r.names@ == Seq::<Seq<char>>::empty() && !r.link,
{
    Folder { depth: 0, names: Ghost(Seq::empty()), link: false }
}

/// pdd_spot: a part that names a folder's parent is refused before the walk opens anything.
#[test]
fn spot_refused_before_opening() {
    let mut tree = Tree { missing: None, found: None, denied: false, made: 0, touched: false };
    let root = top();
    proof {
        broadcast use is_ascii_spec_bytes;
        reveal_strlit("..");
        assert(".."@ =~= seq!['.', '.']);
        assert(is_ascii(".."));
        assert("..".spec_bytes() =~= seq![0x2eu8, 0x2eu8]);
    }
    let parts = ["a".to_owned(), "..".to_owned(), "c.txt".to_owned()];
    let r = walk_to(&mut tree, &root, &parts, true, false);
    runtime_assert(!tree.touched);
}

/// pdd_spot: a walk to a/b/c.txt enters a and then b, each reached by its name in the folder before it and through no
/// link, and a lookup's walk makes nothing.
#[test]
fn spot_walk_enters_each_folder_by_its_name() {
    let mut tree = Tree { missing: None, found: None, denied: false, made: 0, touched: false };
    let root = top();
    let parts = ["a".to_owned(), "b".to_owned(), "c.txt".to_owned()];
    let r = walk_existing(&mut tree, &root, &parts, false);
    runtime_assert(tree.made == 0);
    runtime_assert(match r {
        Ok(Some(folders)) => folders.len() == 2 && !folders[0].link && !folders[1].link,
        _ => true,
    });
}

/// pdd_refute: a folder a walk enters is never reached through a link its bound folder wasn't.
#[cfg(pdd_refute = "walk_through_link")]
#[test]
fn refute_walk_through_link() {
    let mut tree = Tree { missing: None, found: None, denied: false, made: 0, touched: false };
    let root = top();
    let parts = ["a".to_owned(), "b".to_owned(), "c.txt".to_owned()];
    let r = walk_existing(&mut tree, &root, &parts, false);
    runtime_assert(match r {
        Ok(Some(folders)) => folders.len() == 2 && folders[1].link,
        _ => true,
    });
}

/// pdd_spot: a part a lookup can't open is missing when nothing, a file or another kind is there, refused as a link
/// when a link is, and a failure when a folder is there or the lookup failed.
#[test]
fn spot_absent_by_what_is_there() {
    runtime_assert(matches!(absent::<u32>(&Ok(None)), Absent::Missing));
    runtime_assert(matches!(absent::<u32>(&Ok(Some(Kind::File))), Absent::Missing));
    runtime_assert(matches!(absent::<u32>(&Ok(Some(Kind::Other))), Absent::Missing));
    runtime_assert(matches!(absent::<u32>(&Ok(Some(Kind::Link))), Absent::Link));
    runtime_assert(matches!(absent::<u32>(&Ok(Some(Kind::Folder))), Absent::Failure));
    runtime_assert(matches!(absent::<u32>(&Err(5)), Absent::Failure));
}

/// pdd_refute: a folder a lookup couldn't open is never taken for missing.
#[cfg(pdd_refute = "unopened_folder_missing")]
#[test]
fn refute_unopened_folder_missing() {
    runtime_assert(matches!(absent::<u32>(&Ok(Some(Kind::Folder))), Absent::Missing));
}

/// pdd_spot: a write that can't open a part is refused as a link only when a link is at its name.
#[test]
fn spot_link_only_when_a_link_is_there() {
    runtime_assert(is_link::<u32>(&Ok(Some(Kind::Link))));
    runtime_assert(!is_link::<u32>(&Ok(Some(Kind::Folder))));
    runtime_assert(!is_link::<u32>(&Ok(None)));
    runtime_assert(!is_link::<u32>(&Err(5)));
}

/// pdd_refute: a failed lookup is never read as a link.
#[cfg(pdd_refute = "failed_lookup_is_a_link")]
#[test]
fn refute_failed_lookup_is_a_link() {
    runtime_assert(is_link::<u32>(&Err(5)));
}

/// pdd_spot: a read-only volume is EROFS, a denial is EPERM for errno 1 or on Windows and EACCES otherwise, and any
/// other error isn't a refusal.
#[test]
fn spot_write_refused_codes() {
    runtime_assert(matches!(write_refused(WriteError::ReadOnly, None, false), Some(Refusal::Erofs)));
    runtime_assert(matches!(write_refused(WriteError::Denied, Some(1), false), Some(Refusal::Eperm)));
    runtime_assert(matches!(write_refused(WriteError::Denied, Some(13), false), Some(Refusal::Eacces)));
    runtime_assert(matches!(write_refused(WriteError::Denied, Some(5), true), Some(Refusal::Eperm)));
    runtime_assert(write_refused(WriteError::Other, Some(2), false).is_none());
}

/// pdd_refute: a denial with errno 13 on Linux is never EPERM.
#[cfg(pdd_refute = "eacces_reads_as_eperm")]
#[test]
fn refute_eacces_reads_as_eperm() {
    runtime_assert(matches!(write_refused(WriteError::Denied, Some(13), false), Some(Refusal::Eperm)));
}

/// pdd_spot: an edit whose write is refused opens its file only to read, with the refusal.
#[test]
fn spot_refused_edit_reads_only() {
    let mut tree = Tree { missing: None, found: None, denied: true, made: 0, touched: false };
    let root = top();
    let r = open_to_edit(&mut tree, &root, "c.txt", false);
    runtime_assert(match r {
        Ok((file, Some(_))) => file.mode == 0,
        Ok((file, None)) => file.mode == 1,
        Err(_) => true,
    });
    runtime_assert(tree.made == 0);
}

/// pdd_refute: an edit whose write was refused never holds its file open to write.
#[cfg(pdd_refute = "refused_edit_writes")]
#[test]
fn refute_refused_edit_writes() {
    let mut tree = Tree { missing: None, found: None, denied: true, made: 0, touched: false };
    let root = top();
    let r = open_to_edit(&mut tree, &root, "c.txt", false);
    runtime_assert(match r {
        Ok((file, Some(_))) => file.mode == 1,
        _ => true,
    });
}

/// pdd_refute: a walk refused for a part that isn't one name never touches the file system.
#[cfg(pdd_refute = "refused_walk_touches")]
#[test]
fn refute_refused_walk_touches() {
    let mut tree = Tree { missing: None, found: None, denied: false, made: 0, touched: false };
    let root = top();
    proof {
        broadcast use is_ascii_spec_bytes;
        reveal_strlit("..");
        assert(".."@ =~= seq!['.', '.']);
        assert(is_ascii(".."));
        assert("..".spec_bytes() =~= seq![0x2eu8, 0x2eu8]);
    }
    let parts = ["a".to_owned(), "..".to_owned(), "c.txt".to_owned()];
    let r = walk_to(&mut tree, &root, &parts, true, false);
    runtime_assert(tree.touched);
}

/// pdd_spot: a walk or a lookup whose first part names a folder's parent, or that names nothing, is refused before it
/// opens anything.
#[test]
fn spot_first_or_no_part_refused() {
    proof {
        broadcast use is_ascii_spec_bytes;
        reveal_strlit("..");
        assert(".."@ =~= seq!['.', '.']);
        assert(is_ascii(".."));
        assert("..".spec_bytes() =~= seq![0x2eu8, 0x2eu8]);
    }
    let root = top();
    let parts = ["..".to_owned(), "c.txt".to_owned()];
    let mut tree = Tree { missing: None, found: None, denied: false, made: 0, touched: false };
    let r = walk_to(&mut tree, &root, &parts, true, false);
    runtime_assert(!tree.touched);
    let r = walk_existing(&mut tree, &root, &parts, false);
    runtime_assert(!tree.touched);
    let none: [String; 0] = [];
    let r = walk_to(&mut tree, &root, &none, true, false);
    runtime_assert(!tree.touched);
    let r = walk_existing(&mut tree, &root, &none, false);
    runtime_assert(!tree.touched);
}

/// pdd_spot: a write's walk to a/b/c.txt enters a and then b, through no link, and makes nothing when it doesn't create.
#[test]
fn spot_write_walk_enters_each_folder() {
    let mut tree = Tree { missing: None, found: None, denied: false, made: 0, touched: false };
    let root = top();
    let parts = ["a".to_owned(), "b".to_owned(), "c.txt".to_owned()];
    let r = walk_to(&mut tree, &root, &parts, false, false);
    runtime_assert(tree.made == 0);
    runtime_assert(match r {
        Ok(folders) => folders.len() == 2 && !folders[0].link && !folders[1].link,
        Err(_) => true,
    });
}

/// pdd_refute: a folder a write's walk enters is never reached through a link its bound folder wasn't.
#[cfg(pdd_refute = "write_walk_through_link")]
#[test]
fn refute_write_walk_through_link() {
    let mut tree = Tree { missing: None, found: None, denied: false, made: 0, touched: false };
    let root = top();
    let parts = ["a".to_owned(), "b".to_owned(), "c.txt".to_owned()];
    let r = walk_to(&mut tree, &root, &parts, false, false);
    runtime_assert(match r {
        Ok(folders) => folders.len() == 2 && folders[1].link,
        Err(_) => true,
    });
}

} // verus!
