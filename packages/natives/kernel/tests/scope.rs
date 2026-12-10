//! The proof-oriented tests (SPOTs) of the search scope: Verus proves each from the contracts of `has_glob`,
//! `mentions_node_modules`, `glob_free_prefix` and `scope_of` alone, and `cargo test` runs it on the real code. Each
//! refuted one must fail to verify.

use pdd_kit_natives_kernel::scope::{glob_free_prefix, has_glob, mentions_node_modules, scope_of, Scope};
#[cfg(verus_only)]
use pdd_kit_natives_kernel::scope::{glob_byte, node_modules_at};
use vstd::prelude::*;
use vstd::pervasive::runtime_assert;
#[cfg(verus_only)]
use vstd::string::StringSliceAdditionalSpecFns;
#[cfg(verus_only)]
use vstd::string::{is_ascii, is_ascii_spec_bytes};
#[cfg(verus_only)]
use vstd::utf8::encode_utf8;

verus! {

/// pdd_spot: a target with * is a glob.
#[test]
fn spot_star_makes_a_glob() {
    proof {
        broadcast use is_ascii_spec_bytes;
        reveal_strlit("src/*.rs");
        assert("src/*.rs"@ =~= seq!['s', 'r', 'c', '/', '*', '.', 'r', 's']);
        assert(is_ascii("src/*.rs"));
        assert("src/*.rs".spec_bytes() =~= seq![0x73u8, 0x72u8, 0x63u8, 0x2fu8, 0x2au8, 0x2eu8, 0x72u8, 0x73u8]);
        assert(glob_byte("src/*.rs".spec_bytes()[4]));
    }
    runtime_assert(has_glob("src/*.rs"));
}

/// pdd_spot: a target with none of * ? [ { is no glob.
#[test]
fn spot_plain_path_is_no_glob() {
    proof {
        broadcast use is_ascii_spec_bytes;
        reveal_strlit("src/main.rs");
        assert("src/main.rs"@ =~= seq!['s', 'r', 'c', '/', 'm', 'a', 'i', 'n', '.', 'r', 's']);
        assert(is_ascii("src/main.rs"));
        assert("src/main.rs".spec_bytes() =~= seq![0x73u8, 0x72u8, 0x63u8, 0x2fu8, 0x6du8, 0x61u8, 0x69u8, 0x6eu8, 0x2eu8, 0x72u8, 0x73u8]);
    }
    runtime_assert(!has_glob("src/main.rs"));
}

/// pdd_refute: src/main.rs isn't a glob.
#[cfg(pdd_refute = "plain_path_is_a_glob")]
#[test]
fn refute_plain_path_is_a_glob() {
    proof {
        broadcast use is_ascii_spec_bytes;
        reveal_strlit("src/main.rs");
        assert("src/main.rs"@ =~= seq!['s', 'r', 'c', '/', 'm', 'a', 'i', 'n', '.', 'r', 's']);
        assert(is_ascii("src/main.rs"));
        assert("src/main.rs".spec_bytes() =~= seq![0x73u8, 0x72u8, 0x63u8, 0x2fu8, 0x6du8, 0x61u8, 0x69u8, 0x6eu8, 0x2eu8, 0x72u8, 0x73u8]);
    }
    runtime_assert(has_glob("src/main.rs"));
}

/// pdd_spot: a target with { is a glob.
#[test]
fn spot_brace_makes_a_glob() {
    proof {
        broadcast use is_ascii_spec_bytes;
        reveal_strlit("{a,b}.ts");
        assert("{a,b}.ts"@ =~= seq!['{', 'a', ',', 'b', '}', '.', 't', 's']);
        assert(is_ascii("{a,b}.ts"));
        assert("{a,b}.ts".spec_bytes() =~= seq![0x7bu8, 0x61u8, 0x2cu8, 0x62u8, 0x7du8, 0x2eu8, 0x74u8, 0x73u8]);
        assert(glob_byte("{a,b}.ts".spec_bytes()[0]));
    }
    runtime_assert(has_glob("{a,b}.ts"));
}

/// pdd_spot: a target with a node_modules part goes inside node_modules folders.
#[test]
fn spot_node_modules_part_is_named() {
    proof {
        broadcast use is_ascii_spec_bytes;
        reveal_strlit("a/node_modules/b");
        assert("a/node_modules/b"@ =~= seq!['a', '/', 'n', 'o', 'd', 'e', '_', 'm', 'o', 'd', 'u', 'l', 'e', 's', '/', 'b']);
        assert(is_ascii("a/node_modules/b"));
        assert("a/node_modules/b".spec_bytes() =~= seq![0x61u8, 0x2fu8, 0x6eu8, 0x6fu8, 0x64u8, 0x65u8, 0x5fu8, 0x6du8, 0x6fu8, 0x64u8, 0x75u8, 0x6cu8, 0x65u8, 0x73u8, 0x2fu8, 0x62u8]);
        reveal_byteslit(b"node_modules");
        assert(b"node_modules"@ =~= seq![0x6eu8, 0x6fu8, 0x64u8, 0x65u8, 0x5fu8, 0x6du8, 0x6fu8, 0x64u8, 0x75u8, 0x6cu8, 0x65u8, 0x73u8]);
        assert("a/node_modules/b".spec_bytes().subrange(2, 14) =~= b"node_modules"@);
        assert(node_modules_at("a/node_modules/b".spec_bytes(), 2));
    }
    runtime_assert(mentions_node_modules("a/node_modules/b"));
}

/// pdd_refute: a/node_modules/b names node_modules.
#[cfg(pdd_refute = "node_modules_part_is_missed")]
#[test]
fn refute_node_modules_part_is_missed() {
    proof {
        broadcast use is_ascii_spec_bytes;
        reveal_strlit("a/node_modules/b");
        assert("a/node_modules/b"@ =~= seq!['a', '/', 'n', 'o', 'd', 'e', '_', 'm', 'o', 'd', 'u', 'l', 'e', 's', '/', 'b']);
        assert(is_ascii("a/node_modules/b"));
        assert("a/node_modules/b".spec_bytes() =~= seq![0x61u8, 0x2fu8, 0x6eu8, 0x6fu8, 0x64u8, 0x65u8, 0x5fu8, 0x6du8, 0x6fu8, 0x64u8, 0x75u8, 0x6cu8, 0x65u8, 0x73u8, 0x2fu8, 0x62u8]);
        reveal_byteslit(b"node_modules");
        assert(b"node_modules"@ =~= seq![0x6eu8, 0x6fu8, 0x64u8, 0x65u8, 0x5fu8, 0x6du8, 0x6fu8, 0x64u8, 0x75u8, 0x6cu8, 0x65u8, 0x73u8]);
        assert("a/node_modules/b".spec_bytes().subrange(2, 14) =~= b"node_modules"@);
        assert(node_modules_at("a/node_modules/b".spec_bytes(), 2));
    }
    runtime_assert(!mentions_node_modules("a/node_modules/b"));
}

/// pdd_spot: a node_modules part after a backslash counts, as Windows writes paths.
#[test]
fn spot_backslash_separates_parts() {
    proof {
        broadcast use is_ascii_spec_bytes;
        reveal_strlit("a\\node_modules");
        assert("a\\node_modules"@ =~= seq!['a', '\\', 'n', 'o', 'd', 'e', '_', 'm', 'o', 'd', 'u', 'l', 'e', 's']);
        assert(is_ascii("a\\node_modules"));
        assert("a\\node_modules".spec_bytes() =~= seq![0x61u8, 0x5cu8, 0x6eu8, 0x6fu8, 0x64u8, 0x65u8, 0x5fu8, 0x6du8, 0x6fu8, 0x64u8, 0x75u8, 0x6cu8, 0x65u8, 0x73u8]);
        reveal_byteslit(b"node_modules");
        assert(b"node_modules"@ =~= seq![0x6eu8, 0x6fu8, 0x64u8, 0x65u8, 0x5fu8, 0x6du8, 0x6fu8, 0x64u8, 0x75u8, 0x6cu8, 0x65u8, 0x73u8]);
        assert("a\\node_modules".spec_bytes().subrange(2, 14) =~= b"node_modules"@);
        assert(node_modules_at("a\\node_modules".spec_bytes(), 2));
    }
    runtime_assert(mentions_node_modules("a\\node_modules"));
}

/// pdd_spot: node_modules2 is no node_modules part.
#[test]
fn spot_node_modules_as_a_prefix_is_no_part() {
    proof {
        broadcast use is_ascii_spec_bytes;
        reveal_strlit("node_modules2/x");
        assert("node_modules2/x"@ =~= seq!['n', 'o', 'd', 'e', '_', 'm', 'o', 'd', 'u', 'l', 'e', 's', '2', '/', 'x']);
        assert(is_ascii("node_modules2/x"));
        assert("node_modules2/x".spec_bytes() =~= seq![0x6eu8, 0x6fu8, 0x64u8, 0x65u8, 0x5fu8, 0x6du8, 0x6fu8, 0x64u8, 0x75u8, 0x6cu8, 0x65u8, 0x73u8, 0x32u8, 0x2fu8, 0x78u8]);
        reveal_byteslit(b"node_modules");
        assert(b"node_modules"@ =~= seq![0x6eu8, 0x6fu8, 0x64u8, 0x65u8, 0x5fu8, 0x6du8, 0x6fu8, 0x64u8, 0x75u8, 0x6cu8, 0x65u8, 0x73u8]);
        assert(!node_modules_at("node_modules2/x".spec_bytes(), 0));
        assert(!node_modules_at("node_modules2/x".spec_bytes(), 1));
        assert(!node_modules_at("node_modules2/x".spec_bytes(), 2));
        assert(!node_modules_at("node_modules2/x".spec_bytes(), 3));
    }
    runtime_assert(!mentions_node_modules("node_modules2/x"));
}

/// pdd_refute: node_modules2 isn't node_modules.
#[cfg(pdd_refute = "node_modules_as_a_prefix_is_a_part")]
#[test]
fn refute_node_modules_as_a_prefix_is_a_part() {
    proof {
        broadcast use is_ascii_spec_bytes;
        reveal_strlit("node_modules2/x");
        assert("node_modules2/x"@ =~= seq!['n', 'o', 'd', 'e', '_', 'm', 'o', 'd', 'u', 'l', 'e', 's', '2', '/', 'x']);
        assert(is_ascii("node_modules2/x"));
        assert("node_modules2/x".spec_bytes() =~= seq![0x6eu8, 0x6fu8, 0x64u8, 0x65u8, 0x5fu8, 0x6du8, 0x6fu8, 0x64u8, 0x75u8, 0x6cu8, 0x65u8, 0x73u8, 0x32u8, 0x2fu8, 0x78u8]);
        reveal_byteslit(b"node_modules");
        assert(b"node_modules"@ =~= seq![0x6eu8, 0x6fu8, 0x64u8, 0x65u8, 0x5fu8, 0x6du8, 0x6fu8, 0x64u8, 0x75u8, 0x6cu8, 0x65u8, 0x73u8]);
        assert(!node_modules_at("node_modules2/x".spec_bytes(), 0));
        assert(!node_modules_at("node_modules2/x".spec_bytes(), 1));
        assert(!node_modules_at("node_modules2/x".spec_bytes(), 2));
        assert(!node_modules_at("node_modules2/x".spec_bytes(), 3));
    }
    runtime_assert(mentions_node_modules("node_modules2/x"));
}

/// pdd_spot: an empty target is skipped.
#[test]
fn spot_empty_target_is_skipped() {
    proof {
        broadcast use is_ascii_spec_bytes;
        reveal_strlit("");
        assert(""@ =~= Seq::<char>::empty());
        assert(is_ascii(""));
        assert("".spec_bytes() =~= Seq::<u8>::empty());
    }
    let r = scope_of("");
    runtime_assert(matches!(r, Scope::Skip));
}

/// pdd_spot: a glob is searched under its base, outside node_modules folders.
#[test]
fn spot_glob_target_is_searched_under_its_base() {
    proof {
        broadcast use is_ascii_spec_bytes;
        reveal_strlit("src/**/*.rs");
        assert("src/**/*.rs"@ =~= seq!['s', 'r', 'c', '/', '*', '*', '/', '*', '.', 'r', 's']);
        assert(is_ascii("src/**/*.rs"));
        assert("src/**/*.rs".spec_bytes() =~= seq![0x73u8, 0x72u8, 0x63u8, 0x2fu8, 0x2au8, 0x2au8, 0x2fu8, 0x2au8, 0x2eu8, 0x72u8, 0x73u8]);
        assert(glob_byte("src/**/*.rs".spec_bytes()[4]));
    }
    let r = scope_of("src/**/*.rs");
    runtime_assert(matches!(r, Scope::Glob { node_modules: false }));
}

/// pdd_refute: src/**/*.rs isn't read as one file or folder.
#[cfg(pdd_refute = "glob_target_is_read_as_a_path")]
#[test]
fn refute_glob_target_is_read_as_a_path() {
    proof {
        broadcast use is_ascii_spec_bytes;
        reveal_strlit("src/**/*.rs");
        assert("src/**/*.rs"@ =~= seq!['s', 'r', 'c', '/', '*', '*', '/', '*', '.', 'r', 's']);
        assert(is_ascii("src/**/*.rs"));
        assert("src/**/*.rs".spec_bytes() =~= seq![0x73u8, 0x72u8, 0x63u8, 0x2fu8, 0x2au8, 0x2au8, 0x2fu8, 0x2au8, 0x2eu8, 0x72u8, 0x73u8]);
        assert(glob_byte("src/**/*.rs".spec_bytes()[4]));
    }
    let r = scope_of("src/**/*.rs");
    runtime_assert(matches!(r, Scope::Named { .. }));
}

/// pdd_spot: a target that is node_modules is searched as that folder, inside it.
#[test]
fn spot_node_modules_folder_is_searched_inside() {
    proof {
        broadcast use is_ascii_spec_bytes;
        reveal_strlit("node_modules");
        assert("node_modules"@ =~= seq!['n', 'o', 'd', 'e', '_', 'm', 'o', 'd', 'u', 'l', 'e', 's']);
        assert(is_ascii("node_modules"));
        assert("node_modules".spec_bytes() =~= seq![0x6eu8, 0x6fu8, 0x64u8, 0x65u8, 0x5fu8, 0x6du8, 0x6fu8, 0x64u8, 0x75u8, 0x6cu8, 0x65u8, 0x73u8]);
        reveal_byteslit(b"node_modules");
        assert(b"node_modules"@ =~= seq![0x6eu8, 0x6fu8, 0x64u8, 0x65u8, 0x5fu8, 0x6du8, 0x6fu8, 0x64u8, 0x75u8, 0x6cu8, 0x65u8, 0x73u8]);
        assert("node_modules".spec_bytes().subrange(0, 12) =~= b"node_modules"@);
        assert(node_modules_at("node_modules".spec_bytes(), 0));
    }
    let r = scope_of("node_modules");
    runtime_assert(matches!(r, Scope::Named { node_modules: true }));
}

/// pdd_refute: a target that is node_modules goes inside it.
#[cfg(pdd_refute = "node_modules_folder_is_searched_without_it")]
#[test]
fn refute_node_modules_folder_is_searched_without_it() {
    proof {
        broadcast use is_ascii_spec_bytes;
        reveal_strlit("node_modules");
        assert("node_modules"@ =~= seq!['n', 'o', 'd', 'e', '_', 'm', 'o', 'd', 'u', 'l', 'e', 's']);
        assert(is_ascii("node_modules"));
        assert("node_modules".spec_bytes() =~= seq![0x6eu8, 0x6fu8, 0x64u8, 0x65u8, 0x5fu8, 0x6du8, 0x6fu8, 0x64u8, 0x75u8, 0x6cu8, 0x65u8, 0x73u8]);
        reveal_byteslit(b"node_modules");
        assert(b"node_modules"@ =~= seq![0x6eu8, 0x6fu8, 0x64u8, 0x65u8, 0x5fu8, 0x6du8, 0x6fu8, 0x64u8, 0x75u8, 0x6cu8, 0x65u8, 0x73u8]);
        assert("node_modules".spec_bytes().subrange(0, 12) =~= b"node_modules"@);
        assert(node_modules_at("node_modules".spec_bytes(), 0));
    }
    let r = scope_of("node_modules");
    runtime_assert(matches!(r, Scope::Named { node_modules: false }));
}

/// pdd_spot: src/*.rs's base is src.
#[test]
fn spot_glob_base_stops_at_the_first_glob_part() {
    proof {
        broadcast use is_ascii_spec_bytes;
        reveal_strlit("src");
        assert("src"@ =~= seq!['s', 'r', 'c']);
        assert(is_ascii("src"));
        assert("src".spec_bytes() =~= seq![0x73u8, 0x72u8, 0x63u8]);
        reveal_strlit("*.rs");
        assert("*.rs"@ =~= seq!['*', '.', 'r', 's']);
        assert(is_ascii("*.rs"));
        assert("*.rs".spec_bytes() =~= seq![0x2au8, 0x2eu8, 0x72u8, 0x73u8]);
        assert(glob_byte("*.rs".spec_bytes()[0]));
    }
    let mut parts: Vec<String> = Vec::new();
    parts.push("src".to_owned());
    parts.push("*.rs".to_owned());
    let r = glob_free_prefix(parts.as_slice());
    proof {
        assert(parts@[0]@ == "src"@);
        assert(parts@[1]@ == "*.rs"@);
        assert(encode_utf8(parts@[0]@) == "src".spec_bytes());
        assert(encode_utf8(parts@[1]@) == "*.rs".spec_bytes());
    }
    runtime_assert(r == 1);
}

/// pdd_refute: src/*.rs's base isn't the whole path.
#[cfg(pdd_refute = "glob_base_takes_every_part")]
#[test]
fn refute_glob_base_takes_every_part() {
    proof {
        broadcast use is_ascii_spec_bytes;
        reveal_strlit("src");
        assert("src"@ =~= seq!['s', 'r', 'c']);
        assert(is_ascii("src"));
        assert("src".spec_bytes() =~= seq![0x73u8, 0x72u8, 0x63u8]);
        reveal_strlit("*.rs");
        assert("*.rs"@ =~= seq!['*', '.', 'r', 's']);
        assert(is_ascii("*.rs"));
        assert("*.rs".spec_bytes() =~= seq![0x2au8, 0x2eu8, 0x72u8, 0x73u8]);
        assert(glob_byte("*.rs".spec_bytes()[0]));
    }
    let mut parts: Vec<String> = Vec::new();
    parts.push("src".to_owned());
    parts.push("*.rs".to_owned());
    let r = glob_free_prefix(parts.as_slice());
    proof {
        assert(parts@[0]@ == "src"@);
        assert(parts@[1]@ == "*.rs"@);
        assert(encode_utf8(parts@[0]@) == "src".spec_bytes());
        assert(encode_utf8(parts@[1]@) == "*.rs".spec_bytes());
    }
    runtime_assert(r == 2);
}

/// pdd_spot: with no glob part, every part is the base.
#[test]
fn spot_glob_base_of_a_path_with_no_glob_is_every_part() {
    proof {
        broadcast use is_ascii_spec_bytes;
        reveal_strlit("src");
        assert("src"@ =~= seq!['s', 'r', 'c']);
        assert(is_ascii("src"));
        assert("src".spec_bytes() =~= seq![0x73u8, 0x72u8, 0x63u8]);
        reveal_strlit("lib");
        assert("lib"@ =~= seq!['l', 'i', 'b']);
        assert(is_ascii("lib"));
        assert("lib".spec_bytes() =~= seq![0x6cu8, 0x69u8, 0x62u8]);
    }
    let mut parts: Vec<String> = Vec::new();
    parts.push("src".to_owned());
    parts.push("lib".to_owned());
    let r = glob_free_prefix(parts.as_slice());
    proof {
        assert(parts@[0]@ == "src"@);
        assert(parts@[1]@ == "lib"@);
        assert(encode_utf8(parts@[0]@) == "src".spec_bytes());
        assert(encode_utf8(parts@[1]@) == "lib".spec_bytes());
    }
    runtime_assert(r == 2);
}

/// pdd_refute: src/lib's base keeps lib.
#[cfg(pdd_refute = "glob_base_of_a_path_with_no_glob_stops_early")]
#[test]
fn refute_glob_base_of_a_path_with_no_glob_stops_early() {
    proof {
        broadcast use is_ascii_spec_bytes;
        reveal_strlit("src");
        assert("src"@ =~= seq!['s', 'r', 'c']);
        assert(is_ascii("src"));
        assert("src".spec_bytes() =~= seq![0x73u8, 0x72u8, 0x63u8]);
        reveal_strlit("lib");
        assert("lib"@ =~= seq!['l', 'i', 'b']);
        assert(is_ascii("lib"));
        assert("lib".spec_bytes() =~= seq![0x6cu8, 0x69u8, 0x62u8]);
    }
    let mut parts: Vec<String> = Vec::new();
    parts.push("src".to_owned());
    parts.push("lib".to_owned());
    let r = glob_free_prefix(parts.as_slice());
    proof {
        assert(parts@[0]@ == "src"@);
        assert(parts@[1]@ == "lib"@);
        assert(encode_utf8(parts@[0]@) == "src".spec_bytes());
        assert(encode_utf8(parts@[1]@) == "lib".spec_bytes());
    }
    runtime_assert(r == 1);
}

} // verus!
