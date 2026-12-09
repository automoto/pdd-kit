//! The proof-oriented tests (SPOTs) of the one-name rule: Verus proves each from is_one_name's contract alone, and
//! `cargo test` runs it on the real code. Each refuted one must fail to verify.

use pdd_kit_natives_kernel::contained::is_one_name;
#[cfg(verus_only)]
use vstd::string::StringSliceAdditionalSpecFns;
use vstd::prelude::*;
use vstd::pervasive::runtime_assert;
#[cfg(verus_only)]
use vstd::string::{is_ascii, is_ascii_spec_bytes};

verus! {

/// pdd_spot: a plain name is one entry everywhere.
#[test]
fn spot_plain_name() {
    proof {
        broadcast use is_ascii_spec_bytes;
        reveal_strlit("Cargo.toml");
        assert("Cargo.toml"@ =~= seq!['C', 'a', 'r', 'g', 'o', '.', 't', 'o', 'm', 'l']);
        assert(is_ascii("Cargo.toml"));
        assert("Cargo.toml".spec_bytes() =~= seq![0x43u8, 0x61u8, 0x72u8, 0x67u8, 0x6fu8, 0x2eu8, 0x74u8, 0x6fu8, 0x6du8, 0x6cu8]);
    }
    runtime_assert(is_one_name("Cargo.toml", false));
    runtime_assert(is_one_name("Cargo.toml", true));
}

/// pdd_spot: a name that starts with a dot or holds two dots inside is one entry.
#[test]
fn spot_dots_inside_a_name() {
    proof {
        broadcast use is_ascii_spec_bytes;
        reveal_strlit(".gitignore");
        assert(".gitignore"@ =~= seq!['.', 'g', 'i', 't', 'i', 'g', 'n', 'o', 'r', 'e']);
        assert(is_ascii(".gitignore"));
        assert(".gitignore".spec_bytes() =~= seq![0x2eu8, 0x67u8, 0x69u8, 0x74u8, 0x69u8, 0x67u8, 0x6eu8, 0x6fu8, 0x72u8, 0x65u8]);
        reveal_strlit("a..b");
        assert("a..b"@ =~= seq!['a', '.', '.', 'b']);
        assert(is_ascii("a..b"));
        assert("a..b".spec_bytes() =~= seq![0x61u8, 0x2eu8, 0x2eu8, 0x62u8]);
    }
    runtime_assert(is_one_name(".gitignore", true));
    runtime_assert(is_one_name("a..b", true));
}

/// pdd_spot: empty, . and .. aren't entries anywhere.
#[test]
fn spot_empty_dot_and_dot_dot() {
    proof {
        broadcast use is_ascii_spec_bytes;
        reveal_strlit("");
        assert(""@ =~= Seq::<char>::empty());
        assert(is_ascii(""));
        assert("".spec_bytes() =~= Seq::<u8>::empty());
        reveal_strlit(".");
        assert("."@ =~= seq!['.']);
        assert(is_ascii("."));
        assert(".".spec_bytes() =~= seq![0x2eu8]);
        reveal_strlit("..");
        assert(".."@ =~= seq!['.', '.']);
        assert(is_ascii(".."));
        assert("..".spec_bytes() =~= seq![0x2eu8, 0x2eu8]);
    }
    runtime_assert(!is_one_name("", false));
    runtime_assert(!is_one_name(".", false));
    runtime_assert(!is_one_name("..", false));
}

/// pdd_refute: .. doesn't name one entry.
#[cfg(pdd_refute = "dot_dot_is_a_name")]
#[test]
fn refute_dot_dot_is_a_name() {
    proof {
        broadcast use is_ascii_spec_bytes;
        reveal_strlit("..");
        assert(".."@ =~= seq!['.', '.']);
        assert(is_ascii(".."));
        assert("..".spec_bytes() =~= seq![0x2eu8, 0x2eu8]);
    }
    runtime_assert(is_one_name("..", false));
}

/// pdd_spot: a slash makes two names, on every system.
#[test]
fn spot_slash_is_refused() {
    proof {
        broadcast use is_ascii_spec_bytes;
        reveal_strlit("a/b");
        assert("a/b"@ =~= seq!['a', '/', 'b']);
        assert(is_ascii("a/b"));
        assert("a/b".spec_bytes() =~= seq![0x61u8, 0x2fu8, 0x62u8]);
    }
    runtime_assert(!is_one_name("a/b", false));
    runtime_assert(!is_one_name("a/b", true));
}

/// pdd_refute: a name with a slash isn't one entry.
#[cfg(pdd_refute = "slash_is_a_name")]
#[test]
fn refute_slash_is_a_name() {
    proof {
        broadcast use is_ascii_spec_bytes;
        reveal_strlit("a/b");
        assert("a/b"@ =~= seq!['a', '/', 'b']);
        assert(is_ascii("a/b"));
        assert("a/b".spec_bytes() =~= seq![0x61u8, 0x2fu8, 0x62u8]);
    }
    runtime_assert(is_one_name("a/b", false));
}

/// pdd_spot: a NUL byte is refused on every system.
#[test]
fn spot_nul_is_refused() {
    proof {
        broadcast use is_ascii_spec_bytes;
        reveal_strlit("a\0b");
        assert("a\0b"@ =~= seq!['a', '\0', 'b']);
        assert(is_ascii("a\0b"));
        assert("a\0b".spec_bytes() =~= seq![0x61u8, 0x00u8, 0x62u8]);
    }
    runtime_assert(!is_one_name("a\0b", false));
}

/// pdd_spot: a backslash and a colon are one entry outside Windows, and refused on Windows.
#[test]
fn spot_backslash_and_colon_depend_on_windows() {
    proof {
        broadcast use is_ascii_spec_bytes;
        reveal_strlit("a\\b");
        assert("a\\b"@ =~= seq!['a', '\\', 'b']);
        assert(is_ascii("a\\b"));
        assert("a\\b".spec_bytes() =~= seq![0x61u8, 0x5cu8, 0x62u8]);
        reveal_strlit("c:");
        assert("c:"@ =~= seq!['c', ':']);
        assert(is_ascii("c:"));
        assert("c:".spec_bytes() =~= seq![0x63u8, 0x3au8]);
    }
    runtime_assert(is_one_name("a\\b", false));
    runtime_assert(!is_one_name("a\\b", true));
    runtime_assert(is_one_name("c:", false));
    runtime_assert(!is_one_name("c:", true));
}

/// pdd_refute: on Windows a colon, which names a stream, isn't one entry.
#[cfg(pdd_refute = "windows_stream_is_a_name")]
#[test]
fn refute_windows_stream_is_a_name() {
    proof {
        broadcast use is_ascii_spec_bytes;
        reveal_strlit("file.rs:stream");
        assert("file.rs:stream"@ =~= seq!['f', 'i', 'l', 'e', '.', 'r', 's', ':', 's', 't', 'r', 'e', 'a', 'm']);
        assert(is_ascii("file.rs:stream"));
        assert("file.rs:stream".spec_bytes() =~= seq![0x66u8, 0x69u8, 0x6cu8, 0x65u8, 0x2eu8, 0x72u8, 0x73u8, 0x3au8, 0x73u8, 0x74u8, 0x72u8, 0x65u8, 0x61u8, 0x6du8]);
    }
    runtime_assert(is_one_name("file.rs:stream", true));
}

/// pdd_spot: a trailing dot or space is refused on Windows only.
#[test]
fn spot_trailing_dot_and_space_on_windows() {
    proof {
        broadcast use is_ascii_spec_bytes;
        reveal_strlit("name.");
        assert("name."@ =~= seq!['n', 'a', 'm', 'e', '.']);
        assert(is_ascii("name."));
        assert("name.".spec_bytes() =~= seq![0x6eu8, 0x61u8, 0x6du8, 0x65u8, 0x2eu8]);
        reveal_strlit("name ");
        assert("name "@ =~= seq!['n', 'a', 'm', 'e', ' ']);
        assert(is_ascii("name "));
        assert("name ".spec_bytes() =~= seq![0x6eu8, 0x61u8, 0x6du8, 0x65u8, 0x20u8]);
    }
    runtime_assert(!is_one_name("name.", true));
    runtime_assert(!is_one_name("name ", true));
    runtime_assert(is_one_name("name.", false));
    runtime_assert(is_one_name("name ", false));
}

/// pdd_refute: on Windows a name ending in a dot isn't one entry.
#[cfg(pdd_refute = "windows_trailing_dot_is_a_name")]
#[test]
fn refute_windows_trailing_dot_is_a_name() {
    proof {
        broadcast use is_ascii_spec_bytes;
        reveal_strlit("name.");
        assert("name."@ =~= seq!['n', 'a', 'm', 'e', '.']);
        assert(is_ascii("name."));
        assert("name.".spec_bytes() =~= seq![0x6eu8, 0x61u8, 0x6du8, 0x65u8, 0x2eu8]);
    }
    runtime_assert(is_one_name("name.", true));
}

} // verus!
