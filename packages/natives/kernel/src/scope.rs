//! The decisions a native ast_grep search makes about the text of one target, once `str::trim` has taken the white space
//! off its ends: whether to skip it, read it as a glob or read it as the file or folder it names; how many of a glob's
//! path components make its base; and whether the walk keeps its filter for `node_modules` folders. Verus proves these
//! functions. They decide nothing about the files: resolving the path, whether a glob is valid, what it matches and
//! the walk itself stay in the caller.

use vstd::prelude::*;
#[cfg(verus_only)]
use vstd::string::StringSliceAdditionalSpecFns;
#[cfg(verus_only)]
use vstd::utf8::encode_utf8;

verus! {

/// What a search does with one target's text: skip it, read it as a glob, or read it as the path of a file or folder;
/// and whether the walk goes inside `node_modules` folders, that is, drops its filter for them.
pub enum Scope {
    Skip,
    Glob { node_modules: bool },
    Named { node_modules: bool },
}

/// A byte that makes a target a glob: `*`, `?`, `[` or `{`.
pub open spec fn glob_byte(b: u8) -> bool {
    b == 0x2a || b == 0x3f || b == 0x5b || b == 0x7b
}

/// Whether the bytes `n` hold a glob byte.
pub open spec fn holds_glob(n: Seq<u8>) -> bool {
    exists|i: int| 0 <= i < n.len() && glob_byte(#[trigger] n[i])
}

/// A byte that separates the parts of a target: `/`, or `\` as Windows writes paths.
pub open spec fn separator(b: u8) -> bool {
    b == 0x2f || b == 0x5c
}

/// Whether a part of the bytes `n` that starts at `i`, between separators or the ends of `n`, is exactly `node_modules`.
pub open spec fn node_modules_at(n: Seq<u8>, i: int) -> bool {
    &&& 0 <= i
    &&& i + 12 <= n.len()
    &&& i == 0 || separator(n[i - 1])
    &&& i + 12 == n.len() || separator(n[i + 12])
    &&& n.subrange(i, i + 12) == b"node_modules"@
}

/// Whether some part of the bytes `n`, split at each `/` or `\`, is exactly `node_modules`.
pub open spec fn names_node_modules(n: Seq<u8>) -> bool {
    exists|i: int| node_modules_at(n, i)
}

/// Whether `value` holds a glob byte: `*`, `?`, `[` or `{`. `value` is read as its UTF-8 bytes; each of those is one
/// byte, which no other character's encoding holds.
pub fn has_glob(value: &str) -> (r: bool)
    ensures
        // A target is a glob exactly when it holds *, ?, [ or {
        r == holds_glob(value.spec_bytes()),
{
    let n = value.as_bytes();
    let mut i = 0;
    while i < n.len()
        invariant
            n@ == value.spec_bytes(),
            i <= n@.len(),
            forall|t: int| 0 <= t < i ==> !glob_byte(#[trigger] n@[t]),
        decreases n@.len() - i,
    {
        let b = n[i];
        if b == b'*' || b == b'?' || b == b'[' || b == b'{' {
            assert(glob_byte(n@[i as int]));
            return true;
        }
        i += 1;
    }
    false
}

/// Whether the bytes of `a` from `from` start with `node_modules`.
fn node_modules_from(a: &[u8], from: usize) -> (r: bool)
    requires
        from + 12 <= a@.len(),
    ensures
        r == (a@.subrange(from as int, from + 12) == b"node_modules"@),
{
    let p: &[u8] = b"node_modules";
    // The slice's length as a usize, which bounds the indexes below.
    let _len = a.len();
    let mut i = 0;
    while i < 12
        invariant
            from + 12 <= a@.len(),
            _len == a@.len(),
            p@ == b"node_modules"@,
            p@.len() == 12,
            i <= 12,
            forall|t: int| 0 <= t < i ==> a@[from + t] == p@[t],
        decreases 12 - i,
    {
        if a[from + i] != p[i] {
            assert(a@.subrange(from as int, from + 12)[i as int] != p@[i as int]);
            return false;
        }
        i += 1;
    }
    assert(a@.subrange(from as int, from + 12) =~= p@);
    true
}

/// Whether some part of `target`, split at each `/` or `\`, is exactly `node_modules`. `target` is read as its UTF-8
/// bytes.
pub fn mentions_node_modules(target: &str) -> (r: bool)
    ensures
        // A search goes inside node_modules folders only when a part of its target, split at / or \\, is node_modules
        r == names_node_modules(target.spec_bytes()),
{
    let n = target.as_bytes();
    if n.len() < 12 {
        assert forall|i: int| !node_modules_at(n@, i) by {}
        return false;
    }
    let last = n.len() - 12;
    let mut i = 0;
    while i <= last
        invariant
            n@ == target.spec_bytes(),
            last + 12 == n@.len(),
            i <= last + 1,
            forall|t: int| 0 <= t < i ==> !node_modules_at(n@, t),
        decreases last + 1 - i,
    {
        let starts_part = i == 0 || n[i - 1] == b'/' || n[i - 1] == b'\\';
        let ends_part = i == last || n[i + 12] == b'/' || n[i + 12] == b'\\';
        if starts_part && ends_part && node_modules_from(n, i) {
            assert(node_modules_at(n@, i as int));
            return true;
        }
        i += 1;
    }
    assert forall|t: int| !node_modules_at(n@, t) by {}
    false
}

/// How many of `parts`, a path's components in order, come before the first that holds a glob byte: the parts of a
/// glob's base, under which the search walks. Each part is read as its UTF-8 bytes.
pub fn glob_free_prefix(parts: &[String]) -> (r: usize)
    ensures
        // A glob's base is its path's components up to the first one that holds a glob byte
        r <= parts@.len(),
        forall|k: int| 0 <= k < r ==> !holds_glob(encode_utf8(#[trigger] parts@[k]@)),
        r < parts@.len() ==> holds_glob(encode_utf8(parts@[r as int]@)),
{
    let mut at = 0;
    while at < parts.len()
        invariant
            at <= parts@.len(),
            forall|k: int| 0 <= k < at ==> !holds_glob(encode_utf8(#[trigger] parts@[k]@)),
        decreases parts@.len() - at,
    {
        if has_glob(parts[at].as_str()) {
            return at;
        }
        at += 1;
    }
    at
}

/// What a search does with the target text `trimmed`, which the caller trimmed with `str::trim`: skip it when it is
/// empty, read it as a glob when it holds a glob byte, and else read it as the path of a file or folder. The walk goes
/// inside `node_modules` folders exactly when a part of the text is `node_modules`. `trimmed` is read as its UTF-8 bytes.
pub fn scope_of(trimmed: &str) -> (r: Scope)
    ensures
        // An empty target is skipped, a target with a glob byte is read as a glob, and any other as a file or folder's path
        trimmed.spec_bytes().len() == 0 ==> r is Skip,
        trimmed.spec_bytes().len() > 0 && holds_glob(trimmed.spec_bytes()) ==> r == (Scope::Glob {
            node_modules: names_node_modules(trimmed.spec_bytes()),
        }),
        trimmed.spec_bytes().len() > 0 && !holds_glob(trimmed.spec_bytes()) ==> r == (Scope::Named {
            node_modules: names_node_modules(trimmed.spec_bytes()),
        }),
{
    if trimmed.as_bytes().len() == 0 {
        return Scope::Skip;
    }
    let node_modules = mentions_node_modules(trimmed);
    if has_glob(trimmed) {
        Scope::Glob { node_modules }
    } else {
        Scope::Named { node_modules }
    }
}

} // verus!
