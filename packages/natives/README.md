# @githubnext/pdd-kit-natives

This package is the native module behind `ast_grep`: a Rust [napi-rs](https://napi.rs) addon that runs [ast-grep](https://ast-grep.github.io) over 62 tree-sitter grammars. It is for contributors who build or change the addon. To search code, see [Structural source search](../core/docs/ast-grep.md).

## Build it from source

You need stable Rust with Cargo ([rustup](https://rustup.rs)) and a C compiler (MSVC on Windows). From the repository root, run:

```bash
npm install
npm run build:native
```

The build writes `pdd-kit-natives.PLATFORM.node` next to `index.js`, and Git ignores it. `PLATFORM` is the napi-rs name of the host, such as `linux-x64-gnu`, `darwin-arm64`, or `win32-x64-msvc`.

To build only when no module loads on this host, run:

```bash
npm run ensure --workspace @githubnext/pdd-kit-natives
```

If the build fails, `ensure` exits `1` with the build error. To skip it, set `PDD_KIT_SKIP_NATIVE_BUILD=1`.

## Test the module

To run the tests, run:

```bash
npm run test --workspace @githubnext/pdd-kit-natives    # cargo test: the Rust unit tests
node --test packages/natives/test/*.test.ts             # the loader and build helpers
```

## How the module loads

The loader, `index.js`, comes from `napi build`, so do not edit it by hand. It checks that a platform package carries this package's version, and `scripts/release-version.mjs --set` changes that version with the others, as `napi build` would write it. It tries two places, in this order:

1. The build in this folder.
2. The platform package `@githubnext/pdd-kit-natives-PLATFORM`, which a release installs as an optional dependency (`npm/PLATFORM/`).

<details>
<summary>Loader helpers and grammar sources</summary>

`binding.mjs` wraps the loader for the rest of PDD Kit:

- `loadNativeBinding()` returns the module. When no module loads, it throws an error that names the fix. The fix is the build command in a checkout, or the missing platform package in an install.
- `ensureNativeModule()` is what `npm run ensure` runs. It loads the module in a child process, and builds it only when no module loads.

The grammars come from three places:

- `Cargo.toml` pins each grammar crate.
- `vendor/` holds five parsers that `build.rs` compiles: `tree-sitter-verus`, `tree-sitter-fstar` (F\* and Pulse), `tree-sitter-lean`, `tree-sitter-perl`, and `tree-sitter-just`.
- `src/language.rs` maps file extensions to grammars.

</details>
