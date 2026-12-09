use std::path::PathBuf;

/// Compiles one vendored tree-sitter parser (`parser.c` plus its optional
/// `scanner.c`) from `vendor/<dir>` into the static library `library`, which
/// exports the `tree_sitter_<language>` symbol that `language.rs` declares.
///
/// `scanner_asserts` leaves the scanner's own assertions on. tree-sitter-just's
/// scanner refuses to compile without them (`#ifdef NDEBUG #error`), and zig cc,
/// which cross-compiles the musl and portable glibc builds, defines NDEBUG for
/// every optimized build. Undefine it, as a plain gcc or clang build never
/// defined it.
fn compile_vendored(dir: &str, library: &str, scanner_asserts: bool) {
    let vendor_dir = PathBuf::from("vendor").join(dir);
    let parser = vendor_dir.join("parser.c");
    let scanner = vendor_dir.join("scanner.c");

    println!("cargo:rerun-if-changed={}", parser.display());
    println!("cargo:rerun-if-changed={}", scanner.display());
    for header in ["parser.h", "alloc.h", "array.h"] {
        println!(
            "cargo:rerun-if-changed={}",
            vendor_dir.join("tree_sitter").join(header).display()
        );
    }

    let mut build = cc::Build::new();
    build.std("c11");
    if scanner_asserts {
        build.flag_if_supported("-UNDEBUG");
    }
    // Scanners' comments hold UTF-8, which MSVC reads as the system code page without this flag.
    if build.get_compiler().is_like_msvc() {
        build.flag("/utf-8");
    }
    build
        .include(&vendor_dir)
        .file(parser)
        .file(scanner)
        .compile(library);
}

/// Compiles tree-sitter-fstar's two parsers, F* (`src/`) and Pulse (`pulse/src/`), into one static library. The
/// layout mirrors the upstream repository because Pulse's scanner includes `../../src/scanner.c`.
fn compile_fstar() {
    let vendor_dir = PathBuf::from("vendor/tree-sitter-fstar");
    let sources = [
        "src/parser.c",
        "src/scanner.c",
        "pulse/src/parser.c",
        "pulse/src/scanner.c",
    ];
    let mut build = cc::Build::new();
    build
        .std("c11")
        .include(vendor_dir.join("src"))
        .include(vendor_dir.join("pulse/src"));
    // The scanner's comments hold UTF-8, which MSVC reads as the system code page without this flag.
    if build.get_compiler().is_like_msvc() {
        build.flag("/utf-8");
    }
    for source in sources {
        build.file(vendor_dir.join(source));
    }
    build.compile("tree_sitter_fstar");
    for file in sources.into_iter().chain([
        "src/unicode.h",
        "src/tree_sitter/parser.h",
        "src/tree_sitter/alloc.h",
        "src/tree_sitter/array.h",
        "pulse/src/tree_sitter/parser.h",
        "pulse/src/tree_sitter/alloc.h",
        "pulse/src/tree_sitter/array.h",
    ]) {
        println!(
            "cargo:rerun-if-changed={}",
            vendor_dir.join(file).display()
        );
    }
}

fn main() {
    napi_build::setup();

    compile_vendored("tree-sitter-verus", "tree_sitter_verus", false);
    compile_vendored("tree-sitter-just", "tree_sitter_just", true);
    // The published tree-sitter-perl 1.1.2, the only release, pins tree-sitter
    // 0.26, which cannot link beside ast-grep-core 0.51's tree-sitter 0.27.
    compile_vendored("tree-sitter-perl", "tree_sitter_perl", false);
    // tree-sitter-fstar is not on crates.io. One repository holds both grammars.
    compile_fstar();
    // Julian/tree-sitter-lean is not on crates.io.
    compile_vendored("tree-sitter-lean", "tree_sitter_lean", false);
}
