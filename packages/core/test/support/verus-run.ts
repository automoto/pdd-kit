/** The id cargo gives the package `name` at /x, in its metadata and in each record of its builds. */
export const packageId = (name: string) => `path+file:///x#${name}@0.1.0`;

/**
 * What `cargo verus verify --message-format=json -- --output-json` writes on standard output for one test target, as the
 * pinned cargo and Verus write it: vstd's plain result line, a compiler-message of the package (`package`, else the
 * crate's name) for each error given (at `file`, a line and its columns, the primary span), Verus's JSON document for the
 * target's crate, and cargo's build-finished record.
 */
export function verusRunOutput(options: { crate: string; package?: string; target?: { name: string; kind: string[] }; errors?: readonly { file: string; line: number; column?: number; endColumn?: number; message?: string }[]; verified?: number; vir?: boolean; functions?: readonly string[] }): string {
  const target = options.target ?? { name: options.crate, kind: ["lib"] };
  const errors = options.errors ?? [];
  const lines = ["verification results:: 2357 verified, 0 errors"];
  for (const error of errors) {
    lines.push(JSON.stringify({
      reason: "compiler-message", package_id: packageId(options.package ?? options.crate), manifest_path: "/x/Cargo.toml", target: { kind: target.kind, crate_types: target.kind, name: target.name, src_path: "/x/src/lib.rs", edition: "2021", doc: true, doctest: true, test: true },
      message: {
        rendered: `error: ${error.message ?? "precondition not satisfied"}\n`, $message_type: "diagnostic", children: [], code: null, level: "error", message: error.message ?? "precondition not satisfied",
        spans: [
          { byte_start: 1, byte_end: 2, column_end: 10, column_start: 9, expansion: null, file_name: "/home/u/.cargo/git/checkouts/verus/vstd/pervasive.rs", is_primary: false, label: "failed precondition", line_end: 214, line_start: 214, suggested_replacement: null, suggestion_applicability: null, text: [] },
          { byte_start: 1, byte_end: 2, column_end: error.endColumn ?? (error.column ?? 5) + 10, column_start: error.column ?? 5, expansion: null, file_name: error.file, is_primary: true, label: null, line_end: error.line, line_start: error.line, suggested_replacement: null, suggestion_applicability: null, text: [] },
        ],
      },
    }));
  }
  const functions = options.functions ?? [`${options.crate}::spots::refute`, "vstd::pervasive::runtime_assert"];
  lines.push(JSON.stringify({
    "func-details": Object.fromEntries(functions.map(name => [name, { obligation_proof_notes: [], failed_proof_notes: [] }])),
    "verification-results": { "encountered-error": errors.length > 0, "encountered-vir-error": options.vir ?? false, success: errors.length === 0, verified: options.verified ?? 1, errors: errors.length, "is-verifying-entire-crate": true },
    verus: { profile: "release", version: "0.2026.11.29.f823b28", platform: { os: "linux", arch: "x86_64" }, toolchain: "1.100.0-x86_64-unknown-linux-gnu", commit: "f823b28ad5034dfc7cd88674241558cf543682e0" },
  }, null, 2));
  lines.push(JSON.stringify({ reason: "build-finished", success: errors.length === 0 }));
  return `${lines.join("\n")}\n`;
}

/**
 * A VIR log (`--log vir`'s crate.vir) as the pinned Verus writes one, declaring each function given: its path as the log
 * prints it (`counter::t%spots::refute`) and where it is declared.
 */
export function verusLog(functions: readonly { path: string; file: string; line: number; column?: number }[]): string {
  // A function's module, as the log prints it: a crate's root module is `counter::`.
  const moduleOf = (path: string) => path.slice(0, path.lastIndexOf("::")).includes("::") ? path.slice(0, path.lastIndexOf("::")) : `${path.slice(0, path.lastIndexOf("::"))}::`;
  const forms = functions.map(({ path, file, line, column = 1 }) =>
    `(@ "${file}:${line}:${column}: ${line}:${column + 20} (#0)" (Function :name (Fun :path ${path}) :owning_module ${moduleOf(path)} :mode Exec :item_kind (ItemKind Function) :attrs (FunctionAttrs) :proxy None :require () :ensure ()))\n`);
  return `${forms.join("")}(arch_word_bits (ArchWordBits Either32Or64))\n`;
}
