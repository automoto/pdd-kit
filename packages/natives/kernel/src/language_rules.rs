//! Which language a file is in, by its name, and the lines that switch an F* file to Pulse. Verus proves these
//! functions. They decide by the name's or the source's bytes alone; which language each extension means stays data, in
//! the table of `language.rs`.

use vstd::prelude::*;
#[cfg(verus_only)]
use vstd::string::StringSliceAdditionalSpecFns;

verus! {

/// A language that a file's whole name decides, ahead of its extension.
pub enum Special {
    Make,
    Just,
    Cmake,
    Dockerfile,
    EmacsLisp,
    Bash,
}

/// What decides a file's language: a special name, the extension that starts at a byte of the name, or neither.
pub enum Choice {
    Special(Special),
    Extension(usize),
    Neither,
}

/// Whether `n` starts with the bytes of `p`.
pub open spec fn starts_with(n: Seq<u8>, p: Seq<u8>) -> bool {
    p.len() <= n.len() && n.subrange(0, p.len() as int) == p
}

/// `n` without one leading `.`, as a shell's start-up file is named with or without it.
pub open spec fn dotless(n: Seq<u8>) -> Seq<u8> {
    if n.len() > 0 && n[0] == 0x2e { n.subrange(1, n.len() as int) } else { n }
}

/// The names of a shell's start-up files, without their leading `.`.
pub open spec fn shell_rc_name(n: Seq<u8>) -> bool {
    n == b"zshrc"@ || n == b"zshenv"@ || n == b"zprofile"@ || n == b"zlogin"@ || n == b"zlogout"@
        || n == b"zsh_aliases"@ || n == b"bashrc"@ || n == b"bash_profile"@ || n == b"bash_login"@
        || n == b"bash_logout"@ || n == b"bash_aliases"@ || n == b"profile"@ || n == b"kshrc"@
        || n == b"mkshrc"@ || n == b"shrc"@
}

/// The language a file's whole name `n` decides, checked in this order, or none.
pub open spec fn special_of(n: Seq<u8>) -> Option<Special> {
    if n == b"Makefile"@ || n == b"makefile"@ || n == b"GNUmakefile"@ {
        Some(Special::Make)
    } else if n == b"Justfile"@ || n == b"justfile"@ {
        Some(Special::Just)
    } else if n == b"CMakeLists.txt"@ {
        Some(Special::Cmake)
    } else if n == b"Dockerfile"@ || n == b"dockerfile"@ || starts_with(n, b"Dockerfile."@) || starts_with(
        n,
        b"dockerfile."@,
    ) || n == b"Containerfile"@ || n == b"containerfile"@ {
        Some(Special::Dockerfile)
    } else if n == b".emacs"@ {
        Some(Special::EmacsLisp)
    } else if shell_rc_name(dotless(n)) {
        Some(Special::Bash)
    } else {
        None
    }
}

/// Whether the extension of the file named `n` starts at byte `k`, as Rust's `Path::extension` reads it: right after
/// the name's last `.`, which isn't its first byte, in a name that isn't `..`.
pub open spec fn extension_at(n: Seq<u8>, k: int) -> bool {
    &&& 2 <= k <= n.len()
    &&& n[k - 1] == 0x2e
    &&& forall|j: int| k <= j < n.len() ==> n[j] != 0x2e
    &&& n != b".."@
}

/// Whether the file named `n` has no extension, as Rust's `Path::extension` reads it: the name is `..`, or it holds no
/// `.` past its first byte.
pub open spec fn no_extension(n: Seq<u8>) -> bool {
    n == b".."@ || forall|j: int| 1 <= j < n.len() ==> n[j] != 0x2e
}

/// Whether the bytes of `a` are the bytes of `b`.
fn same(a: &[u8], b: &[u8]) -> (r: bool)
    ensures
        r == (a@ == b@),
{
    if a.len() != b.len() {
        return false;
    }
    let mut i = 0;
    while i < a.len()
        invariant
            a@.len() == b@.len(),
            i <= a@.len(),
            forall|t: int| 0 <= t < i ==> a@[t] == b@[t],
        decreases a@.len() - i,
    {
        if a[i] != b[i] {
            return false;
        }
        i += 1;
    }
    assert(a@ =~= b@);
    true
}

/// Whether the bytes of `a` from `from` on are the bytes of `b`.
fn same_from(a: &[u8], from: usize, b: &[u8]) -> (r: bool)
    requires
        from <= a@.len(),
    ensures
        r == (a@.subrange(from as int, a@.len() as int) == b@),
{
    if a.len() - from != b.len() {
        return false;
    }
    let mut i = 0;
    while i < b.len()
        invariant
            a@.len() - from == b@.len(),
            from <= a@.len(),
            a@.len() <= usize::MAX,
            i <= b@.len(),
            forall|t: int| 0 <= t < i ==> a@[from + t] == b@[t],
        decreases b@.len() - i,
    {
        if a[from + i] != b[i] {
            return false;
        }
        i += 1;
    }
    assert(a@.subrange(from as int, a@.len() as int) =~= b@);
    true
}

/// Whether `a` starts with the bytes of `p`.
fn starts(a: &[u8], p: &[u8]) -> (r: bool)
    ensures
        r == starts_with(a@, p@),
{
    if p.len() > a.len() {
        return false;
    }
    let mut i = 0;
    while i < p.len()
        invariant
            p@.len() <= a@.len(),
            i <= p@.len(),
            forall|t: int| 0 <= t < i ==> a@[t] == p@[t],
        decreases p@.len() - i,
    {
        if a[i] != p[i] {
            return false;
        }
        i += 1;
    }
    assert(a@.subrange(0, p@.len() as int) =~= p@);
    true
}

/// Whether the bytes of `a` from `from` start with the bytes of `p`.
fn starts_at(a: &[u8], from: usize, p: &[u8]) -> (r: bool)
    requires
        from <= a@.len(),
    ensures
        r == starts_with(a@.subrange(from as int, a@.len() as int), p@),
{
    let ghost rest = a@.subrange(from as int, a@.len() as int);
    if p.len() > a.len() - from {
        return false;
    }
    let mut i = 0;
    while i < p.len()
        invariant
            from <= a@.len(),
            a@.len() <= usize::MAX,
            rest == a@.subrange(from as int, a@.len() as int),
            p@.len() <= a@.len() - from,
            i <= p@.len(),
            forall|t: int| 0 <= t < i ==> a@[from + t] == p@[t],
        decreases p@.len() - i,
    {
        if a[from + i] != p[i] {
            proof {
                let sub = rest.subrange(0, p@.len() as int);
                assert(sub[i as int] == a@[from + i]);
                assert(sub[i as int] != p@[i as int]);
            }
            return false;
        }
        i += 1;
    }
    assert(rest.subrange(0, p@.len() as int) =~= p@);
    true
}

/// Whether the bytes of `a` from `from` on name a shell's start-up file, without its leading `.`.
fn is_shell_rc_name(a: &[u8], from: usize) -> (r: bool)
    requires
        from <= a@.len(),
    ensures
        r == shell_rc_name(a@.subrange(from as int, a@.len() as int)),
{
    same_from(a, from, b"zshrc") || same_from(a, from, b"zshenv") || same_from(a, from, b"zprofile")
        || same_from(a, from, b"zlogin") || same_from(a, from, b"zlogout") || same_from(a, from, b"zsh_aliases")
        || same_from(a, from, b"bashrc") || same_from(a, from, b"bash_profile") || same_from(a, from, b"bash_login")
        || same_from(a, from, b"bash_logout") || same_from(a, from, b"bash_aliases") || same_from(a, from, b"profile")
        || same_from(a, from, b"kshrc") || same_from(a, from, b"mkshrc") || same_from(a, from, b"shrc")
}

/// The language the whole name of a file decides, ahead of its extension, or none. `name` is read as its UTF-8 bytes.
pub fn special_name(name: &str) -> (r: Option<Special>)
    ensures
        // A file's whole name decides its language first: make, just, CMake, Docker, Emacs Lisp or a shell's start-up file
        r == special_of(name.spec_bytes()),
{
    let n = name.as_bytes();
    if same(n, b"Makefile") || same(n, b"makefile") || same(n, b"GNUmakefile") {
        return Some(Special::Make);
    }
    if same(n, b"Justfile") || same(n, b"justfile") {
        return Some(Special::Just);
    }
    if same(n, b"CMakeLists.txt") {
        return Some(Special::Cmake);
    }
    if same(n, b"Dockerfile") || same(n, b"dockerfile") || starts(n, b"Dockerfile.") || starts(n, b"dockerfile.")
        || same(n, b"Containerfile") || same(n, b"containerfile") {
        return Some(Special::Dockerfile);
    }
    if same(n, b".emacs") {
        return Some(Special::EmacsLisp);
    }
    let from: usize = if n.len() > 0 && n[0] == b'.' { 1 } else { 0 };
    assert(n@.subrange(0, n@.len() as int) =~= n@);
    if is_shell_rc_name(n, from) {
        return Some(Special::Bash);
    }
    None
}

/// The byte of `name` where its extension starts, or none. `name` is one file's name, a path's last component as UTF-8
/// text, not a path; its extension is what Rust's `Path::extension` gives for a path that ends with that name. `name` is
/// read as its UTF-8 bytes; a `.` is one byte, so the extension starts at a character's first byte, or at the end of
/// `name` when it ends with its last `.`.
pub fn extension_start(name: &str) -> (r: Option<usize>)
    ensures
        // A file's extension is what follows its last dot, unless that dot starts the name or the name is ..
        r matches Some(k) ==> extension_at(name.spec_bytes(), k as int),
        r is None ==> no_extension(name.spec_bytes()),
{
    let n = name.as_bytes();
    assert(n@ == name.spec_bytes());
    if same(n, b"..") {
        return None;
    }
    let mut i = n.len();
    while i > 1
        invariant
            n@ == name.spec_bytes(),
            i <= n@.len(),
            n@ != b".."@,
            forall|j: int| i <= j < n@.len() ==> n@[j] != 0x2e,
        decreases i,
    {
        if n[i - 1] == b'.' {
            assert(extension_at(n@, i as int));
            return Some(i);
        }
        i -= 1;
    }
    None
}

/// What decides the language of the file named `name`: its whole name when that is a special one, else its extension,
/// else neither. `name` is read as its UTF-8 bytes.
pub fn classify(name: &str) -> (r: Choice)
    ensures
        // A file's special name wins over its extension, and a file with neither has no language
        special_of(name.spec_bytes()) matches Some(s) ==> r == Choice::Special(s),
        special_of(name.spec_bytes()) is None ==> (r matches Choice::Extension(k) && extension_at(name.spec_bytes(), k as int))
            || (r is Neither && no_extension(name.spec_bytes())),
{
    if let Some(s) = special_name(name) {
        return Choice::Special(s);
    }
    match extension_start(name) {
        Some(k) => Choice::Extension(k),
        None => Choice::Neither,
    }
}

/// The line that switches an F* file to Pulse.
pub open spec fn pragma() -> Seq<u8> {
    b"#lang-pulse"@
}

/// How many bytes the white space that starts `w` takes: the UTF-8 encoding of one of the 25 code points that
/// Unicode's White_Space property holds, which `str::trim_end` removes; 0 when `w` starts with anything else.
pub open spec fn white_space_len(w: Seq<u8>) -> int {
    if w.len() >= 1 && ((0x09 <= w[0] && w[0] <= 0x0d) || w[0] == 0x20) {
        1
    } else if w.len() >= 2 && w[0] == 0xc2 && (w[1] == 0x85 || w[1] == 0xa0) {
        2
    } else if w.len() >= 3 && w[0] == 0xe1 && w[1] == 0x9a && w[2] == 0x80 {
        3
    } else if w.len() >= 3 && w[0] == 0xe2 && w[1] == 0x80 && ((0x80 <= w[2] && w[2] <= 0x8a) || w[2] == 0xa8
        || w[2] == 0xa9 || w[2] == 0xaf) {
        3
    } else if w.len() >= 3 && w[0] == 0xe2 && w[1] == 0x81 && w[2] == 0x9f {
        3
    } else if w.len() >= 3 && w[0] == 0xe3 && w[1] == 0x80 && w[2] == 0x80 {
        3
    } else {
        0
    }
}

/// Whether `w` is white space alone: one White_Space code point after another, as UTF-8.
pub open spec fn all_white(w: Seq<u8>) -> bool
    decreases w.len(),
{
    if w.len() == 0 {
        true
    } else if white_space_len(w) == 0 {
        false
    } else {
        all_white(w.subrange(white_space_len(w), w.len() as int))
    }
}

/// Whether `line` is the Pulse pragma once `str::trim_end` takes the white space off its end.
pub open spec fn is_pragma_line(line: Seq<u8>) -> bool {
    starts_with(line, pragma()) && all_white(line.subrange(pragma().len() as int, line.len() as int))
}

/// Where the line of `s` that starts at `i` ends: right after its `\n`, or at the end of `s`.
pub open spec fn line_end(s: Seq<u8>, i: int) -> int
    decreases s.len() - i,
{
    if i < 0 || i >= s.len() {
        s.len() as int
    } else if s[i] == 0x0a {
        i + 1
    } else {
        line_end(s, i + 1)
    }
}

/// Whether a line starts at byte `i` of `s`, as `split_inclusive('\n')` cuts `s` into lines: at its start, or right
/// after a `\n`, and never at its end.
pub open spec fn line_start(s: Seq<u8>, i: int) -> bool {
    0 <= i < s.len() && (i == 0 || s[i - 1] == 0x0a)
}

/// Whether the line of `s` that starts at byte `i` is the Pulse pragma.
pub open spec fn pragma_line_at(s: Seq<u8>, i: int) -> bool {
    line_start(s, i) && is_pragma_line(s.subrange(i, line_end(s, i)))
}

proof fn lemma_line_end(s: Seq<u8>, i: int, k: int)
    requires
        0 <= i <= k <= s.len(),
        forall|t: int| i <= t < k ==> s[t] != 0x0a,
        k == s.len() || s[k] == 0x0a,
    ensures
        line_end(s, i) == (if k == s.len() { s.len() as int } else { k + 1 }),
    decreases k - i,
{
    if i < k {
        lemma_line_end(s, i + 1, k);
    }
}

/// How many bytes the white space that starts at byte `at` of `s`, and ends by `end`, takes, as `white_space_len`
/// reads it.
fn white_space_at(s: &[u8], at: usize, end: usize) -> (r: usize)
    requires
        at < end <= s@.len(),
    ensures
        r as int == white_space_len(s@.subrange(at as int, end as int)),
{
    let left = end - at;
    let b0 = s[at];
    if (0x09 <= b0 && b0 <= 0x0d) || b0 == 0x20 {
        return 1;
    }
    if left >= 2 && b0 == 0xc2 && (s[at + 1] == 0x85 || s[at + 1] == 0xa0) {
        return 2;
    }
    if left >= 3 {
        let b1 = s[at + 1];
        let b2 = s[at + 2];
        if (b0 == 0xe1 && b1 == 0x9a && b2 == 0x80) || (b0 == 0xe2 && b1 == 0x80 && ((0x80 <= b2 && b2 <= 0x8a) || b2
            == 0xa8 || b2 == 0xa9 || b2 == 0xaf)) || (b0 == 0xe2 && b1 == 0x81 && b2 == 0x9f) || (b0 == 0xe3 && b1
            == 0x80 && b2 == 0x80) {
            return 3;
        }
    }
    0
}

/// `all_white` reads `w` one white space code point at a time: `w` is white space alone exactly when what follows its
/// first code point is.
proof fn lemma_all_white_step(s: Seq<u8>, at: int, end: int, w: int)
    requires
        0 <= at < end <= s.len(),
        w == white_space_len(s.subrange(at, end)),
        w > 0,
    ensures
        all_white(s.subrange(at, end)) == all_white(s.subrange(at + w, end)),
{
    let seg = s.subrange(at, end);
    assert(seg.subrange(w, seg.len() as int) =~= s.subrange(at + w, end));
}

/// Whether the bytes of `s` from `from` to `end` are white space alone. It reads them one code point at a time, in a
/// loop, so its stack stays the same however long the white space is.
fn white_from(s: &[u8], from: usize, end: usize) -> (r: bool)
    requires
        from <= end <= s@.len(),
    ensures
        r == all_white(s@.subrange(from as int, end as int)),
{
    let mut at = from;
    while at < end
        invariant
            from <= at <= end <= s@.len(),
            all_white(s@.subrange(from as int, end as int)) == all_white(s@.subrange(at as int, end as int)),
        decreases end - at,
    {
        let w = white_space_at(s, at, end);
        if w == 0 {
            return false;
        }
        proof {
            lemma_all_white_step(s@, at as int, end as int, w as int);
        }
        at += w;
    }
    assert(s@.subrange(at as int, end as int).len() == 0);
    true
}

/// The byte where each line of `source` that is the Pulse pragma starts, in order: each line as `split_inclusive('\n')`
/// cuts it, whose `str::trim_end` is exactly `#lang-pulse`. `source` is read as its UTF-8 bytes.
pub fn pulse_pragma_lines(source: &str) -> (r: Vec<usize>)
    ensures
        // An F* file switches to Pulse on each line that is exactly #lang-pulse once white space is taken off its end, and on no other
        forall|k: int| 0 <= k < r@.len() ==> pragma_line_at(source.spec_bytes(), #[trigger] r@[k] as int),
        forall|k: int, l: int| 0 <= k < l < r@.len() ==> r@[k] < r@[l],
        forall|i: int| pragma_line_at(source.spec_bytes(), i) ==> r@.contains(i as usize),
{
    let s = source.as_bytes();
    let ghost src = s@;
    let mut found: Vec<usize> = Vec::new();
    let mut start: usize = 0;
    while start < s.len()
        invariant
            src == s@,
            start <= s@.len(),
            start == 0 || start == s@.len() || s@[start - 1] == 0x0a,
            forall|k: int| 0 <= k < found@.len() ==> pragma_line_at(src, #[trigger] found@[k] as int),
            forall|k: int| 0 <= k < found@.len() ==> #[trigger] found@[k] < start,
            forall|k: int, l: int| 0 <= k < l < found@.len() ==> found@[k] < found@[l],
            forall|i: int| 0 <= i < start && pragma_line_at(src, i) ==> found@.contains(i as usize),
        decreases s@.len() - start,
    {
        let mut k = start;
        while k < s.len() && s[k] != b'\n'
            invariant
                start <= k <= s@.len(),
                forall|t: int| start <= t < k ==> s@[t] != 0x0a,
            decreases s@.len() - k,
        {
            k += 1;
        }
        proof {
            lemma_line_end(src, start as int, k as int);
        }
        let end = if k < s.len() { k + 1 } else { k };
        let ghost line = src.subrange(start as int, end as int);
        let is_pragma = end - start >= 11 && starts_at(s, start, b"#lang-pulse") && white_from(s, start + 11, end);
        proof {
            reveal_byteslit(b"#lang-pulse");
            if end - start >= 11 {
                assert(line.subrange(11, line.len() as int) =~= src.subrange(start + 11, end as int));
                assert(line.subrange(0, 11) =~= src.subrange(start as int, src.len() as int).subrange(0, 11));
            }
        }
        let ghost before = found@;
        if is_pragma {
            found.push(start);
        }
        proof {
            assert(is_pragma == is_pragma_line(line));
            assert(line == src.subrange(start as int, line_end(src, start as int)));
            assert forall|i: int| 0 <= i < end && pragma_line_at(src, i) implies found@.contains(i as usize) by {
                if i >= start {
                    assert(i == start);
                    assert(found@[found@.len() - 1] == start);
                } else {
                    assert(before.contains(i as usize));
                    let j = choose|j: int| 0 <= j < before.len() && before[j] == i as usize;
                    assert(found@[j] == before[j]);
                }
            }
        }
        start = end;
    }
    found
}

} // verus!
