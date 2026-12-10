import type { Platform } from "../install.ts";

/** The git source of Verus, which provides vstd: the one dependency source the backend's pin names. */
export const verusSource = "https://github.com/verus-lang/verus.git";

/**
 * The Verus release this backend was built and checked against, the vstd commit that release was built from, as its
 * version.json records it and its tag names, and the SHA-256 of its bundle for each platform it ships, by the platform's
 * name in Node (`verus-<version>-arm64-macos.zip` is `darwin-arm64`'s; see verusBundleName). Each is the digest the
 * GitHub release lists for that asset.
 */
export const verusRelease = {
  version: "0.2026.11.29.f823b28",
  commit: "f823b28ad5034dfc7cd88674241558cf543682e0",
  sha256: {
    "linux-x64": "1cb9ec46bb68674a46697f1abb50b2471eda7bd91604cc5fca616821678acb16",
    "linux-arm64": "04d4734090552428266cf1b15435f0b604603c4b9ec02dbb1dd1120e62bc3e09",
    "darwin-arm64": "ba1f2414ad310b244e5ce69d92346cce69f63d03a3ebb74e452f5e064335e45d",
    "darwin-x64": "41e7fc6f9b479404c2b62eaaa3ba3ea818e0b5aa7841afb51cafc5419f2d989c",
    "win32-x64": "40e564b0cb5d2407185a1f0a8c5598734ca2c13878284b53b055fe9cc13002e4",
    "win32-arm64": "8d693ef5bcbd53623bf91251f98807dd63fa3f30a5b9e6555f43ddf71877e34e",
  },
} as const satisfies { version: string; commit: string; sha256: Record<Exclude<Platform, `${string}-musl`>, string> & Partial<Record<Platform, string>> };

/**
 * The Rust release the Verus release runs on, as its version.json names it, and the date of the folder of
 * static.rust-lang.org/dist its archives are in, the date its channel manifest records. Every Rust pin is of this release
 * ({@link verusRustPin}, {@link verusRustSrcPin}, {@link verusRustToolsPin}, and the WebAssembly target's standard library
 * in web-test-pins.ts), each URL made from it, so no two can name different releases.
 */
export const verusRust = { version: "1.100.0", date: "2026-11-12" } as const;

/** The URL of the archive `name` of {@link verusRust}, for `target` (a platform's `x86_64-unknown-linux-gnu`) or for every platform. */
export const rustArchive = (name: string, target?: string) => `https://static.rust-lang.org/dist/${verusRust.date}/${name}-${verusRust.version}${target === undefined ? "" : `-${target}`}.tar.gz`;

/**
 * The Rust toolchain that Verus release runs on ({@link verusRust}): the components a minimal rustup profile installs,
 * from the Rust release's own archives, each with the SHA-256 its channel manifest (`channel-rust-<version>.toml`) lists.
 * The same release's `x86_64-pc-windows-msvc` toolchain is `windows`.
 */
export const verusRustPin = {
  toolchain: `${verusRust.version}-x86_64-unknown-linux-gnu`,
  components: [
    { name: "rustc", url: rustArchive("rustc", "x86_64-unknown-linux-gnu"), sha256: "67b0e85ff4b3eee83c48b8ae1da10dd0bcd60b43d02cd0e7df78c59d19f6b960" },
    { name: "cargo", url: rustArchive("cargo", "x86_64-unknown-linux-gnu"), sha256: "4e7fc3cbe98e23c88a3c6ce37f834e3ffbc91536789782c4c4a9670df6b16a49" },
    { name: "rust-std", url: rustArchive("rust-std", "x86_64-unknown-linux-gnu"), sha256: "61eb09d68b338e230d698716927bd4623049c9910ef4a4972e66d763d66ed9e1" },
  ],
  windows: {
    toolchain: `${verusRust.version}-x86_64-pc-windows-msvc`,
    components: [
      { name: "rustc", url: rustArchive("rustc", "x86_64-pc-windows-msvc"), sha256: "94301a26b63fa0861b4b5a588afa92310ae4a5aa1751609bbcef1142e9664baa" },
      { name: "cargo", url: rustArchive("cargo", "x86_64-pc-windows-msvc"), sha256: "3414e3504c016e8e17f9be2b359c1585c26a7589515bd775367b754a3a0a8c9d" },
      { name: "rust-std", url: rustArchive("rust-std", "x86_64-pc-windows-msvc"), sha256: "8f8d40104ab98eab12e5d48a3a8b1499d1fb14d1c01399954ea78e76a2693b0d" },
    ],
  },
} as const;

