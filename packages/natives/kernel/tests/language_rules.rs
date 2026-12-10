//! The proof-oriented tests (SPOTs) of the language rule: Verus proves each from the contracts of `special_name`,
//! `extension_start`, `classify` and `pulse_pragma_lines` alone, and `cargo test` runs it on the real code. Each refuted
//! one must fail to verify.

use pdd_kit_natives_kernel::language_rules::{classify, extension_start, pulse_pragma_lines, special_name, Choice, Special};
#[cfg(verus_only)]
use pdd_kit_natives_kernel::language_rules::{all_white, is_pragma_line, line_end, line_start, pragma_line_at, white_space_len};
use vstd::prelude::*;
use vstd::pervasive::runtime_assert;
#[cfg(verus_only)]
use vstd::string::StringSliceAdditionalSpecFns;
#[cfg(verus_only)]
use vstd::string::{is_ascii, is_ascii_spec_bytes};
#[cfg(verus_only)]
use vstd::utf8::{encode_scalar, encode_utf8, encode_utf8_concat, is_ascii_chars, is_ascii_chars_encode_utf8};

verus! {

/// pdd_spot: a file named Makefile is a makefile, whatever its extension would say.
#[test]
fn spot_makefile_is_make() {
    proof {
        broadcast use is_ascii_spec_bytes;
        reveal_strlit("Makefile");
        assert("Makefile"@ =~= seq!['M', 'a', 'k', 'e', 'f', 'i', 'l', 'e']);
        assert(is_ascii("Makefile"));
        assert("Makefile".spec_bytes() =~= seq![0x4du8, 0x61u8, 0x6bu8, 0x65u8, 0x66u8, 0x69u8, 0x6cu8, 0x65u8]);
        reveal_byteslit(b"Makefile");
        assert(b"Makefile"@ =~= seq![0x4du8, 0x61u8, 0x6bu8, 0x65u8, 0x66u8, 0x69u8, 0x6cu8, 0x65u8]);
    }
    let r = special_name("Makefile");
    runtime_assert(matches!(r, Some(Special::Make)));
}

/// pdd_refute: Makefile isn't left to its extension.
#[cfg(pdd_refute = "makefile_has_no_special_name")]
#[test]
fn refute_makefile_has_no_special_name() {
    proof {
        broadcast use is_ascii_spec_bytes;
        reveal_strlit("Makefile");
        assert("Makefile"@ =~= seq!['M', 'a', 'k', 'e', 'f', 'i', 'l', 'e']);
        assert(is_ascii("Makefile"));
        assert("Makefile".spec_bytes() =~= seq![0x4du8, 0x61u8, 0x6bu8, 0x65u8, 0x66u8, 0x69u8, 0x6cu8, 0x65u8]);
        reveal_byteslit(b"Makefile");
        assert(b"Makefile"@ =~= seq![0x4du8, 0x61u8, 0x6bu8, 0x65u8, 0x66u8, 0x69u8, 0x6cu8, 0x65u8]);
    }
    let r = special_name("Makefile");
    runtime_assert(matches!(r, None));
}

/// pdd_spot: a shell's start-up file, named with its leading dot, is Bash.
#[test]
fn spot_dotted_shell_start_up_file_is_bash() {
    proof {
        broadcast use is_ascii_spec_bytes;
        reveal_strlit(".bashrc");
        assert(".bashrc"@ =~= seq!['.', 'b', 'a', 's', 'h', 'r', 'c']);
        assert(is_ascii(".bashrc"));
        assert(".bashrc".spec_bytes() =~= seq![0x2eu8, 0x62u8, 0x61u8, 0x73u8, 0x68u8, 0x72u8, 0x63u8]);
        reveal_byteslit(b"bashrc");
        assert(b"bashrc"@ =~= seq![0x62u8, 0x61u8, 0x73u8, 0x68u8, 0x72u8, 0x63u8]);
        assert(".bashrc".spec_bytes().subrange(1, 7) =~= b"bashrc"@);
    }
    let r = special_name(".bashrc");
    runtime_assert(matches!(r, Some(Special::Bash)));
}

/// pdd_refute: the leading dot doesn't hide a start-up file's name.
#[cfg(pdd_refute = "dotted_shell_start_up_file_is_not_bash")]
#[test]
fn refute_dotted_shell_start_up_file_is_not_bash() {
    proof {
        broadcast use is_ascii_spec_bytes;
        reveal_strlit(".bashrc");
        assert(".bashrc"@ =~= seq!['.', 'b', 'a', 's', 'h', 'r', 'c']);
        assert(is_ascii(".bashrc"));
        assert(".bashrc".spec_bytes() =~= seq![0x2eu8, 0x62u8, 0x61u8, 0x73u8, 0x68u8, 0x72u8, 0x63u8]);
        reveal_byteslit(b"bashrc");
        assert(b"bashrc"@ =~= seq![0x62u8, 0x61u8, 0x73u8, 0x68u8, 0x72u8, 0x63u8]);
        assert(".bashrc".spec_bytes().subrange(1, 7) =~= b"bashrc"@);
    }
    let r = special_name(".bashrc");
    runtime_assert(matches!(r, None));
}

/// pdd_spot: a name that starts with Dockerfile. is a Dockerfile.
#[test]
fn spot_dockerfile_with_a_suffix_is_docker() {
    proof {
        broadcast use is_ascii_spec_bytes;
        reveal_strlit("Dockerfile.dev");
        assert("Dockerfile.dev"@ =~= seq!['D', 'o', 'c', 'k', 'e', 'r', 'f', 'i', 'l', 'e', '.', 'd', 'e', 'v']);
        assert(is_ascii("Dockerfile.dev"));
        assert("Dockerfile.dev".spec_bytes() =~= seq![0x44u8, 0x6fu8, 0x63u8, 0x6bu8, 0x65u8, 0x72u8, 0x66u8, 0x69u8, 0x6cu8, 0x65u8, 0x2eu8, 0x64u8, 0x65u8, 0x76u8]);
        reveal_byteslit(b"Dockerfile.");
        assert(b"Dockerfile."@ =~= seq![0x44u8, 0x6fu8, 0x63u8, 0x6bu8, 0x65u8, 0x72u8, 0x66u8, 0x69u8, 0x6cu8, 0x65u8, 0x2eu8]);
        reveal_byteslit(b"CMakeLists.txt");
        assert(b"CMakeLists.txt"@ =~= seq![0x43u8, 0x4du8, 0x61u8, 0x6bu8, 0x65u8, 0x4cu8, 0x69u8, 0x73u8, 0x74u8, 0x73u8, 0x2eu8, 0x74u8, 0x78u8, 0x74u8]);
        assert("Dockerfile.dev".spec_bytes().subrange(0, 11) =~= b"Dockerfile."@);
    }
    let r = special_name("Dockerfile.dev");
    runtime_assert(matches!(r, Some(Special::Dockerfile)));
}

/// pdd_refute: Dockerfile.dev isn't left to its extension.
#[cfg(pdd_refute = "dockerfile_with_a_suffix_has_no_special_name")]
#[test]
fn refute_dockerfile_with_a_suffix_has_no_special_name() {
    proof {
        broadcast use is_ascii_spec_bytes;
        reveal_strlit("Dockerfile.dev");
        assert("Dockerfile.dev"@ =~= seq!['D', 'o', 'c', 'k', 'e', 'r', 'f', 'i', 'l', 'e', '.', 'd', 'e', 'v']);
        assert(is_ascii("Dockerfile.dev"));
        assert("Dockerfile.dev".spec_bytes() =~= seq![0x44u8, 0x6fu8, 0x63u8, 0x6bu8, 0x65u8, 0x72u8, 0x66u8, 0x69u8, 0x6cu8, 0x65u8, 0x2eu8, 0x64u8, 0x65u8, 0x76u8]);
        reveal_byteslit(b"Dockerfile.");
        assert(b"Dockerfile."@ =~= seq![0x44u8, 0x6fu8, 0x63u8, 0x6bu8, 0x65u8, 0x72u8, 0x66u8, 0x69u8, 0x6cu8, 0x65u8, 0x2eu8]);
        reveal_byteslit(b"CMakeLists.txt");
        assert(b"CMakeLists.txt"@ =~= seq![0x43u8, 0x4du8, 0x61u8, 0x6bu8, 0x65u8, 0x4cu8, 0x69u8, 0x73u8, 0x74u8, 0x73u8, 0x2eu8, 0x74u8, 0x78u8, 0x74u8]);
        assert("Dockerfile.dev".spec_bytes().subrange(0, 11) =~= b"Dockerfile."@);
    }
    let r = special_name("Dockerfile.dev");
    runtime_assert(matches!(r, None));
}

/// pdd_spot: a.tar.gz has the extension gz, after its last dot.
#[test]
fn spot_extension_starts_after_the_last_dot() {
    proof {
        broadcast use is_ascii_spec_bytes;
        reveal_strlit("a.tar.gz");
        assert("a.tar.gz"@ =~= seq!['a', '.', 't', 'a', 'r', '.', 'g', 'z']);
        assert(is_ascii("a.tar.gz"));
        assert("a.tar.gz".spec_bytes() =~= seq![0x61u8, 0x2eu8, 0x74u8, 0x61u8, 0x72u8, 0x2eu8, 0x67u8, 0x7au8]);
        assert("a.tar.gz".spec_bytes()[5] == 0x2eu8);
        assert("a.tar.gz".spec_bytes()[1] == 0x2eu8);
    }
    let r = extension_start("a.tar.gz");
    runtime_assert(matches!(r, Some(6)));
}

/// pdd_refute: a.tar.gz's extension isn't tar.gz.
#[cfg(pdd_refute = "extension_starts_after_the_first_dot")]
#[test]
fn refute_extension_starts_after_the_first_dot() {
    proof {
        broadcast use is_ascii_spec_bytes;
        reveal_strlit("a.tar.gz");
        assert("a.tar.gz"@ =~= seq!['a', '.', 't', 'a', 'r', '.', 'g', 'z']);
        assert(is_ascii("a.tar.gz"));
        assert("a.tar.gz".spec_bytes() =~= seq![0x61u8, 0x2eu8, 0x74u8, 0x61u8, 0x72u8, 0x2eu8, 0x67u8, 0x7au8]);
        assert("a.tar.gz".spec_bytes()[5] == 0x2eu8);
        assert("a.tar.gz".spec_bytes()[1] == 0x2eu8);
    }
    let r = extension_start("a.tar.gz");
    runtime_assert(matches!(r, Some(2)));
}

/// pdd_spot: a..b has the extension b, after the second dot.
#[test]
fn spot_extension_starts_after_the_last_of_two_dots() {
    proof {
        broadcast use is_ascii_spec_bytes;
        reveal_strlit("a..b");
        assert("a..b"@ =~= seq!['a', '.', '.', 'b']);
        assert(is_ascii("a..b"));
        assert("a..b".spec_bytes() =~= seq![0x61u8, 0x2eu8, 0x2eu8, 0x62u8]);
        assert("a..b".spec_bytes()[1] == 0x2eu8);
        assert("a..b".spec_bytes()[2] == 0x2eu8);
    }
    let r = extension_start("a..b");
    runtime_assert(matches!(r, Some(3)));
}

/// pdd_refute: a..b's extension isn't .b.
#[cfg(pdd_refute = "extension_starts_at_the_last_of_two_dots")]
#[test]
fn refute_extension_starts_at_the_last_of_two_dots() {
    proof {
        broadcast use is_ascii_spec_bytes;
        reveal_strlit("a..b");
        assert("a..b"@ =~= seq!['a', '.', '.', 'b']);
        assert(is_ascii("a..b"));
        assert("a..b".spec_bytes() =~= seq![0x61u8, 0x2eu8, 0x2eu8, 0x62u8]);
        assert("a..b".spec_bytes()[1] == 0x2eu8);
        assert("a..b".spec_bytes()[2] == 0x2eu8);
    }
    let r = extension_start("a..b");
    runtime_assert(matches!(r, Some(2)));
}

/// pdd_spot: .bashrc, whose one dot starts it, has no extension.
#[test]
fn spot_leading_dot_alone_gives_no_extension() {
    proof {
        broadcast use is_ascii_spec_bytes;
        reveal_strlit(".bashrc");
        assert(".bashrc"@ =~= seq!['.', 'b', 'a', 's', 'h', 'r', 'c']);
        assert(is_ascii(".bashrc"));
        assert(".bashrc".spec_bytes() =~= seq![0x2eu8, 0x62u8, 0x61u8, 0x73u8, 0x68u8, 0x72u8, 0x63u8]);
    }
    let r = extension_start(".bashrc");
    runtime_assert(matches!(r, None));
}

/// pdd_spot: foo. has an empty extension, after its dot.
#[test]
fn spot_trailing_dot_gives_an_empty_extension() {
    proof {
        broadcast use is_ascii_spec_bytes;
        reveal_strlit("foo.");
        assert("foo."@ =~= seq!['f', 'o', 'o', '.']);
        assert(is_ascii("foo."));
        assert("foo.".spec_bytes() =~= seq![0x66u8, 0x6fu8, 0x6fu8, 0x2eu8]);
        assert("foo.".spec_bytes()[3] == 0x2eu8);
    }
    let r = extension_start("foo.");
    runtime_assert(matches!(r, Some(4)));
}

/// pdd_spot: .. has no extension.
#[test]
fn spot_dot_dot_has_no_extension() {
    proof {
        broadcast use is_ascii_spec_bytes;
        reveal_strlit("..");
        assert(".."@ =~= seq!['.', '.']);
        assert(is_ascii(".."));
        assert("..".spec_bytes() =~= seq![0x2eu8, 0x2eu8]);
        reveal_byteslit(b"..");
        assert(b".."@ =~= seq![0x2eu8, 0x2eu8]);
    }
    let r = extension_start("..");
    runtime_assert(matches!(r, None));
}

/// pdd_refute: .. isn't read as a name with an empty extension after its last dot.
#[cfg(pdd_refute = "dot_dot_has_an_empty_extension")]
#[test]
fn refute_dot_dot_has_an_empty_extension() {
    proof {
        broadcast use is_ascii_spec_bytes;
        reveal_strlit("..");
        assert(".."@ =~= seq!['.', '.']);
        assert(is_ascii(".."));
        assert("..".spec_bytes() =~= seq![0x2eu8, 0x2eu8]);
        reveal_byteslit(b"..");
        assert(b".."@ =~= seq![0x2eu8, 0x2eu8]);
    }
    let r = extension_start("..");
    runtime_assert(matches!(r, Some(2)));
}

/// pdd_spot: Makefile is decided by its name.
#[test]
fn spot_special_name_wins_over_extension() {
    proof {
        broadcast use is_ascii_spec_bytes;
        reveal_strlit("Makefile");
        assert("Makefile"@ =~= seq!['M', 'a', 'k', 'e', 'f', 'i', 'l', 'e']);
        assert(is_ascii("Makefile"));
        assert("Makefile".spec_bytes() =~= seq![0x4du8, 0x61u8, 0x6bu8, 0x65u8, 0x66u8, 0x69u8, 0x6cu8, 0x65u8]);
        reveal_byteslit(b"Makefile");
        assert(b"Makefile"@ =~= seq![0x4du8, 0x61u8, 0x6bu8, 0x65u8, 0x66u8, 0x69u8, 0x6cu8, 0x65u8]);
    }
    let r = classify("Makefile");
    runtime_assert(matches!(r, Choice::Special(Special::Make)));
}

/// pdd_spot: main.rs is decided by its extension rs.
#[test]
fn spot_extension_decides_a_plain_name() {
    proof {
        broadcast use is_ascii_spec_bytes;
        reveal_strlit("main.rs");
        assert("main.rs"@ =~= seq!['m', 'a', 'i', 'n', '.', 'r', 's']);
        assert(is_ascii("main.rs"));
        assert("main.rs".spec_bytes() =~= seq![0x6du8, 0x61u8, 0x69u8, 0x6eu8, 0x2eu8, 0x72u8, 0x73u8]);
        reveal_byteslit(b"zlogout");
        assert(b"zlogout"@ =~= seq![0x7au8, 0x6cu8, 0x6fu8, 0x67u8, 0x6fu8, 0x75u8, 0x74u8]);
        reveal_byteslit(b"profile");
        assert(b"profile"@ =~= seq![0x70u8, 0x72u8, 0x6fu8, 0x66u8, 0x69u8, 0x6cu8, 0x65u8]);
        assert("main.rs".spec_bytes()[4] == 0x2eu8);
    }
    let r = classify("main.rs");
    runtime_assert(matches!(r, Choice::Extension(5)));
}

/// pdd_refute: main.rs isn't left without a language.
#[cfg(pdd_refute = "plain_name_has_no_language")]
#[test]
fn refute_plain_name_has_no_language() {
    proof {
        broadcast use is_ascii_spec_bytes;
        reveal_strlit("main.rs");
        assert("main.rs"@ =~= seq!['m', 'a', 'i', 'n', '.', 'r', 's']);
        assert(is_ascii("main.rs"));
        assert("main.rs".spec_bytes() =~= seq![0x6du8, 0x61u8, 0x69u8, 0x6eu8, 0x2eu8, 0x72u8, 0x73u8]);
        reveal_byteslit(b"zlogout");
        assert(b"zlogout"@ =~= seq![0x7au8, 0x6cu8, 0x6fu8, 0x67u8, 0x6fu8, 0x75u8, 0x74u8]);
        reveal_byteslit(b"profile");
        assert(b"profile"@ =~= seq![0x70u8, 0x72u8, 0x6fu8, 0x66u8, 0x69u8, 0x6cu8, 0x65u8]);
        assert("main.rs".spec_bytes()[4] == 0x2eu8);
    }
    let r = classify("main.rs");
    runtime_assert(matches!(r, Choice::Neither));
}

/// pdd_spot: a first line that is #lang-pulse switches the file to Pulse there.
#[test]
fn spot_pragma_on_the_first_line_is_found() {
    proof {
        broadcast use is_ascii_spec_bytes;
        reveal_strlit("#lang-pulse\nlet x\n");
        assert("#lang-pulse\nlet x\n"@ =~= seq!['#', 'l', 'a', 'n', 'g', '-', 'p', 'u', 'l', 's', 'e', '\n', 'l', 'e', 't', ' ', 'x', '\n']);
        assert(is_ascii("#lang-pulse\nlet x\n"));
        assert("#lang-pulse\nlet x\n".spec_bytes() =~= seq![0x23u8, 0x6cu8, 0x61u8, 0x6eu8, 0x67u8, 0x2du8, 0x70u8, 0x75u8, 0x6cu8, 0x73u8, 0x65u8, 0x0au8, 0x6cu8, 0x65u8, 0x74u8, 0x20u8, 0x78u8, 0x0au8]);
        reveal_byteslit(b"#lang-pulse");
        assert(b"#lang-pulse"@ =~= seq![0x23u8, 0x6cu8, 0x61u8, 0x6eu8, 0x67u8, 0x2du8, 0x70u8, 0x75u8, 0x6cu8, 0x73u8, 0x65u8]);
    }
    let r = pulse_pragma_lines("#lang-pulse\nlet x\n");
    proof {
        let s = "#lang-pulse\nlet x\n".spec_bytes();
        reveal_with_fuel(line_end, 20);
        reveal_with_fuel(all_white, 6);
        assert(s.subrange(0, line_end(s, 0)).subrange(0, 11) =~= b"#lang-pulse"@);
        assert(pragma_line_at(s, 0));
        assert(r@.contains(0usize));
        let j = choose|j: int| 0 <= j < r@.len() && r@[j] == 0usize;
        if j > 0 {
            assert(r@[0] < r@[j]);
        }
    }
    runtime_assert(r.len() >= 1 && r[0] == 0);
}

/// pdd_spot: white space after #lang-pulse doesn't hide the pragma.
#[test]
fn spot_pragma_with_white_space_at_its_end_is_found() {
    proof {
        broadcast use is_ascii_spec_bytes;
        reveal_strlit("#lang-pulse \t\r\n");
        assert("#lang-pulse \t\r\n"@ =~= seq!['#', 'l', 'a', 'n', 'g', '-', 'p', 'u', 'l', 's', 'e', ' ', '\t', '\r', '\n']);
        assert(is_ascii("#lang-pulse \t\r\n"));
        assert("#lang-pulse \t\r\n".spec_bytes() =~= seq![0x23u8, 0x6cu8, 0x61u8, 0x6eu8, 0x67u8, 0x2du8, 0x70u8, 0x75u8, 0x6cu8, 0x73u8, 0x65u8, 0x20u8, 0x09u8, 0x0du8, 0x0au8]);
        reveal_byteslit(b"#lang-pulse");
        assert(b"#lang-pulse"@ =~= seq![0x23u8, 0x6cu8, 0x61u8, 0x6eu8, 0x67u8, 0x2du8, 0x70u8, 0x75u8, 0x6cu8, 0x73u8, 0x65u8]);
    }
    let r = pulse_pragma_lines("#lang-pulse \t\r\n");
    proof {
        let s = "#lang-pulse \t\r\n".spec_bytes();
        reveal_with_fuel(line_end, 17);
        reveal_with_fuel(all_white, 6);
        assert(s.subrange(0, line_end(s, 0)).subrange(0, 11) =~= b"#lang-pulse"@);
        assert(pragma_line_at(s, 0));
        assert(r@.contains(0usize));
        let j = choose|j: int| 0 <= j < r@.len() && r@[j] == 0usize;
        if j > 0 {
            assert(r@[0] < r@[j]);
        }
    }
    runtime_assert(r.len() >= 1 && r[0] == 0);
}

/// pdd_refute: #lang-pulse with white space after it is still the pragma.
#[cfg(pdd_refute = "pragma_with_white_space_at_its_end_is_missed")]
#[test]
fn refute_pragma_with_white_space_at_its_end_is_missed() {
    proof {
        broadcast use is_ascii_spec_bytes;
        reveal_strlit("#lang-pulse \t\r\n");
        assert("#lang-pulse \t\r\n"@ =~= seq!['#', 'l', 'a', 'n', 'g', '-', 'p', 'u', 'l', 's', 'e', ' ', '\t', '\r', '\n']);
        assert(is_ascii("#lang-pulse \t\r\n"));
        assert("#lang-pulse \t\r\n".spec_bytes() =~= seq![0x23u8, 0x6cu8, 0x61u8, 0x6eu8, 0x67u8, 0x2du8, 0x70u8, 0x75u8, 0x6cu8, 0x73u8, 0x65u8, 0x20u8, 0x09u8, 0x0du8, 0x0au8]);
        reveal_byteslit(b"#lang-pulse");
        assert(b"#lang-pulse"@ =~= seq![0x23u8, 0x6cu8, 0x61u8, 0x6eu8, 0x67u8, 0x2du8, 0x70u8, 0x75u8, 0x6cu8, 0x73u8, 0x65u8]);
    }
    let r = pulse_pragma_lines("#lang-pulse \t\r\n");
    runtime_assert(r.len() == 0 || r[0] != 0);
}

/// pdd_spot: a pragma on the second line is found where that line starts.
#[test]
fn spot_pragma_after_another_line_is_found_there() {
    proof {
        broadcast use is_ascii_spec_bytes;
        reveal_strlit("x\n#lang-pulse\n");
        assert("x\n#lang-pulse\n"@ =~= seq!['x', '\n', '#', 'l', 'a', 'n', 'g', '-', 'p', 'u', 'l', 's', 'e', '\n']);
        assert(is_ascii("x\n#lang-pulse\n"));
        assert("x\n#lang-pulse\n".spec_bytes() =~= seq![0x78u8, 0x0au8, 0x23u8, 0x6cu8, 0x61u8, 0x6eu8, 0x67u8, 0x2du8, 0x70u8, 0x75u8, 0x6cu8, 0x73u8, 0x65u8, 0x0au8]);
        reveal_byteslit(b"#lang-pulse");
        assert(b"#lang-pulse"@ =~= seq![0x23u8, 0x6cu8, 0x61u8, 0x6eu8, 0x67u8, 0x2du8, 0x70u8, 0x75u8, 0x6cu8, 0x73u8, 0x65u8]);
    }
    let r = pulse_pragma_lines("x\n#lang-pulse\n");
    proof {
        let s = "x\n#lang-pulse\n".spec_bytes();
        reveal_with_fuel(line_end, 16);
        reveal_with_fuel(all_white, 3);
        assert(s.subrange(2, line_end(s, 2)).subrange(0, 11) =~= b"#lang-pulse"@);
        assert(pragma_line_at(s, 2));
        assert(!pragma_line_at(s, 0));
        assert(!pragma_line_at(s, 1));
        assert(r@.contains(2usize));
        let j = choose|j: int| 0 <= j < r@.len() && r@[j] == 2usize;
        if j > 0 {
            assert(r@[0] < r@[j]);
            assert(pragma_line_at(s, r@[0] as int));
        }
    }
    runtime_assert(r.len() >= 1 && r[0] == 2);
}

/// pdd_spot: #lang-pulse with more text after it is no pragma.
#[test]
fn spot_text_after_the_pragma_keeps_the_line_f_star() {
    proof {
        broadcast use is_ascii_spec_bytes;
        reveal_strlit("#lang-pulse x");
        assert("#lang-pulse x"@ =~= seq!['#', 'l', 'a', 'n', 'g', '-', 'p', 'u', 'l', 's', 'e', ' ', 'x']);
        assert(is_ascii("#lang-pulse x"));
        assert("#lang-pulse x".spec_bytes() =~= seq![0x23u8, 0x6cu8, 0x61u8, 0x6eu8, 0x67u8, 0x2du8, 0x70u8, 0x75u8, 0x6cu8, 0x73u8, 0x65u8, 0x20u8, 0x78u8]);
        reveal_byteslit(b"#lang-pulse");
        assert(b"#lang-pulse"@ =~= seq![0x23u8, 0x6cu8, 0x61u8, 0x6eu8, 0x67u8, 0x2du8, 0x70u8, 0x75u8, 0x6cu8, 0x73u8, 0x65u8]);
    }
    let r = pulse_pragma_lines("#lang-pulse x");
    proof {
        let s = "#lang-pulse x".spec_bytes();
        reveal_with_fuel(line_end, 15);
        reveal_with_fuel(all_white, 3);
        assert(s.subrange(0, line_end(s, 0)).subrange(11, 13) =~= seq![0x20u8, 0x78u8]);
        assert(seq![0x20u8, 0x78u8].subrange(1, 2) =~= seq![0x78u8]);
        assert(!pragma_line_at(s, 0));
        if r@.len() > 0 && r@[0] == 0 {
            assert(pragma_line_at(s, r@[0] as int));
        }
    }
    runtime_assert(r.len() == 0 || r[0] != 0);
}

/// pdd_refute: #lang-pulse x doesn't switch the file to Pulse.
#[cfg(pdd_refute = "text_after_the_pragma_switches_to_pulse")]
#[test]
fn refute_text_after_the_pragma_switches_to_pulse() {
    proof {
        broadcast use is_ascii_spec_bytes;
        reveal_strlit("#lang-pulse x");
        assert("#lang-pulse x"@ =~= seq!['#', 'l', 'a', 'n', 'g', '-', 'p', 'u', 'l', 's', 'e', ' ', 'x']);
        assert(is_ascii("#lang-pulse x"));
        assert("#lang-pulse x".spec_bytes() =~= seq![0x23u8, 0x6cu8, 0x61u8, 0x6eu8, 0x67u8, 0x2du8, 0x70u8, 0x75u8, 0x6cu8, 0x73u8, 0x65u8, 0x20u8, 0x78u8]);
        reveal_byteslit(b"#lang-pulse");
        assert(b"#lang-pulse"@ =~= seq![0x23u8, 0x6cu8, 0x61u8, 0x6eu8, 0x67u8, 0x2du8, 0x70u8, 0x75u8, 0x6cu8, 0x73u8, 0x65u8]);
    }
    let r = pulse_pragma_lines("#lang-pulse x");
    runtime_assert(r.len() >= 1 && r[0] == 0);
}

/// pdd_spot: #lang-pulse after indentation is no pragma.
#[test]
fn spot_indented_pragma_keeps_the_line_f_star() {
    proof {
        broadcast use is_ascii_spec_bytes;
        reveal_strlit("  #lang-pulse\n");
        assert("  #lang-pulse\n"@ =~= seq![' ', ' ', '#', 'l', 'a', 'n', 'g', '-', 'p', 'u', 'l', 's', 'e', '\n']);
        assert(is_ascii("  #lang-pulse\n"));
        assert("  #lang-pulse\n".spec_bytes() =~= seq![0x20u8, 0x20u8, 0x23u8, 0x6cu8, 0x61u8, 0x6eu8, 0x67u8, 0x2du8, 0x70u8, 0x75u8, 0x6cu8, 0x73u8, 0x65u8, 0x0au8]);
    }
    let r = pulse_pragma_lines("  #lang-pulse\n");
    proof {
        let s = "  #lang-pulse\n".spec_bytes();
        reveal_with_fuel(line_end, 16);
        assert(!pragma_line_at(s, 0));
        if r@.len() > 0 && r@[0] == 0 {
            assert(pragma_line_at(s, r@[0] as int));
        }
    }
    runtime_assert(r.len() == 0 || r[0] != 0);
}

/// pdd_refute: indentation before #lang-pulse keeps it from being the pragma.
#[cfg(pdd_refute = "indented_pragma_switches_to_pulse")]
#[test]
fn refute_indented_pragma_switches_to_pulse() {
    proof {
        broadcast use is_ascii_spec_bytes;
        reveal_strlit("  #lang-pulse\n");
        assert("  #lang-pulse\n"@ =~= seq![' ', ' ', '#', 'l', 'a', 'n', 'g', '-', 'p', 'u', 'l', 's', 'e', '\n']);
        assert(is_ascii("  #lang-pulse\n"));
        assert("  #lang-pulse\n".spec_bytes() =~= seq![0x20u8, 0x20u8, 0x23u8, 0x6cu8, 0x61u8, 0x6eu8, 0x67u8, 0x2du8, 0x70u8, 0x75u8, 0x6cu8, 0x73u8, 0x65u8, 0x0au8]);
    }
    let r = pulse_pragma_lines("  #lang-pulse\n");
    runtime_assert(r.len() >= 1 && r[0] == 0);
}

/// pdd_spot: two pragma lines are found at their starts, in order.
#[test]
fn spot_each_pragma_line_is_found_in_order() {
    proof {
        broadcast use is_ascii_spec_bytes;
        reveal_strlit("#lang-pulse\n#lang-pulse\n");
        assert("#lang-pulse\n#lang-pulse\n"@ =~= seq!['#', 'l', 'a', 'n', 'g', '-', 'p', 'u', 'l', 's', 'e', '\n', '#', 'l', 'a', 'n', 'g', '-', 'p', 'u', 'l', 's', 'e', '\n']);
        assert(is_ascii("#lang-pulse\n#lang-pulse\n"));
        assert("#lang-pulse\n#lang-pulse\n".spec_bytes() =~= seq![0x23u8, 0x6cu8, 0x61u8, 0x6eu8, 0x67u8, 0x2du8, 0x70u8, 0x75u8, 0x6cu8, 0x73u8, 0x65u8, 0x0au8, 0x23u8, 0x6cu8, 0x61u8, 0x6eu8, 0x67u8, 0x2du8, 0x70u8, 0x75u8, 0x6cu8, 0x73u8, 0x65u8, 0x0au8]);
        reveal_byteslit(b"#lang-pulse");
        assert(b"#lang-pulse"@ =~= seq![0x23u8, 0x6cu8, 0x61u8, 0x6eu8, 0x67u8, 0x2du8, 0x70u8, 0x75u8, 0x6cu8, 0x73u8, 0x65u8]);
    }
    let r = pulse_pragma_lines("#lang-pulse\n#lang-pulse\n");
    proof {
        let s = "#lang-pulse\n#lang-pulse\n".spec_bytes();
        reveal_with_fuel(line_end, 26);
        reveal_with_fuel(all_white, 3);
        assert(s.subrange(0, line_end(s, 0)).subrange(0, 11) =~= b"#lang-pulse"@);
        assert(s.subrange(12, line_end(s, 12)).subrange(0, 11) =~= b"#lang-pulse"@);
        assert(pragma_line_at(s, 0));
        assert(pragma_line_at(s, 12));
        assert(r@.contains(0usize));
        assert(r@.contains(12usize));
        let j = choose|j: int| 0 <= j < r@.len() && r@[j] == 0usize;
        if j > 0 {
            assert(r@[0] < r@[j]);
        }
        let k = choose|k: int| 0 <= k < r@.len() && r@[k] == 12usize;
        assert(k > 0);
        if k > 1 {
            assert(r@[1] < r@[k]);
        }
        assert(0 < r@[1]);
        assert(pragma_line_at(s, r@[1] as int));
        assert(forall|t: int| 0 <= t < 11 ==> s[t] != 0x0au8);
    }
    runtime_assert(r.len() >= 2 && r[0] == 0 && r[1] == 12);
}

/// pdd_refute: the second pragma line is found too.
#[cfg(pdd_refute = "second_pragma_line_is_missed")]
#[test]
fn refute_second_pragma_line_is_missed() {
    proof {
        broadcast use is_ascii_spec_bytes;
        reveal_strlit("#lang-pulse\n#lang-pulse\n");
        assert("#lang-pulse\n#lang-pulse\n"@ =~= seq!['#', 'l', 'a', 'n', 'g', '-', 'p', 'u', 'l', 's', 'e', '\n', '#', 'l', 'a', 'n', 'g', '-', 'p', 'u', 'l', 's', 'e', '\n']);
        assert(is_ascii("#lang-pulse\n#lang-pulse\n"));
        assert("#lang-pulse\n#lang-pulse\n".spec_bytes() =~= seq![0x23u8, 0x6cu8, 0x61u8, 0x6eu8, 0x67u8, 0x2du8, 0x70u8, 0x75u8, 0x6cu8, 0x73u8, 0x65u8, 0x0au8, 0x23u8, 0x6cu8, 0x61u8, 0x6eu8, 0x67u8, 0x2du8, 0x70u8, 0x75u8, 0x6cu8, 0x73u8, 0x65u8, 0x0au8]);
        reveal_byteslit(b"#lang-pulse");
        assert(b"#lang-pulse"@ =~= seq![0x23u8, 0x6cu8, 0x61u8, 0x6eu8, 0x67u8, 0x2du8, 0x70u8, 0x75u8, 0x6cu8, 0x73u8, 0x65u8]);
    }
    let r = pulse_pragma_lines("#lang-pulse\n#lang-pulse\n");
    runtime_assert(r.len() == 1);
}

/// pdd_spot: an ideographic space, U+3000, after #lang-pulse is white space, as str::trim_end reads it.
#[test]
fn spot_unicode_white_space_after_the_pragma_is_white_space() {
    proof {
        reveal_strlit("#lang-pulse\u{3000}\n");
        let c = "#lang-pulse\u{3000}\n"@;
        let a = seq!['#', 'l', 'a', 'n', 'g', '-', 'p', 'u', 'l', 's', 'e'];
        assert(c =~= a + seq!['\u{3000}'] + seq!['\n']);
        assert(is_ascii_chars(a));
        is_ascii_chars_encode_utf8(a);
        assert(encode_utf8(a) =~= seq![0x23u8, 0x6cu8, 0x61u8, 0x6eu8, 0x67u8, 0x2du8, 0x70u8, 0x75u8, 0x6cu8, 0x73u8, 0x65u8]);
        assert(('\u{3000}' as u32) == 0x3000u32);
        assert((0xE0u8 | ((0x3000u32 >> 12u32) & 0x0Fu32) as u8) == 0xe3u8) by (bit_vector);
        assert((0x80u8 | ((0x3000u32 >> 6u32) & 0x3Fu32) as u8) == 0x80u8) by (bit_vector);
        assert((0x80u8 | (0x3000u32 & 0x3Fu32) as u8) == 0x80u8) by (bit_vector);
        assert(encode_scalar(0x3000u32) =~= seq![0xe3u8, 0x80u8, 0x80u8]);
        reveal_with_fuel(encode_utf8, 2);
        assert(('\n' as u32) == 0x0au32);
        assert(((0x0au32 & 0x7Fu32) as u8) == 0x0au8) by (bit_vector);
        assert(encode_scalar(0x0au32) =~= seq![0x0au8]);
        assert(seq!['\u{3000}'].drop_first() =~= Seq::<char>::empty());
        assert(encode_utf8(seq!['\u{3000}']) =~= seq![0xe3u8, 0x80u8, 0x80u8]);
        assert(seq!['\n'].drop_first() =~= Seq::<char>::empty());
        assert(encode_utf8(seq!['\n']) =~= seq![0x0au8]);
        encode_utf8_concat(a + seq!['\u{3000}'], seq!['\n']);
        encode_utf8_concat(a, seq!['\u{3000}']);
        assert("#lang-pulse\u{3000}\n".spec_bytes() =~= seq![0x23u8, 0x6cu8, 0x61u8, 0x6eu8, 0x67u8, 0x2du8, 0x70u8, 0x75u8, 0x6cu8, 0x73u8, 0x65u8, 0xe3u8, 0x80u8, 0x80u8, 0x0au8]);
        reveal_byteslit(b"#lang-pulse");
        assert(b"#lang-pulse"@ =~= seq![0x23u8, 0x6cu8, 0x61u8, 0x6eu8, 0x67u8, 0x2du8, 0x70u8, 0x75u8, 0x6cu8, 0x73u8, 0x65u8]);
    }
    let r = pulse_pragma_lines("#lang-pulse\u{3000}\n");
    proof {
        let s = "#lang-pulse\u{3000}\n".spec_bytes();
        reveal_with_fuel(line_end, 17);
        reveal_with_fuel(all_white, 4);
        assert(s.subrange(0, line_end(s, 0)).subrange(0, 11) =~= b"#lang-pulse"@);
        assert(s.subrange(0, line_end(s, 0)).subrange(11, 15) =~= seq![0xe3u8, 0x80u8, 0x80u8, 0x0au8]);
        assert(seq![0xe3u8, 0x80u8, 0x80u8, 0x0au8].subrange(3, 4) =~= seq![0x0au8]);
        assert(pragma_line_at(s, 0));
        assert(r@.contains(0usize));
        let j = choose|j: int| 0 <= j < r@.len() && r@[j] == 0usize;
        if j > 0 {
            assert(r@[0] < r@[j]);
        }
    }
    runtime_assert(r.len() >= 1 && r[0] == 0);
}

/// pdd_refute: U+3000 after #lang-pulse doesn't hide the pragma.
#[cfg(pdd_refute = "unicode_white_space_after_the_pragma_is_text")]
#[test]
fn refute_unicode_white_space_after_the_pragma_is_text() {
    proof {
        reveal_strlit("#lang-pulse\u{3000}\n");
        let c = "#lang-pulse\u{3000}\n"@;
        let a = seq!['#', 'l', 'a', 'n', 'g', '-', 'p', 'u', 'l', 's', 'e'];
        assert(c =~= a + seq!['\u{3000}'] + seq!['\n']);
        assert(is_ascii_chars(a));
        is_ascii_chars_encode_utf8(a);
        assert(encode_utf8(a) =~= seq![0x23u8, 0x6cu8, 0x61u8, 0x6eu8, 0x67u8, 0x2du8, 0x70u8, 0x75u8, 0x6cu8, 0x73u8, 0x65u8]);
        assert(('\u{3000}' as u32) == 0x3000u32);
        assert((0xE0u8 | ((0x3000u32 >> 12u32) & 0x0Fu32) as u8) == 0xe3u8) by (bit_vector);
        assert((0x80u8 | ((0x3000u32 >> 6u32) & 0x3Fu32) as u8) == 0x80u8) by (bit_vector);
        assert((0x80u8 | (0x3000u32 & 0x3Fu32) as u8) == 0x80u8) by (bit_vector);
        assert(encode_scalar(0x3000u32) =~= seq![0xe3u8, 0x80u8, 0x80u8]);
        reveal_with_fuel(encode_utf8, 2);
        assert(('\n' as u32) == 0x0au32);
        assert(((0x0au32 & 0x7Fu32) as u8) == 0x0au8) by (bit_vector);
        assert(encode_scalar(0x0au32) =~= seq![0x0au8]);
        assert(seq!['\u{3000}'].drop_first() =~= Seq::<char>::empty());
        assert(encode_utf8(seq!['\u{3000}']) =~= seq![0xe3u8, 0x80u8, 0x80u8]);
        assert(seq!['\n'].drop_first() =~= Seq::<char>::empty());
        assert(encode_utf8(seq!['\n']) =~= seq![0x0au8]);
        encode_utf8_concat(a + seq!['\u{3000}'], seq!['\n']);
        encode_utf8_concat(a, seq!['\u{3000}']);
        assert("#lang-pulse\u{3000}\n".spec_bytes() =~= seq![0x23u8, 0x6cu8, 0x61u8, 0x6eu8, 0x67u8, 0x2du8, 0x70u8, 0x75u8, 0x6cu8, 0x73u8, 0x65u8, 0xe3u8, 0x80u8, 0x80u8, 0x0au8]);
        reveal_byteslit(b"#lang-pulse");
        assert(b"#lang-pulse"@ =~= seq![0x23u8, 0x6cu8, 0x61u8, 0x6eu8, 0x67u8, 0x2du8, 0x70u8, 0x75u8, 0x6cu8, 0x73u8, 0x65u8]);
    }
    let r = pulse_pragma_lines("#lang-pulse\u{3000}\n");
    runtime_assert(r.len() == 0 || r[0] != 0);
}

} // verus!
