# Tool set build scripts

The `tools` workflow (`.github/workflows/tools.yml`) builds and publishes the archives of PDD Kit's tool set: one
archive per proof tool and platform.

The publisher can prepare a different F\* revision for C# before the installer uses it.
Run `node scripts/tools/inventory.mjs . --installer` to check the installer’s requirements.
Omit `--installer` to check the next tool set. Both inventories require the same platforms and aliases.

## What a run does

A run of the `tools` workflow has three stages:

1. It builds each archive from pinned upstream inputs, on each platform's own runner.
2. It installs each archive into an empty tools folder and runs a small proof with it.
3. For a pushed `tools-YYYY.MM.DD[.n]` tag on a commit that is on `main`, it publishes the archives as one GitHub
   Release. A pull request, a nightly run and a manual run build and smoke-test only.

A tag, a nightly run and a manual run build every family. A pull request builds only the families that its change
reaches. Its `plan` job (`.github/scripts/tools-plan.ts`) follows each family's scripts through what they import and
the paths that they name. It builds each family whose scripts read a changed file, the families that use that family's
zips, and the families whose zips those use. A change builds every family when it touches any of these:

- A file that every family reads, or that more than one family reads: the workflows, scripts/tools' own scripts, the
  installer, or a shared pin module.
- A path that the plan can't follow.

A deleted file builds the families whose scripts read it before the change. The plan reads the tree before the change
to tell, and builds every family when it can't read that tree.

When every change is core library code under `packages/core/src/` that the family scripts reach only by loading their pin
modules, and no changed line may set a pin, the families build on linux-x64 and win32-x64 only. Each family also keeps
the runner that stages its platform-independent tools. That excludes a module the family scripts load or name
themselves, the installer that the smokes install with, and a deletion. Any other change, or any doubt, builds on
every platform. Only a run that builds every family on every platform checksums the set. The `tools` check passes when
the plan passed and no job it planned failed.

A family's dependencies are listed in the plan's `familyJobs` table. `tests/tools-plan.test.ts` checks that table
against `tools.yml` and against the zips that each family's scripts read.

## The release

Each archive is named `<tool>-<version>-<platform>.zip`. An archive that serves every platform is `<tool>-<version>.zip`.
A tool too big for one archive comes in parts: `<tool>-<version>.part<N>.zip`.

The release also holds these files:

- Any upstream source archive (`.tar.gz` or `.tar.xz`) that a license asks the release to carry, unchanged.
- `SHA256SUMS`.
- `tools-manifest.json`. It lists every archive with its SHA-256, size, upstream inputs, the other tools it was built
  or checked with, and, for Linux, the oldest glibc it runs on. The workflow uploads it last, so its presence means
  the set is complete.

To check an archive's build provenance, run this command:

```sh
gh attestation verify ARCHIVE --repo githubnext/pdd-kit --signer-workflow githubnext/pdd-kit/.github/workflows/tools.yml
```

Replace `ARCHIVE` with the archive's file name.

## Pin a published tool set

Download `tools-manifest.json` and `SHA256SUMS` from the same release of `githubnext/pdd-kit`.
Check the tag and commit against the release workflow run. Compare both file digests with the GitHub release assets.
The workflow attests the archives, not the manifest. Verify the archive attestations with the command above.
Check each archive name and digest against both files.

Generate the pins from the manifest:

```sh
node scripts/tools/pin-archives.mjs tools-manifest.json SHA256 > verifier-pins.ts &&
  mv verifier-pins.ts packages/core/src/backends/verifier-pins.ts
```

Replace `SHA256` with the SHA-256 digest of `tools-manifest.json`.
Compare the generated pins with the release and the output of `node scripts/tools/inventory.mjs .`.
Keep the previous pins if any check fails.

The installer downloads each pinned archive with GitHub CLI. It verifies the SHA-256 digest before extraction.
The proof jobs in this repository use upstream pins to test a tool set before publication.

## Families

Each folder here builds one family of tools:

| Folder | Tools |
| --- | --- |
| `verus/` | Verus, and the Rust toolchain it runs on |
| `lean/` | Lean and elan, LemmaScript, and LemmaScript's Lake packages |
| `fstar/` | The F\* release for PAL and the prebuilt F\* nightly for pal-csharp |
| `tla/` | The TLA+ tools, Apalache, and the Java runtime |
| `palcs/` | pal-csharp, and the .NET runtime it runs on |
| `pal/` | PAL, as PAL's own package build (`make package`) makes it, with its F\* and z3 inside |

