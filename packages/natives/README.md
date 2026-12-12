# @githubnext/pdd-kit-natives

This package is the native module behind `ast_grep`. It is a Rust [napi-rs](https://napi.rs) addon that runs [ast-grep](https://ast-grep.github.io) over 62 tree-sitter grammars. napi-rs builds Rust code into a module that Node.js loads. It also writes the crate files that `pdd-kit tool verus scaffold` makes or edits.

It reaches each file one folder at a time through folder handles, with [cap-std](https://github.com/bytecodealliance/cap-std), and never through a symbolic link (`src/contained.rs`). Before it makes or opens any path part below its held folder, it checks that each part is one valid name. Verus proves that operating-system name check in `kernel/src/contained.rs`.

This page is for contributors who build or change the module. To search code, see [Structural source search](../core/docs/ast-grep.md).

## Build it from source

You need these tools:

- [Node.js](https://nodejs.org) 24.20 or later, and a checkout of the repository with `npm ci` run in it.
- Stable Rust with Cargo ([rustup](https://rustup.rs)).
- A C compiler: GCC or Clang on Linux (on Debian and Ubuntu, `sudo apt install build-essential`), Xcode's command line tools on macOS, MSVC on Windows.

From the repository root, run:

```bash
npm run build:native
```

The build takes a few minutes. It writes `pdd-kit-natives.PLATFORM.node` next to [`index.js`](index.js), and Git ignores it. `PLATFORM` is the napi-rs name of the host, such as `linux-x64-gnu`, `darwin-arm64`, or `win32-x64-msvc`.

To check that the module loads, and build it only when none loads on this host, run:

```bash
npm run ensure --workspace @githubnext/pdd-kit-natives
```

It prints `PDD Kit's native module loads.` and exits `0` when a module loads. When the module is older than its Rust sources, it says so and names the rebuild command. When it builds the module, it prints `PDD Kit's native module is built.` If the build fails, it exits `1` with the build error. To skip the build, set `PDD_KIT_SKIP_NATIVE_BUILD=1`.

## Test the module

Build the module first, then run:

```bash
npm run test --workspace @githubnext/pdd-kit-natives          # cargo test: the Rust unit tests
node --test --test-force-exit packages/natives/test/*.test.ts  # the loader and build helpers
```

## If the module does not load

The error names the host's platform and the fix. In a checkout, it starts with `PDD Kit can't load its native module for PLATFORM`. For the errors of an installed PDD Kit, see [Fix a missing native module](../core/docs/ast-grep.md#fix-a-missing-native-module). Follow these steps:

1. Check that `PDD_KIT_SKIP_NATIVE_BUILD` is not set.
1. In a checkout, run `npm run build:native`, then `npm run ensure --workspace @githubnext/pdd-kit-natives`.
1. Check that the `.node` file's name has the host's `PLATFORM`. A module built on another platform does not load.
1. In an install from a release, reinstall PDD Kit. The release carries the module for its platform. A platform without a release build needs an install from source.

### If the module is older than the checkout

A module built before you pulled new Rust sources still loads, but it may answer in a shape this PDD Kit does not take. A command that reads a project's files through the module then stops with an error that starts with `PDD Kit's native module doesn't match this PDD Kit`. `pdd-kit tool BACKEND trust-gate` stops before it writes the trust gate, so the gate keeps every backend it served. Run `npm run build:native` in the checkout, then run the command again.

## How the module loads

The loader, `index.js`, comes from `napi build`, and each build writes it again, so do not edit it by hand. Change the loading in [`binding.mjs`](binding.mjs) instead.

<details>
<summary>Where the loader looks, and what binding.mjs adds</summary>

The loader checks that a platform package carries this package's version. Keep it at `0.0.0` in the checkout. The [release workflow](../../docs/agent-guides/releasing.md) sets the version from the tag before it builds the module. The loader tries two places, in this order:

1. The build in this folder. Each release archive includes it.
1. The platform package `@githubnext/pdd-kit-natives-PLATFORM`, if present. The release workflow doesn't publish these packages to a registry.

`binding.mjs` wraps the loader for the rest of PDD Kit:

- `loadNativeBinding()` returns the module. When no module loads, it throws the error that names the fix.
- `ensureNativeModule()` is what `npm run ensure` runs. It loads the module in a child process, and builds it only when no module loads. In a release, which has no Rust sources, it never builds. It prints the platform, the error codes of loading the module's two places, and what to do. It never prints the loader's own text, which can name private paths.
- `nativeModuleProblem()` returns that message, or nothing when the module loads. `pdd-kit setup` prints it as its last line.

</details>

## Add a grammar

The grammars come from three places: [`Cargo.toml`](Cargo.toml) pins each grammar crate, [`vendor/`](vendor/) holds five parsers that [`build.rs`](build.rs) compiles, and [`src/language.rs`](src/language.rs) maps file extensions to grammars.

<details>
<summary>Steps to add a grammar</summary>

To add a grammar, follow these steps:

1. Add the grammar's crate to `[dependencies]` in `Cargo.toml`. If it has no usable crate, vendor it as the others are. Put its parser files, `LICENSE` and a `PROVENANCE` file under `vendor/tree-sitter-NAME/`. Compile it in `build.rs`. Add it to the vendored grammars in [`THIRD_PARTY_NOTICES.md`](../../THIRD_PARTY_NOTICES.md).
1. In `src/language.rs`, add the grammar at each place that an existing one, such as `Astro`, appears: `impl_lang!`, the `PddLang` variant, the list of every language, its name, its file extensions, and a test case in `mod tests`.
1. Add the name to the "Every language" list in the `ast_grep` description (`packages/core/src/tools/ast-grep.ts`).
1. Build and test: `npm run build:native`, then the commands in [Test the module](#test-the-module) and `node --test --test-force-exit packages/core/test/ast-grep.test.ts`.
1. Update the grammar count ("62") here and in [`docs/agent-guides/ast-grep.md`](../../docs/agent-guides/ast-grep.md). Add the grammar to the table of grammars in the usage page, [`packages/core/docs/ast-grep.md`](../core/docs/ast-grep.md), and update its count.

A new grammar needs no description pattern. To add one, see [Change the tool](../../docs/agent-guides/ast-grep.md#change-the-tool).

</details>
