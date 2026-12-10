//! Language registry used by the native `ast_grep` search.
//!
//! The registry follows oh-my-pi's language table and expando conventions,
//! while routing every `.rs` file through pdd-kit's vendored Verus grammar.
//! Verus accepts ordinary Rust as well as Verus extensions, so it is the
//! canonical Rust language for path inference here; there is deliberately no
//! unreachable plain-Rust enum variant.
//!
//! The upstream alias map is not ported. pdd-kit's model-facing `ast_grep`
//! contract has no `lang` input, so aliases cannot be observed through this
//! binding.

use std::{borrow::Cow, path::Path};

use ast_grep_core::{
    matcher::{PatternBuilder, PatternError},
    tree_sitter::{LanguageExt, StrDoc, TSLanguage},
    Language, Pattern,
};
use pdd_kit_natives_kernel::language_rules::{classify, pulse_pragma_lines, Choice, Special};
use tree_sitter_language::LanguageFn;

use crate::verus::Verus;

/// The pattern ast-grep parses: `query` with each metavariable's `$` sigils written as the language's `expando`
/// character, for a language whose grammar can't parse `$` where a metavariable stands.
pub(crate) fn pre_process_pattern(expando: char, query: &str) -> Cow<'_, str> {
    Cow::Owned(pdd_kit_natives_kernel::sigils::translate(expando, query).into_iter().collect())
}

macro_rules! impl_lang {
    ($lang:ident, $language:expr) => {
        #[derive(Clone, Copy, Debug)]
        pub struct $lang;

        impl Language for $lang {
            fn kind_to_id(&self, kind: &str) -> u16 {
                self.get_ts_language().id_for_node_kind(kind, true)
            }

            fn field_to_id(&self, field: &str) -> Option<u16> {
                self.get_ts_language()
                    .field_id_for_name(field)
                    .map(|field| field.get())
            }

            fn build_pattern(&self, builder: &PatternBuilder) -> Result<Pattern, PatternError> {
                builder.build(|src| StrDoc::try_new(src, *self))
            }
        }

        impl LanguageExt for $lang {
            fn get_ts_language(&self) -> TSLanguage {
                ($language).into()
            }
        }
    };
}

macro_rules! impl_lang_expando {
    ($lang:ident, $language:expr, $expando:expr) => {
        #[derive(Clone, Copy, Debug)]
        pub struct $lang;

        impl Language for $lang {
            fn kind_to_id(&self, kind: &str) -> u16 {
                self.get_ts_language().id_for_node_kind(kind, true)
            }

            fn field_to_id(&self, field: &str) -> Option<u16> {
                self.get_ts_language()
                    .field_id_for_name(field)
                    .map(|field| field.get())
            }

            fn expando_char(&self) -> char {
                $expando
            }

            fn pre_process_pattern<'q>(&self, query: &'q str) -> Cow<'q, str> {
                pre_process_pattern(self.expando_char(), query)
            }

            fn build_pattern(&self, builder: &PatternBuilder) -> Result<Pattern, PatternError> {
                builder.build(|src| StrDoc::try_new(src, *self))
            }
        }

        impl LanguageExt for $lang {
            fn get_ts_language(&self) -> TSLanguage {
                ($language).into()
            }
        }
    };
}

// Expando characters mirror oh-my-pi's registry, except Dafny's, Lean's and TLA+'s. The expando stands in for `$`, so
// the grammar must read it inside an identifier. `_` does, but breaks the anonymous forms: `$_` becomes `__`, which
// ast-grep reads as an unnamed capture `$$X` with no name, and in TLA+ `___` is no identifier at all, since one needs a
// letter. These three use a character their identifiers take but code rarely starts a name with.
impl_lang_expando!(C, tree_sitter_c::LANGUAGE, '𐀀');
impl_lang_expando!(Cpp, tree_sitter_cpp::LANGUAGE, '𐀀');
impl_lang_expando!(CSharp, tree_sitter_c_sharp::LANGUAGE, 'µ');
impl_lang_expando!(Cmake, tree_sitter_cmake::LANGUAGE, 'µ');
impl_lang_expando!(Css, tree_sitter_css::LANGUAGE, '_');
// Dafny identifiers may start with `?`, which Dafny code rarely does.
impl_lang_expando!(Dafny, tree_sitter_dafny::LANGUAGE, '?');
impl_lang_expando!(Dockerfile, tree_sitter_dockerfile::language(), 'µ');
impl_lang_expando!(Elixir, tree_sitter_elixir::LANGUAGE, 'µ');
impl_lang_expando!(Erlang, tree_sitter_erlang::LANGUAGE, 'µ');
impl_lang_expando!(FStar, fstar_language(), 'µ');
impl_lang_expando!(Fortran, tree_sitter_fortran::LANGUAGE, '𐀀');
impl_lang_expando!(Go, tree_sitter_go::LANGUAGE, 'µ');
impl_lang!(Graphql, tree_sitter_graphql::LANGUAGE);
impl_lang_expando!(Haskell, tree_sitter_haskell::LANGUAGE, 'µ');
impl_lang_expando!(Hcl, tree_sitter_hcl::LANGUAGE, 'µ');
impl_lang_expando!(Ini, tree_sitter_ini::LANGUAGE, 'µ');
impl_lang_expando!(Just, just_language(), 'µ');
impl_lang_expando!(Julia, tree_sitter_julia::LANGUAGE, 'µ');
impl_lang_expando!(Kotlin, tree_sitter_kotlin::LANGUAGE, 'µ');
// Lean's grammar reads a non-ASCII identifier only where it expects one, so a pattern like `@[simp] $DECL` needs an
// ASCII expando; `z` starts few names, as for TLA+ and HTML.
impl_lang_expando!(Lean, lean_language(), 'z');
impl_lang_expando!(Make, tree_sitter_make::LANGUAGE, 'µ');
impl_lang_expando!(Nix, tree_sitter_nix::LANGUAGE, '_');
impl_lang_expando!(ObjC, tree_sitter_objc::LANGUAGE, '𐀀');
impl_lang_expando!(Ocaml, tree_sitter_ocaml::LANGUAGE_OCAML, 'µ');
impl_lang_expando!(Odin, tree_sitter_odin::LANGUAGE, 'µ');
impl_lang_expando!(Perl, perl_language(), 'µ');
impl_lang_expando!(Php, tree_sitter_php::LANGUAGE_PHP_ONLY, 'µ');
impl_lang_expando!(Powershell, tree_sitter_powershell::LANGUAGE, 'µ');
impl_lang_expando!(Proto, tree_sitter_proto::LANGUAGE, 'µ');
impl_lang_expando!(Pulse, pulse_language(), 'µ');
impl_lang_expando!(Python, tree_sitter_python::LANGUAGE, 'µ');
impl_lang_expando!(R, tree_sitter_r::LANGUAGE, 'µ');
impl_lang!(Regex, tree_sitter_regex::LANGUAGE);
impl_lang_expando!(Ruby, tree_sitter_ruby::LANGUAGE, 'µ');
impl_lang_expando!(Sql, tree_sitter_sql::LANGUAGE, 'µ');
impl_lang_expando!(Starlark, tree_sitter_starlark::LANGUAGE, 'µ');
impl_lang_expando!(Swift, tree_sitter_swift::LANGUAGE, 'µ');
// TLA+ identifiers are ASCII, so its expando is a letter few names start with, as HTML's is.
impl_lang_expando!(Tlaplus, tree_sitter_tlaplus::LANGUAGE, 'z');
impl_lang_expando!(Verilog, tree_sitter_verilog::LANGUAGE, 'µ');
impl_lang_expando!(Zig, tree_sitter_zig::LANGUAGE, 'µ');