`.github/workflows/tools-family.yml` runs each family's scripts the same way.

### `build.sh`

The workflow sets these environment variables:

- `PLATFORM`: the platform to build for. One runner per family gets `any` and stages the family's platform-independent
  tools.
- `OUT`: the folder to stage into.
- `ZIPS`: a folder with the archives of the tools the family uses.
- `ROW`: for a family that builds one row at a time, the row to build. Empty means every row.
- `BUILD_CACHE`: a folder kept between pull request, nightly and manual runs for a long intermediate build, such as
  PAL's LLVM. Empty on a tag's run.

For `palcs/`, `build.sh` downloads Microsoft's archive of the .NET SDK that `palcsSdkPin` names. It checks the archive
by its SHA-256 and SHA-512 before it unpacks it, builds pal-csharp with that SDK alone, and records the archive as a
build input. It downloads the .NET runtime with `palcs/fetch.mjs`, which keeps a download only from an https URL whose
SHA-256, and SHA-512 when one is pinned, are the pinned ones. Which arguments it takes and which digests are wrong are
`packages/core/src/backends/pinned-download-rules.ts`'s proved rules. A run that fails leaves no file where it writes.

The script does these things:

- It downloads each upstream input, and stops unless the input's SHA-256, or its Git commit, is the one in code. When
  the code gives an input a `mirror`, such as GMP's and libiconv's sources from GNU, it downloads the input from the
  mirror if the input's own server doesn't answer. The same SHA-256 applies.
- It builds with no network after that.
- It stages each tool folder as `$OUT/<archive name without .zip>/`. Each folder holds `pdd-kit-build.json` (the tool,
  version, platform, inputs, and the tools it uses) and `licenses/`.
- It writes `$OUT/<archive name without .zip>.inputs.json` beside each folder.

The workflow packs each folder with `pack-staged.sh`.

### `smoke.sh`

The workflow sets these environment variables:

- `PLATFORM`: the platform of the archives under test.
- `HOST_PLATFORM`: the runner's own platform, set only when it differs. For example, ARM64 Windows runs the x64
  archives.
- `ZIPS`, and the same folder as `DIST`: the archives of this platform and the platform-independent ones.
- `ROW`: as for `build.sh`.

The script installs the archives with the core's own installer into an empty tools folder under a temporary home. Then
it runs each tool's small proof, and checks that the tool refuses a false statement.

### `suite.sh`

A family that builds a tool from source can also have a `suite.sh`, with the same variables as `smoke.sh`. The workflow
runs it after the smoke test, to run the tool's own test suite against the archive.

## Other files

These scripts support every family:

| File | Does |
| --- | --- |
| `pack-staged.sh` | Packs each staged folder into an archive with `pack-zip.mjs`. For Linux and platform-independent tools, it first records in `pdd-kit-build.json` the glibc each platform's binaries need. |
| `pack-zip.mjs` | Packs a folder into a zip archive that the core's installer reads: entries sorted, fixed times, Unix modes, zstd compression. |
| `glibc-floor.mjs` | Finds the newest glibc symbol version that a folder's Linux binaries need, including the libraries inside its jars. |
| `inventory.mjs` | Names the archives a run must produce: each pinned tool at its version, on the platforms its family builds. |
| `manifest.mjs` | Writes `SHA256SUMS` and `tools-manifest.json` from the archives. It refuses a set that differs from the inventory. Which archives are missing or extra, which parts and pinned source archives are wrong, which names `SHA256SUMS` lists, and the tag and commit checks are `packages/core/src/tool-manifest-rules.ts`'s proved rules. |
| `zip-read.mjs` | Reads the entries of a zip archive or jar. It reads an archive only when each entry's bytes lie in the file, one after another before the central directory, and the end records' counts and offsets agree. |
| `unzip.sh` | Installs one archive the way the core does. The build, smoke and suite scripts use it. |
| `check-fstar-lib.mjs` | Checks an F\* library's modules in dependency order, as its Makefile would. Which modules can be checked next, and which files F\* gave no rule for, are `packages/core/src/fstar-lib-rules.ts`'s proved rules. |