/**
 * The Rust release's rust-src, the same archive for every platform, with the SHA-256 its channel manifest lists: the
 * standard library's source, from which the trust account reads the traits rustc uses on its own (a `#[lang]` item's, or
 * an auto trait), installed into the toolchain of {@link verusRustPin}.
 */
export const verusRustSrcPin = {
  name: "rust-src",
  url: rustArchive("rust-src"),
  sha256: "f37ba90547b1075da3a0953742cab9f9e33b5c08bce747bb0ff8382537b2fa8c",
} as const;

/**
 * The rest of {@link verusRustPin}'s Linux toolchain, so rustup manages it as
 * a toolchain it installed: the release's rustfmt and clippy, each with the SHA-256 the channel manifest lists, and that
 * manifest itself (`channel`), with the SHA-256 the release publishes for it (`channel-rust-<version>.toml.sha256`).
 */
export const verusRustToolsPin = {
  components: [
    { name: "rustfmt", url: rustArchive("rustfmt", "x86_64-unknown-linux-gnu"), sha256: "b62ba6e046a5580c52f24a817101734b73e76ea0724fc6a21d57fba4db345ced" },
    { name: "clippy", url: rustArchive("clippy", "x86_64-unknown-linux-gnu"), sha256: "277a9abd9378561d11fb67a9eb5c08895e207d07dfd985a67197aa47e030856f" },
  ],
  channel: { url: `https://static.rust-lang.org/dist/channel-rust-${verusRust.version}.toml`, sha256: "3051e859570f64a8c5acb9d09e87425db52c7d97287c67e8f6d57d7d34ef9258" },
} as const;

/**
 * The rustup Verus runs its toolchain through: a rustup release's standalone `rustup-init` for Linux x86_64, which is
 * rustup itself when it runs by the name `rustup`, and its SHA-256 from the release's `rustup-init.sha256`; and the same
 * release's `rustup-init.exe` for Windows x86_64 (`windows`), which is rustup, cargo and rustc by those names. `commit`
 * is the commit its tag names. `init` is the release's `rustup-init` for each platform pdd-kit installs rustup on, as Node
 * names it (`<platform>-<arch>`), by its target triple, with the SHA-256 its `rustup-init.sha256` (`rustup-init.exe.sha256`
 * on Windows) lists: what pdd-kit downloads, checks and runs where a machine has no rustup.
 */
export const rustupPin = {
  version: "1.29.3",
  commit: "edbc831cec44dc2858a4a4dce768c74361d027dc",
  url: "https://static.rust-lang.org/rustup/archive/1.29.3/x86_64-unknown-linux-gnu/rustup-init",
  sha256: "b1c8cb14e30889e7e2999e6b69e62d9e9b9ffc0f4df8180564d306d9680e6c55",
  windows: {
    url: "https://static.rust-lang.org/rustup/archive/1.29.3/x86_64-pc-windows-msvc/rustup-init.exe",
    sha256: "38027d51d69a5d05493627a0634dbea52d6cd793c8f072d2373d3f4163eec7db",
  },
  init: {
    "linux-x64": { triple: "x86_64-unknown-linux-gnu", sha256: "b1c8cb14e30889e7e2999e6b69e62d9e9b9ffc0f4df8180564d306d9680e6c55" },
    "linux-arm64": { triple: "aarch64-unknown-linux-gnu", sha256: "9f608c142e0e38a78957d0661ba1dfaf0b6fb37184cfaa4b9a0aa57af6184282" },
    "darwin-arm64": { triple: "aarch64-apple-darwin", sha256: "63752a1919a3a4793173ec70f8f212621a7ce38ba6a246095984482f4de20f9f" },
    "darwin-x64": { triple: "x86_64-apple-darwin", sha256: "bc107f1fb0228de7fa32413c89c1b305cea9cd256e94b01150cd054128145429" },
    "win32-x64": { triple: "x86_64-pc-windows-msvc", sha256: "38027d51d69a5d05493627a0634dbea52d6cd793c8f072d2373d3f4163eec7db" },
    "win32-arm64": { triple: "aarch64-pc-windows-msvc", sha256: "407e0d72f81d26a01f9d032b8317908cbb2917ba22765474b682b41390792ad9" },
  },
} as const;

/**
 * The Z3 the Verus release bundles, as Verus's source at {@link verusRelease}'s commit names it
 * (`source/cargo-verus-toolchains/src/external_deps.rs`), and the commit its tag `z3-<version>` names.
 */
export const verusZ3 = { version: "4.16.0", commit: "ddb49568d3520e99799e364fb22f35fc67d887b1" } as const;