// Stub grammars accept `$` as an identifier and need no preprocessing.
impl_lang!(Astro, tree_sitter_astro::LANGUAGE);
impl_lang!(Bash, tree_sitter_bash::LANGUAGE);
// `tree-sitter-clojure` 0.1.0 pins tree-sitter 0.25.6 and cannot coexist
// with ast-grep-core 0.51's tree-sitter 0.27 ABI. The compatible
// tree-sitter-clojure-orchard grammar supplies the same LANGUAGE API.
impl_lang!(Clojure, tree_sitter_clojure::LANGUAGE);
impl_lang!(Dart, tree_sitter_dart::LANGUAGE);
impl_lang!(Diff, tree_sitter_diff::LANGUAGE);
impl_lang!(EmacsLisp, tree_sitter_elisp::LANGUAGE);
// tree-sitter-html uses locale-dependent `iswalnum` for tagName; reserve the
// upstream `z` expando so tag-name metavariables parse and match reliably.
impl_lang_expando!(Html, tree_sitter_html::LANGUAGE, 'z');
impl_lang!(Java, tree_sitter_java::LANGUAGE);
impl_lang!(JavaScript, tree_sitter_javascript::LANGUAGE);
impl_lang!(Json, tree_sitter_json::LANGUAGE);
impl_lang!(Lua, tree_sitter_lua::LANGUAGE);
impl_lang!(Markdown, tree_sitter_md::LANGUAGE);
impl_lang!(Scala, tree_sitter_scala::LANGUAGE);
impl_lang!(Solidity, tree_sitter_solidity::LANGUAGE);
impl_lang!(Svelte, tree_sitter_svelte::LANGUAGE);
impl_lang!(Toml, tree_sitter_toml_ng::LANGUAGE);
impl_lang!(Tsx, tree_sitter_typescript::LANGUAGE_TSX);
impl_lang!(TypeScript, tree_sitter_typescript::LANGUAGE_TYPESCRIPT);
impl_lang!(Vue, tree_sitter_vue::LANGUAGE);
impl_lang!(Xml, tree_sitter_xml::LANGUAGE_XML);
impl_lang!(Yaml, tree_sitter_yaml::LANGUAGE);

// The published Just 0.2.0 crate pins the incompatible tree-sitter 0.25 ABI.
// Its parser is vendored and built against ast-grep-core's tree-sitter 0.27 C
// ABI in build.rs instead.
//
// The published tree-sitter-perl 1.1.2 (its only release) depends on
// tree-sitter ^0.26.3, and cargo links one `tree-sitter` native library, so it
// cannot resolve beside ast-grep-core 0.51's tree-sitter ^0.27. Its crate
// never calls the tree-sitter API; it only exports the grammar. Its unmodified
// parser sources (crate 1.1.2, upstream commit 883ab51) are vendored and built
// by build.rs instead.
unsafe extern "C" {
    fn tree_sitter_just() -> *const ();
    fn tree_sitter_perl() -> *const ();
    fn tree_sitter_fstar() -> *const ();
    fn tree_sitter_pulse() -> *const ();
    fn tree_sitter_lean() -> *const ();
}

fn just_language() -> TSLanguage {
    // SAFETY: the vendored parser exports a stable tree-sitter language pointer.
    unsafe { LanguageFn::from_raw(tree_sitter_just) }.into()
}

fn perl_language() -> TSLanguage {
    // SAFETY: the vendored parser exports a stable tree-sitter language pointer.
    unsafe { LanguageFn::from_raw(tree_sitter_perl) }.into()
}

// F* and Pulse come from FStarLang/tree-sitter-fstar, which is not on crates.io.
// Both generated parsers (ABI 15, MIT) are vendored unmodified from upstream
// commit f5aca8ce0122f0ac10eaeb6f3081382d59d294f2 and built by build.rs.
fn fstar_language() -> TSLanguage {
    // SAFETY: the vendored parser exports a stable tree-sitter language pointer.
    unsafe { LanguageFn::from_raw(tree_sitter_fstar) }.into()
}

fn pulse_language() -> TSLanguage {
    // SAFETY: the vendored parser exports a stable tree-sitter language pointer.
    unsafe { LanguageFn::from_raw(tree_sitter_pulse) }.into()
}

// Lean comes from Julian/tree-sitter-lean, which is not on crates.io. Its generated parser (ABI 15, MIT) is
// vendored unmodified; vendor/tree-sitter-lean/PROVENANCE records the commit.
fn lean_language() -> TSLanguage {
    // SAFETY: the vendored parser exports a stable tree-sitter language pointer.
    unsafe { LanguageFn::from_raw(tree_sitter_lean) }.into()
}

