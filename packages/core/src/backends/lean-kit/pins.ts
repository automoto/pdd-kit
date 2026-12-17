/**
 * The pinned Lean toolchain: the toolchain LemmaScript pins (`lscPin.lean`, src/backends/lemmascript/lsc.ts), with the
 * commit its release's tag names, where `pdd-kit tool lemmascript source` reads Lean's own source, and each zip archive
 * the release publishes, by the target it is built for, with the SHA-256 the GitHub release lists for it. Each archive
 * holds one folder, `lean-<version>-<platform>`, the toolchain itself, with its `bin/lean`.
 */
export const leanToolchainPin = {
  toolchain: "leanprover/lean4:v4.34.0",
  version: "4.34.0",
  commit: "293d5d0c0c3f3dded4688b3ccd6a33939ac5102b",
  archives: {
    "x86_64-unknown-linux-gnu": { file: "lean-4.34.0-linux.zip", sha256: "5f14e0f3762058a529b1598f4355e6787c5f155be1bcce72ae288b9c35e3adb4" },
    "aarch64-unknown-linux-gnu": { file: "lean-4.34.0-linux_aarch64.zip", sha256: "e66b1de1a849cc8eac59a79884462f58d4776965e40e1b4ecf7bb43fd87c612f" },
    "x86_64-apple-darwin": { file: "lean-4.34.0-darwin.zip", sha256: "75a2a4b8e3d35680e8f51fae5a42c79702f463dd73ee1520fb61e5a9143e336c" },
    "aarch64-apple-darwin": { file: "lean-4.34.0-darwin_aarch64.zip", sha256: "b19b8afd6327112d45305fb71a420e60ddf0ef7d7049108b03e1451df4eda88e" },
    "x86_64-pc-windows-msvc": { file: "lean-4.34.0-windows.zip", sha256: "d382797e1abb1becd1b22593c059c223bf0698f6593bb9cdeddbf7fe23f54ca0" },
  },
} as const;

export const nativeLeanPin = {
  toolchain: "leanprover/lean4:v4.37.0",
  version: "4.37.0",
  commit: "8ace68f13a4e75a6379035dc8cb6366221ca8c1d",
  archives: {
    "x86_64-unknown-linux-gnu": { file: "lean-4.37.0-linux.zip", sha256: "aba0baaef9b6d0bbf98a512ffc3c00eb0902a1c2ed51abf150a684b6d057f06f" },
    "aarch64-unknown-linux-gnu": { file: "lean-4.37.0-linux_aarch64.zip", sha256: "5c81efcac349b67655a1d377f0031e860373e5cd242150b713cff2643603303c" },
    "x86_64-apple-darwin": { file: "lean-4.37.0-darwin.zip", sha256: "98f08a2bbaee6cdc6c35e2987cf3f4621e5aeea1bff0c59b9e73ad5f304c235b" },
    "aarch64-apple-darwin": { file: "lean-4.37.0-darwin_aarch64.zip", sha256: "22a9cc9e9455c02ffa94cbdc6ba4159a8e947785cb95772b536f84efd7337c1d" },
    "x86_64-pc-windows-msvc": { file: "lean-4.37.0-windows.zip", sha256: "549861eabe3115f8af3dcfffb72a0c92e768ae17a9df1900c0c719d5d49d2b73" },
  },
} as const;

/**
 * The elan that installs and runs that toolchain: elan's release `version`, whose tag names `commit`, and each archive the
 * release publishes, by the target it is built for, with the SHA-256 the GitHub release lists for it. Each archive holds
 * one file, `elan-init` (`elan-init.exe` on Windows), the installer elan's own elan-init.sh downloads and runs.
 */
export const elanPin = {
  version: "4.5.0",
  commit: "36ddaff586712bd1b667caf5ee2a55137eb5a89a",
  archives: {
    "x86_64-unknown-linux-gnu": { file: "elan-x86_64-unknown-linux-gnu.tar.gz", sha256: "797beeb1244d07a6887942f85b32b5c03339c5a69adbb24ffa6ca747eb6bd5e4" },
    "aarch64-unknown-linux-gnu": { file: "elan-aarch64-unknown-linux-gnu.tar.gz", sha256: "bcbd317af7c5b6a14c55cbaa601045f4bd2513ec36ae38cc0764bd894e270695" },
    "x86_64-apple-darwin": { file: "elan-x86_64-apple-darwin.tar.gz", sha256: "bc2d0b6e303237480fe03080469f758748775a3f84d84c979e6ecce0517f425e" },
    "aarch64-apple-darwin": { file: "elan-aarch64-apple-darwin.tar.gz", sha256: "168e74a381e01c4d6d322f04dc72ab08fec416cbfb3aaa7805f209231f61acf6" },
    "x86_64-pc-windows-msvc": { file: "elan-x86_64-pc-windows-msvc.zip", sha256: "299606d5465efeb44be5601366c4867e668ca0bad96cf3d4e25654f8e271853c" },
  },
} as const;

/**
 * The commands elan is, at the pinned elan: elan runs as the command its file is named, so elan-init installs it as each
 * (its `TOOLS`, src/elan-cli/self_update.rs at v4.5.0), as hard links of one file, with no other way.
 */
export const elanCommands = ["elan", "lean", "leanpkg", "leanchecker", "leanc", "leanmake", "lake", "lean-beam", "lean-beam-mcp"] as const;

/** The folder elan keeps a toolchain in, under its `toolchains`: `leanprover/lean4:v4.34.0` is `leanprover--lean4---v4.34.0`. */
export const elanToolchainFolder = (toolchain: string) => toolchain.replaceAll("/", "--").replaceAll(":", "---");
