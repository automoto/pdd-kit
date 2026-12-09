//! Which text names one entry of a folder, for the writes `pdd-kit tool verus scaffold` makes one name at a time
//! through folder handles. Verus proves this function. It decides by the name's bytes alone: a name it accepts may
//! still be one a file system refuses.

use vstd::prelude::*;
#[cfg(verus_only)]
use vstd::string::StringSliceAdditionalSpecFns;

verus! {

/// A byte that no name of one folder entry may hold: `/` and NUL everywhere, and on Windows also `\` and `:`, which
/// names a stream of a file.
pub open spec fn refused_byte(byte: u8, windows: bool) -> bool {
    byte == 0x2f || byte == 0 || (windows && (byte == 0x5c || byte == 0x3a))
}

/// Whether the bytes `name` name one entry of a folder: not empty, not `.` or `..`, with no refused byte, and on
/// Windows with no `.` or space at the end, which Windows' own path handling drops but an open relative to a folder
/// handle keeps.
pub open spec fn names_one_entry(name: Seq<u8>, windows: bool) -> bool {
    &&& name.len() > 0
    &&& !(name.len() == 1 && name[0] == 0x2e)
    &&& !(name.len() == 2 && name[0] == 0x2e && name[1] == 0x2e)
    &&& forall|i: int| 0 <= i < name.len() ==> !refused_byte(#[trigger] name[i], windows)
    &&& !(windows && (name[name.len() - 1] == 0x2e || name[name.len() - 1] == 0x20))
}

/// Whether `part` names one entry of a folder, under Windows' rules when `windows` is set. `part` is read as its UTF-8
/// bytes.
pub fn is_one_name(part: &str, windows: bool) -> (r: bool)
    ensures
        // The one-name rule accepts a name only when it is one entry of a folder: not empty, . or .., with no / or NUL, and on Windows with no \ or : and no . or space at its end
        r == names_one_entry(part.spec_bytes(), windows),
{
    let bytes = part.as_bytes();
    let len = bytes.len();
    if len == 0 || (len == 1 && bytes[0] == b'.') || (len == 2 && bytes[0] == b'.' && bytes[1] == b'.') {
        return false;
    }
    let mut at = 0;
    while at < len
        invariant
            bytes@ == part.spec_bytes(),
            len == bytes@.len(),
            at <= len,
            forall|i: int| 0 <= i < at ==> !refused_byte(#[trigger] bytes@[i], windows),
        decreases len - at,
    {
        let byte = bytes[at];
        if byte == b'/' || byte == 0 || (windows && (byte == b'\\' || byte == b':')) {
            return false;
        }
        at += 1;
    }
    !(windows && (bytes[len - 1] == b'.' || bytes[len - 1] == b' '))
}

} // verus!