/// The line that switches an F* file to Pulse (see [`PddLang::for_source`]).
const PULSE_PRAGMA: &str = "#lang-pulse";

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum PddLang {
    Astro,
    Bash,
    C,
    Cmake,
    Cpp,
    CSharp,
    Dafny,
    Dart,
    Clojure,
    Css,
    Diff,
    Dockerfile,
    EmacsLisp,
    Elixir,
    Erlang,
    FStar,
    Fortran,
    Go,
    Graphql,
    Haskell,
    Hcl,
    Html,
    Ini,
    Java,
    JavaScript,
    Json,
    Just,
    Julia,
    Kotlin,
    Lean,
    Lua,
    Make,
    Markdown,
    Nix,
    ObjC,
    Ocaml,
    Odin,
    Perl,
    Php,
    Powershell,
    Proto,
    Pulse,
    Python,
    R,
    Regex,
    Ruby,
    Scala,
    Solidity,
    Sql,
    Starlark,
    Svelte,
    Swift,
    Toml,
    Tlaplus,
    Tsx,
    TypeScript,
    Verilog,
    Vue,
    Xml,
    Yaml,
    Zig,
    Verus,
}

impl PddLang {
    pub const fn all() -> &'static [Self] {
        use PddLang::*;
        &[
            Astro, Bash, C, Cmake, Cpp, CSharp, Dafny, Dart, Clojure, Css, Diff, Dockerfile, EmacsLisp,
            Elixir, Erlang, FStar, Fortran, Go, Graphql, Haskell, Hcl, Html, Ini, Java, JavaScript, Json,
            Just, Julia, Kotlin, Lean, Lua, Make, Markdown, Nix, ObjC, Ocaml, Odin, Perl, Php,
            Powershell, Proto, Pulse, Python, R, Regex, Ruby, Scala, Solidity, Sql, Starlark, Svelte,
            Swift, Toml, Tlaplus, Tsx, TypeScript, Verilog, Vue, Xml, Yaml, Zig, Verus,
        ]
    }

    pub const fn canonical_name(self) -> &'static str {
        match self {
            Self::Astro => "astro",
            Self::Bash => "bash",
            Self::C => "c",
            Self::Cmake => "cmake",
            Self::Cpp => "cpp",
            Self::CSharp => "csharp",
            Self::Dafny => "dafny",
            Self::Dart => "dart",
            Self::Clojure => "clojure",
            Self::Css => "css",
            Self::Diff => "diff",
            Self::Dockerfile => "dockerfile",
            Self::EmacsLisp => "emacs-lisp",
            Self::Elixir => "elixir",
            Self::Erlang => "erlang",
            Self::FStar => "fstar",
            Self::Fortran => "fortran",
            Self::Go => "go",
            Self::Graphql => "graphql",
            Self::Haskell => "haskell",
            Self::Hcl => "hcl",
            Self::Html => "html",
            Self::Ini => "ini",
            Self::Java => "java",
            Self::JavaScript => "javascript",
            Self::Json => "json",
            Self::Just => "just",
            Self::Julia => "julia",
            Self::Kotlin => "kotlin",
            Self::Lean => "lean",
            Self::Lua => "lua",
            Self::Make => "make",
            Self::Markdown => "markdown",
            Self::Nix => "nix",
            Self::ObjC => "objc",
            Self::Ocaml => "ocaml",
            Self::Odin => "odin",
            Self::Perl => "perl",
            Self::Php => "php",
            Self::Powershell => "powershell",
            Self::Proto => "protobuf",
            Self::Pulse => "pulse",
            Self::Python => "python",
            Self::R => "r",
            Self::Regex => "regex",
            Self::Ruby => "ruby",
            Self::Scala => "scala",
            Self::Solidity => "solidity",
            Self::Sql => "sql",
            Self::Starlark => "starlark",
            Self::Svelte => "svelte",
            Self::Swift => "swift",
            Self::Toml => "toml",
            Self::Tlaplus => "tlaplus",
            Self::Tsx => "tsx",
            Self::TypeScript => "typescript",
            Self::Verilog => "verilog",
            Self::Vue => "vue",
            Self::Xml => "xml",
            Self::Yaml => "yaml",
            Self::Zig => "zig",
            Self::Verus => "verus",
        }
    }

    /// The language to parse `source` with, and the text to parse.
    ///
    /// Pulse has no file extension of its own. Its code lives in `.fst` and `.fsti` files, switched on by a
    /// `#lang-pulse` line, after which the F* grammar keeps the rest of the file as one opaque tail. So an F* file
    /// with that line is parsed with the Pulse grammar, which also accepts the F* declarations around Pulse's `fn`.
    /// The line itself would make the Pulse grammar treat the rest of the file as an opaque tail too, so it is
    /// overwritten with spaces; byte offsets and line numbers stay as in the file.
    pub fn for_source(self, mut source: String) -> (Self, String) {
        if self != Self::FStar {
            return (self, source);
        }
        let pragmas = pulse_pragma_lines(&source);
        if pragmas.is_empty() {
            return (self, source);
        }
        for start in pragmas {
            source.replace_range(start..start + PULSE_PRAGMA.len(), &" ".repeat(PULSE_PRAGMA.len()));
        }
        (Self::Pulse, source)
    }

    pub fn from_path(path: &Path) -> Option<Self> {
        let name = path.file_name()?.to_str()?;
        let ext = match classify(name) {
            Choice::Special(special) => {
                return Some(match special {
                    Special::Make => Self::Make,
                    Special::Just => Self::Just,
                    Special::Cmake => Self::Cmake,
                    Special::Dockerfile => Self::Dockerfile,
                    Special::EmacsLisp => Self::EmacsLisp,
                    Special::Bash => Self::Bash,
                })
            }
            Choice::Extension(at) => &name[at..],
            Choice::Neither => return None,
        };
        let lang = match ext {
            "astro" => Self::Astro,
            "bash" | "bats" | "cgi" | "command" | "env" | "fcgi" | "ksh" | "sh" | "tmux"
            | "tool" | "zsh" => Self::Bash,
            "c" | "h" => Self::C,
            "cmake" => Self::Cmake,
            "cc" | "hpp" | "cpp" | "c++" | "hh" | "cxx" | "cu" | "ino" => Self::Cpp,
            "cs" => Self::CSharp,
            "dfy" => Self::Dafny,
            "dart" => Self::Dart,
            "clj" | "cljs" | "cljc" | "edn" => Self::Clojure,
            "css" | "scss" => Self::Css,
            "diff" | "patch" => Self::Diff,
            "el" => Self::EmacsLisp,
            "ex" | "exs" => Self::Elixir,
            "erl" | "hrl" => Self::Erlang,
            "fst" | "fsti" => Self::FStar,
            "f90" | "F90" | "f95" | "F95" | "f03" | "F03" | "f08" | "F08" => Self::Fortran,
            "go" => Self::Go,
            "graphql" | "gql" => Self::Graphql,
            "hs" => Self::Haskell,
            "hcl" | "tf" | "tfvars" => Self::Hcl,
            "html" | "htm" | "xhtml" => Self::Html,
            "dockerfile" => Self::Dockerfile,
            "ini" | "cfg" | "conf" | "properties" => Self::Ini,
            "java" => Self::Java,
            "cjs" | "js" | "mjs" | "jsx" => Self::JavaScript,
            "json" => Self::Json,
            "jl" => Self::Julia,
            "kt" | "ktm" | "kts" => Self::Kotlin,
            "lean" => Self::Lean,
            "lua" => Self::Lua,
            "mk" | "mak" => Self::Make,
            "md" | "markdown" | "mdx" => Self::Markdown,
            "nix" => Self::Nix,
            "m" | "mm" => Self::ObjC,
            "ml" | "mli" => Self::Ocaml,
            "odin" => Self::Odin,
            "pl" | "pm" | "pod" | "t" => Self::Perl,
            "php" => Self::Php,
            "ps1" | "psm1" => Self::Powershell,
            "proto" => Self::Proto,
            "py" | "py3" | "pyi" | "bzl" => Self::Python,
            "r" => Self::R,
            "re" | "regex" => Self::Regex,
            "rb" | "rbw" | "gemspec" => Self::Ruby,
            "rs" => Self::Verus,
            "scala" | "sc" | "sbt" => Self::Scala,
            "sol" => Self::Solidity,
            "sql" => Self::Sql,
            "star" => Self::Starlark,
            "svelte" => Self::Svelte,
            "swift" => Self::Swift,
            "toml" => Self::Toml,
            "tla" => Self::Tlaplus,
            "tsx" => Self::Tsx,
            "ts" | "cts" | "mts" => Self::TypeScript,
            "v" | "sv" | "svh" | "vh" => Self::Verilog,
            "vue" => Self::Vue,
            "xml" | "xsl" | "xslt" | "svg" | "plist" => Self::Xml,
            "yaml" | "yml" => Self::Yaml,
            "zig" => Self::Zig,
            _ => return None,
        };
        Some(lang)
    }
}

macro_rules! dispatch_language {
    ($self:expr, $method:ident $(, $arg:expr)*) => {
        match *$self {
            PddLang::Astro => Astro.$method($($arg),*),
            PddLang::Bash => Bash.$method($($arg),*),
            PddLang::C => C.$method($($arg),*),
            PddLang::Cmake => Cmake.$method($($arg),*),
            PddLang::Cpp => Cpp.$method($($arg),*),
            PddLang::CSharp => CSharp.$method($($arg),*),
            PddLang::Dafny => Dafny.$method($($arg),*),
            PddLang::Dart => Dart.$method($($arg),*),
            PddLang::Clojure => Clojure.$method($($arg),*),
            PddLang::Css => Css.$method($($arg),*),
            PddLang::Diff => Diff.$method($($arg),*),
            PddLang::Dockerfile => Dockerfile.$method($($arg),*),
            PddLang::EmacsLisp => EmacsLisp.$method($($arg),*),
            PddLang::Elixir => Elixir.$method($($arg),*),
            PddLang::Erlang => Erlang.$method($($arg),*),
            PddLang::FStar => FStar.$method($($arg),*),
            PddLang::Fortran => Fortran.$method($($arg),*),
            PddLang::Go => Go.$method($($arg),*),
            PddLang::Graphql => Graphql.$method($($arg),*),
            PddLang::Haskell => Haskell.$method($($arg),*),
            PddLang::Hcl => Hcl.$method($($arg),*),
            PddLang::Html => Html.$method($($arg),*),
            PddLang::Ini => Ini.$method($($arg),*),
            PddLang::Java => Java.$method($($arg),*),
            PddLang::JavaScript => JavaScript.$method($($arg),*),
            PddLang::Json => Json.$method($($arg),*),
            PddLang::Just => Just.$method($($arg),*),
            PddLang::Julia => Julia.$method($($arg),*),
            PddLang::Kotlin => Kotlin.$method($($arg),*),
            PddLang::Lean => Lean.$method($($arg),*),
            PddLang::Lua => Lua.$method($($arg),*),
            PddLang::Make => Make.$method($($arg),*),
            PddLang::Markdown => Markdown.$method($($arg),*),
            PddLang::Nix => Nix.$method($($arg),*),
            PddLang::ObjC => ObjC.$method($($arg),*),
            PddLang::Ocaml => Ocaml.$method($($arg),*),
            PddLang::Odin => Odin.$method($($arg),*),
            PddLang::Perl => Perl.$method($($arg),*),
            PddLang::Php => Php.$method($($arg),*),
            PddLang::Powershell => Powershell.$method($($arg),*),
            PddLang::Proto => Proto.$method($($arg),*),
            PddLang::Pulse => Pulse.$method($($arg),*),
            PddLang::Python => Python.$method($($arg),*),
            PddLang::R => R.$method($($arg),*),
            PddLang::Regex => Regex.$method($($arg),*),
            PddLang::Ruby => Ruby.$method($($arg),*),
            PddLang::Scala => Scala.$method($($arg),*),
            PddLang::Solidity => Solidity.$method($($arg),*),
            PddLang::Sql => Sql.$method($($arg),*),
            PddLang::Starlark => Starlark.$method($($arg),*),
            PddLang::Svelte => Svelte.$method($($arg),*),
            PddLang::Swift => Swift.$method($($arg),*),
            PddLang::Toml => Toml.$method($($arg),*),
            PddLang::Tlaplus => Tlaplus.$method($($arg),*),
            PddLang::Tsx => Tsx.$method($($arg),*),
            PddLang::TypeScript => TypeScript.$method($($arg),*),
            PddLang::Verilog => Verilog.$method($($arg),*),
            PddLang::Vue => Vue.$method($($arg),*),
            PddLang::Xml => Xml.$method($($arg),*),
            PddLang::Yaml => Yaml.$method($($arg),*),
            PddLang::Zig => Zig.$method($($arg),*),
            PddLang::Verus => Verus.$method($($arg),*),
        }
    };
}

impl Language for PddLang {
    fn kind_to_id(&self, kind: &str) -> u16 {
        dispatch_language!(self, kind_to_id, kind)
    }

    fn field_to_id(&self, field: &str) -> Option<u16> {
        dispatch_language!(self, field_to_id, field)
    }

    fn expando_char(&self) -> char {
        dispatch_language!(self, expando_char)
    }

    fn pre_process_pattern<'q>(&self, query: &'q str) -> Cow<'q, str> {
        dispatch_language!(self, pre_process_pattern, query)
    }

    fn build_pattern(&self, builder: &PatternBuilder) -> Result<Pattern, PatternError> {
        dispatch_language!(self, build_pattern, builder)
    }

    fn from_path<P: AsRef<Path>>(path: P) -> Option<Self> {
        Self::from_path(path.as_ref())
    }
}

impl LanguageExt for PddLang {
    fn get_ts_language(&self) -> TSLanguage {
        dispatch_language!(self, get_ts_language)
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use ast_grep_core::MatchStrictness;
    use pdd_kit_natives_kernel::language_rules::extension_start;
    #[test]
    fn every_registered_language_matches_a_metavariable_case() {
        let cases = [
            (
                PddLang::Html,
                "<$TAG class='foo'>$$$</$TAG>",
                "<div class='foo'></div>",
            ),
            (PddLang::Astro, "<div>{$VALUE}</div>", "<div>{value}</div>"),
            (PddLang::Bash, "echo $VALUE", "echo test"),
            (PddLang::C, "int $VALUE = 0;", "int value = 0;"),
            (PddLang::Cmake, "set($VALUE value)", "set(NAME value)"),
            (PddLang::Cpp, "$VALUE->call()", "expr->call();"),
            (PddLang::CSharp, "int $VALUE = 0;", "int value = 0;"),
            (
                PddLang::Dafny,
                "function $NAME($$$): int { $$$ }",
                "function Twice(x: int): int { x + x }",
            ),
            (PddLang::Dart, "class $VALUE {}", "class Foo {}"),
            (PddLang::Clojure, "(defn $NAME [])", "(defn greet [])"),
            (PddLang::Css, ".a { color: $VALUE; }", ".a { color: red; }"),
            (PddLang::Diff, "+$VALUE", "+added"),
            (PddLang::Dockerfile, "FROM $IMAGE", "FROM ubuntu"),
            (PddLang::EmacsLisp, "($NAME $VALUE)", "(message \"hi\")"),
            (PddLang::Elixir, "IO.puts($VALUE)", "IO.puts(123)"),
            (
                PddLang::Erlang,
                "-export([$$$ITEMS]).",
                "-export([hello/1]).",
            ),
            (
                PddLang::FStar,
                "val $NAME : $TYPE",
                "val greet : string -> string",
            ),
            // Fortran's grammar accepts anonymous statement-list metavariables here; named
            // expandos in identifier positions are not recognized by this parser.
            (PddLang::Fortran, "integer :: $$$", "integer :: x"),
            (
                PddLang::Go,
                "print($VALUE)",
                "package main\nfunc f() { print(123) }",
            ),
            (
                PddLang::Graphql,
                "query $NAME { user }",
                "query Get { user }",
            ),
            (PddLang::Haskell, "$NAME $VALUE", "f x"),
            (PddLang::Hcl, "$KEY = $VALUE", "foo = \"bar\""),
            (PddLang::Ini, "$KEY=$VALUE", "name=value"),
            (PddLang::Java, "class $NAME { $$$ }", "class Foo {}"),
            (
                PddLang::JavaScript,
                "function $NAME() { $$$ }",
                "function f() {}",
            ),
            (PddLang::Json, "$VALUE", "123"),
            (PddLang::Just, "$NAME", "recipe"),
            (
                PddLang::Julia,
                "function $NAME()\nend",
                "function foo()\nend",
            ),
            (PddLang::Kotlin, "println($VALUE)", "println(123)"),
            (
                PddLang::Lean,
                "theorem $NAME ($$$) : $TYPE := $PROOF",
                "theorem foo (n : Nat) : n = n := rfl",
            ),
            (PddLang::Lua, "print($VALUE)", "print(123)"),
            (PddLang::Make, "$NAME", "NAME"),
            (PddLang::Markdown, "# $TITLE\n", "# Hello\n"),
            (PddLang::Nix, "$NAME + $VALUE", "foo + bar"),
            (PddLang::ObjC, "int $VALUE = 0;", "int value = 0;"),
            (PddLang::Ocaml, "let $NAME = $VALUE", "let x = 1"),
            (
                PddLang::Odin,
                "foo :: proc($VALUE: int) {}",
                "foo :: proc(x: int) {}",
            ),
            // Perl's parser supports anonymous body metavariables but not named
            // expandos in declaration identifiers.
            (
                PddLang::Perl,
                "sub greet { $$$ }",
                "sub greet { return 1; }",
            ),
            (PddLang::Php, "function $NAME() { $$$ }", "function f() {}"),
            (
                PddLang::Powershell,
                "function $NAME { $$$ }",
                "function f {}",
            ),
            // Protobuf's parser rejects named expandos in message declaration
            // positions; the anonymous body metavariable remains structural.
            (PddLang::Proto, "message Foo { $$$ }", "message Foo {}"),
            (
                PddLang::Pulse,
                "fn $NAME $$$ { $$$ }",
                "fn bump (x:ref int) requires x |-> 0 ensures x |-> 1 { x := 1; }",
            ),
            (PddLang::Python, "print($VALUE)", "print(123)"),
            (PddLang::R, "$NAME <- $VALUE", "x <- 1"),
            (PddLang::Regex, "($VALUE)", "(abc)"),
            (
                PddLang::Ruby,
                "def $NAME($$$)",
                "def foo(x)\n return x\nend",
            ),
            (PddLang::Scala, "println($VALUE)", "println(123)"),
            (
                PddLang::Solidity,
                "contract $NAME { $$$ }",
                "contract Foo {}",
            ),
            (
                PddLang::Sql,
                "$VALUE",
                "SELECT name FROM users WHERE id = 1;",
            ),
            (PddLang::Starlark, "def $NAME(): $$$", "def foo():\n  pass"),
            (PddLang::Svelte, "<h1>{$VALUE}</h1>", "<h1>{title}</h1>"),
            (PddLang::Swift, "fun($VALUE)", "fun(123)"),
            (PddLang::Toml, "$NAME", "name"),
            (PddLang::Tlaplus, "VARIABLES $NAME", "VARIABLES x"),
            (
                PddLang::Tsx,
                "function $NAME() { $$$ }",
                "function Foo() {}",
            ),
            (
                PddLang::TypeScript,
                "function $NAME() { $$$ }",
                "function f() {}",
            ),
            (PddLang::Verilog, "$NAME", "module"),
            (
                PddLang::Vue,
                "<template>$$$</template>",
                "<template><div>{{ title }}</div></template>",
            ),
            (PddLang::Xml, "<div>$VALUE</div>", "<div>text</div>"),
            (PddLang::Yaml, "foo: $VALUE", "foo: 123"),
            // Zig's parser rejects named expandos in function declarations;
            // anonymous parameter/body metavariables remain structural.
            (
                PddLang::Zig,
                "pub fn add($$$) i32 { $$$ }",
                "pub fn add(a: i32, b: i32) i32 { return a + b; }",
            ),
            (PddLang::Verus, "fn $NAME() { $$$ }", "fn hello() {}"),
        ];
        assert_eq!(cases.len(), PddLang::all().len());
        for (lang, pattern_source, source) in cases {
            let mut pattern = Pattern::try_new(pattern_source, lang).unwrap_or_else(|error| {
                panic!("{} pattern failed: {error}", lang.canonical_name())
            });
            pattern.strictness = MatchStrictness::Smart;
            let root = lang.ast_grep(source);
            let found = root.root().find_all(pattern).next();
            assert!(
                found.is_some(),
                "{} did not match its metavariable case",
                lang.canonical_name()
            );
        }
    }

    /// One real fixture per grammar whose crate version changed in the ast-grep-core 0.51 upgrade,
    /// plus the vendored and added parsers. Each must parse without error nodes and bind its
    /// capture to the declaration's own text (or, with no capture, match the exact node text), so a
    /// grammar that reshapes its tree fails here rather than at a user.
    #[test]
    fn changed_and_added_grammars_parse_and_capture_a_fixture() {
        let cases = [
            (
                PddLang::Clojure,
                "(defn greet [name] (str \"hi \" name))",
                "(defn $NAME $$$)",
                "NAME",
                "greet",
            ),
            (
                PddLang::Cmake,
                "add_executable(app main.c)",
                "add_executable($TARGET $$$)",
                "TARGET",
                "app",
            ),
            (
                PddLang::Dafny,
                "lemma Double(x: int)\n  ensures x + x == 2 * x\n{\n}\n",
                "lemma $NAME($$$) ensures $$$ { $$$ }",
                "NAME",
                "Double",
            ),
            (
                PddLang::Dafny,
                "function Twice(x: int): int { x + x }\n",
                "function $NAME($$$): int { $$$ }",
                "NAME",
                "Twice",
            ),
            (
                PddLang::Dart,
                "class Greeter {\n  String greet() => 'hi';\n}\n",
                "class $NAME { $$$ }",
                "NAME",
                "Greeter",
            ),
            // Erlang's `µ` expando is not a valid atom or variable start, so named captures bind
            // nothing here; an exact structural pattern is the usable form.
            (
                PddLang::Erlang,
                "-module(demo).\ngreet(Name) -> Name.\n",
                "greet(Name) -> Name.",
                "",
                "greet(Name) -> Name.",
            ),
            // GraphQL has no expando, so `$$$` is not valid selection syntax; a literal selection set is.
            (
                PddLang::Graphql,
                "query GetUser { user { id name } }",
                "query $NAME { user { id name } }",
                "NAME",
                "GetUser",
            ),
            (
                PddLang::Haskell,
                "greet :: String -> String\ngreet name = \"hi \" ++ name\n",
                "greet $ARG = $BODY",
                "ARG",
                "name",
            ),
            (
                PddLang::FStar,
                "module Demo\nval greet : string -> string\nlet greet (name:string) : string = name\n",
                "val $NAME : $TYPE",
                "NAME",
                "greet",
            ),
            (
                PddLang::FStar,
                "module Demo\nval greet : string -> string\nlet greet (name:string) : string = name\n",
                "let $NAME $$$ = $BODY",
                "BODY",
                "name",
            ),
            (
                PddLang::Lean,
                "theorem foo (n : Nat) : n = n := rfl\n",
                "theorem $NAME ($$$) : $TYPE := $PROOF",
                "TYPE",
                "n = n",
            ),
            (
                PddLang::Lean,
                "theorem add_comm' (a b : Nat) : a + b = b + a := by\n  omega\n",
                "theorem $NAME $$$ := by $$$",
                "NAME",
                "add_comm'",
            ),
            (PddLang::Markdown, "# Title\n\nbody\n", "# $HEADING", "HEADING", "Title"),
            (
                PddLang::Ocaml,
                "let greet name = \"hi \" ^ name\n",
                "let $NAME $ARG = $BODY",
                "NAME",
                "greet",
            ),
            (
                PddLang::Perl,
                "sub greet { return 1; }\n",
                "sub greet { $$$ }",
                "",
                "sub greet { return 1; }\n",
            ),
            (
                PddLang::Php,
                "function greet($name) { return $name; }",
                "function $NAME($$$) { $$$ }",
                "NAME",
                "greet",
            ),
            (
                PddLang::Proto,
                "syntax = \"proto3\";\nmessage Greeting { string name = 1; }\n",
                "message Greeting { $$$ }",
                "",
                "message Greeting { string name = 1; }",
            ),
            (
                PddLang::Pulse,
                "module Demo\n\nfn incr (r:ref int)\nrequires pts_to r 'v\nensures pts_to r ('v + 1)\n{\n    let v = !r;\n    r := v + 1;\n}\n",
                "fn $NAME $$$ { $$$ }",
                "NAME",
                "incr",
            ),
            (
                PddLang::Scala,
                "object Demo { def greet(name: String): String = name }",
                "def $NAME($$$): $RET = $BODY",
                "NAME",
                "greet",
            ),
            // SQL's `µ` expando is not a valid identifier start, so only literal patterns bind.
            (
                PddLang::Sql,
                "SELECT name FROM users WHERE id = 1;",
                "SELECT name FROM users WHERE id = 1",
                "",
                "SELECT name FROM users WHERE id = 1",
            ),
            (
                PddLang::Swift,
                "func greet(name: String) { print(name) }",
                "func $NAME($$$) { $$$ }",
                "NAME",
                "greet",
            ),
            (
                PddLang::Verus,
                "verus! {\n    spec fn double(x: int) -> int { x + x }\n    proof fn double_nonnegative(x: int)\n        requires x >= 0\n        ensures double(x) >= 0\n    {\n    }\n}\n",
                "proof fn $NAME($$$) requires $$$ ensures $$$ { $$$ }",
                "NAME",
                "double_nonnegative",
            ),
            (
                PddLang::CSharp,
                "class Counter {\n    void Step(int i) { Pal.Invariant(i >= 0); }\n}\n",
                "Pal.Invariant($COND)",
                "COND",
                "i >= 0",
            ),
            (
                PddLang::Tlaplus,
                "---- MODULE Counter ----\nVARIABLE count\nInit == count = 0\nNext == count' = count + 1\n====\n",
                "Init == $DEF",
                "DEF",
                "count = 0",
            ),
            (
                PddLang::Tlaplus,
                "---- MODULE Ops ----\nAdd(a, b) == a + b\n====\n",
                "$NAME($$$) == $DEF",
                "NAME",
                "Add",
            ),
        ];
        for (lang, source, pattern_source, capture, expected) in cases {
            let name = lang.canonical_name();
            let root = lang.ast_grep(source);
            assert!(
                !root.root().dfs().any(|node| node.is_error() || node.is_missing()),
                "{name} fixture parsed with error or missing nodes: {}",
                root.root().get_inner_node().to_sexp()
            );
            let mut pattern = Pattern::try_new(pattern_source, lang)
                .unwrap_or_else(|error| panic!("{name} pattern failed: {error}"));
            pattern.strictness = MatchStrictness::Smart;
            let found = root
                .root()
                .find_all(pattern)
                .next()
                .unwrap_or_else(|| panic!("{name} did not match its fixture"));
            if capture.is_empty() {
                assert_eq!(found.text(), expected, "{name} matched text");
            } else {
                let bound = found
                    .get_env()
                    .get_match(capture)
                    .unwrap_or_else(|| panic!("{name} did not bind {capture}"));
                assert_eq!(bound.text(), expected, "{name} {capture} capture");
            }
        }
    }

    /// Every metavariable form in the formal languages whose expando isn't `µ`: named and anonymous, single and multi.
    /// Each case gives the matched text, or a capture's, it must produce.
    #[test]
    fn every_metavariable_form_works_in_dafny_lean_and_tlaplus() {
        let tla = "---- MODULE Ops ----\nWrap(a, b) == Inner(1, 2, 3)\nInit == x = 0\n====\n";
        let lean = "theorem add_zero' (n : Nat) : n + 0 = n := rfl\n";
        let dafny = "lemma Double(x: int)\n  ensures x + x == 2 * x\n{\n}\n";
        let cases = [
            (PddLang::Tlaplus, tla, "Init == $DEF", "DEF", "x = 0"),
            (PddLang::Tlaplus, tla, "Init == $_", "", "Init == x = 0"),
            (PddLang::Tlaplus, tla, "$F($_, $_) == $G($$$)", "F", "Wrap"),
            (PddLang::Tlaplus, tla, "$F($$$) == $G($$$)", "G", "Inner"),
            (PddLang::Tlaplus, tla, "$F($$$_) == Inner($$$ARGS)", "F", "Wrap"),
            (PddLang::Lean, lean, "theorem $NAME $$$", "NAME", "add_zero'"),
            (PddLang::Lean, lean, "theorem $_ $$$_", "", lean.trim_end()),
            (PddLang::Lean, lean, "theorem $NAME ($_ : $T) : $TYPE := $_", "T", "Nat"),
            (PddLang::Lean, lean, "theorem $NAME ($$$ARGS) : $TYPE := $PROOF", "TYPE", "n + 0 = n"),
            (PddLang::Dafny, dafny, "lemma $NAME($$$) ensures $E { $$$ }", "E", "x + x == 2 * x"),
            (PddLang::Dafny, dafny, "lemma $_($_: $T) ensures $$$_ { $$$ }", "T", "int"),
            (PddLang::Dafny, dafny, "lemma $NAME($$$ARGS) ensures $_ { }", "NAME", "Double"),
        ];
        for (lang, source, pattern_source, capture, expected) in cases {
            let name = lang.canonical_name();
            let root = lang.ast_grep(source);
            let mut pattern = Pattern::try_new(pattern_source, lang)
                .unwrap_or_else(|error| panic!("{name} `{pattern_source}` failed: {error}"));
            pattern.strictness = MatchStrictness::Smart;
            let found: Vec<_> = root.root().find_all(pattern).collect();
            assert_eq!(found.len(), 1, "{name} `{pattern_source}` matches once");
            if capture.is_empty() {
                assert_eq!(found[0].text(), expected, "{name} `{pattern_source}` matched text");
            } else {
                let bound = found[0]
                    .get_env()
                    .get_match(capture)
                    .unwrap_or_else(|| panic!("{name} `{pattern_source}` did not bind {capture}"))
                    .text()
                    .to_string();
                assert_eq!(bound, expected, "{name} `{pattern_source}` {capture} capture");
            }
        }
    }

    #[test]
    fn an_fstar_file_with_the_pulse_pragma_is_parsed_as_pulse() {
        let host = "module Demo\nlet x = 1\n";
        assert_eq!(PddLang::FStar.for_source(host.to_string()), (PddLang::FStar, host.to_string()));

        let source = "module Demo\n#lang-pulse\nfn bump (x:ref int) { x := 1; }\n";
        let (lang, parsed) = PddLang::FStar.for_source(source.to_string());
        assert_eq!(lang, PddLang::Pulse);
        assert_eq!(parsed, "module Demo\n           \nfn bump (x:ref int) { x := 1; }\n");
        assert_eq!(parsed.len(), source.len());

        let mut pattern = Pattern::try_new("fn $NAME $$$ { $$$ }", lang).unwrap();
        pattern.strictness = MatchStrictness::Smart;
        let root = lang.ast_grep(&parsed);
        assert!(!root.root().dfs().any(|node| node.is_error() || node.is_missing()));
        let found = root.root().find_all(pattern).next().expect("Pulse fn matches");
        assert_eq!(found.get_env().get_match("NAME").unwrap().text(), "bump");

        // Only a line that is exactly the pragma switches the file; mentions elsewhere do not.
        let mention = "module Demo\n(* write #lang-pulse to switch *)\nlet x = 1\n";
        assert_eq!(PddLang::FStar.for_source(mention.to_string()).0, PddLang::FStar);
        assert_eq!(PddLang::Python.for_source("#lang-pulse\n".to_string()).0, PddLang::Python);
    }

    /// The language rule as it was before the kernel decided it: the special names, then `Path::extension`.
    fn special_before(name: &str) -> Option<PddLang> {
        if matches!(name, "Makefile" | "makefile" | "GNUmakefile") {
            return Some(PddLang::Make);
        }
        if matches!(name, "Justfile" | "justfile") {
            return Some(PddLang::Just);
        }
        if name == "CMakeLists.txt" {
            return Some(PddLang::Cmake);
        }
        if name == "Dockerfile"
            || name == "dockerfile"
            || name.starts_with("Dockerfile.")
            || name.starts_with("dockerfile.")
            || name == "Containerfile"
            || name == "containerfile"
        {
            return Some(PddLang::Dockerfile);
        }
        if name == ".emacs" {
            return Some(PddLang::EmacsLisp);
        }
        let stem = name.strip_prefix('.').unwrap_or(name);
        let rc = [
            "zshrc", "zshenv", "zprofile", "zlogin", "zlogout", "zsh_aliases", "bashrc", "bash_profile",
            "bash_login", "bash_logout", "bash_aliases", "profile", "kshrc", "mkshrc", "shrc",
        ];
        rc.contains(&stem).then_some(PddLang::Bash)
    }

    /// Each name joined from up to `count` of `pieces`.
    fn names(pieces: &[&str], count: usize) -> Vec<String> {
        let mut all = vec![String::new()];
        let mut last = vec![String::new()];
        for _ in 0..count {
            last = last.iter().flat_map(|name| pieces.iter().map(move |piece| format!("{name}{piece}"))).collect();
            all.extend(last.iter().cloned());
        }
        all
    }

    // The kernel reads a file's name as bytes; Rust's Path reads it as an OsStr. On every name joined from these pieces,
    // dots, multi-byte text and the special names among them, both give the same special name and extension.
    #[test]
    fn the_kernel_language_rule_agrees_with_the_special_names_and_path_extension() {
        let pieces = [
            "a", ".", "..", "é", "-", " ", "\u{3000}", "Makefile", "bashrc", "zshrc", "Dockerfile", "CMakeLists", "rs",
            "txt", "emacs",
        ];
        for name in names(&pieces, 3) {
            let special = match classify(&name) {
                Choice::Special(special) => Some(match special {
                    Special::Make => PddLang::Make,
                    Special::Just => PddLang::Just,
                    Special::Cmake => PddLang::Cmake,
                    Special::Dockerfile => PddLang::Dockerfile,
                    Special::EmacsLisp => PddLang::EmacsLisp,
                    Special::Bash => PddLang::Bash,
                }),
                _ => None,
            };
            assert_eq!(special, special_before(&name), "special name of {name:?}");
            let extension = extension_start(&name).map(|at| &name[at..]);
            assert_eq!(extension, Path::new(&name).extension().and_then(|ext| ext.to_str()), "extension of {name:?}");
        }
    }

    /// The Pulse pragma lines as they were found before the kernel found them.
    fn pragma_lines_before(source: &str) -> Vec<usize> {
        let mut pragmas = Vec::new();
        let mut offset = 0;
        for line in source.split_inclusive('\n') {
            if line.trim_end() == PULSE_PRAGMA {
                pragmas.push(offset);
            }
            offset += line.len();
        }
        pragmas
    }

    // The kernel's 25 White_Space code points are the ones str::trim_end takes off: with every character after the
    // pragma, and on every source joined from these pieces, both find the same lines.
    #[test]
    fn the_kernel_finds_the_pulse_pragma_lines_that_trim_end_finds() {
        for c in (0..=0x10ffff_u32).filter_map(char::from_u32) {
            let source = format!("#lang-pulse{c}\nx\n  #lang-pulse{c}{c}");
            assert_eq!(pulse_pragma_lines(&source), pragma_lines_before(&source), "after {c:?}");
        }
        let pieces = ["#lang-pulse", "\n", "\r\n", " ", "\t", "\u{85}", "\u{a0}", "\u{3000}", "\u{2028}", "x", "é"];
        for source in names(&pieces, 4) {
            assert_eq!(pulse_pragma_lines(&source), pragma_lines_before(&source), "in {source:?}");
        }
    }

    #[test]
    fn infers_special_filenames_and_extensions() {
        let cases = [
            ("Makefile", "make"),
            ("GNUmakefile", "make"),
            ("Justfile", "just"),
            ("CMakeLists.txt", "cmake"),
            ("Dockerfile.dev", "dockerfile"),
            ("app.dockerfile", "dockerfile"),
            ("Containerfile", "dockerfile"),
            (".emacs", "emacs-lisp"),
            (".zshrc", "bash"),
            ("foo.rs", "verus"),
            ("foo.py", "python"),
            ("foo.pl", "perl"),
            ("foo.proto", "protobuf"),
            ("foo.tla", "tlaplus"),
            ("Demo.fst", "fstar"),
            ("Demo.fsti", "fstar"),
            ("Max.dfy", "dafny"),
            ("Basic.lean", "lean"),
        ];
        for (path, expected) in cases {
            assert_eq!(
                PddLang::from_path(Path::new(path)).map(PddLang::canonical_name),
                Some(expected),
                "inference for {path}"
            );
        }
    }
}
