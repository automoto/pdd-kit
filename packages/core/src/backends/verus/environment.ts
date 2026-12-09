import { accessSync, constants, existsSync, mkdirSync, readFileSync, statSync } from "node:fs";
import { delimiter, dirname, isAbsolute, join, resolve } from "node:path";

/** The PATH entries of `env`. */
export const pathEntries = (env: NodeJS.ProcessEnv) => (env.PATH ?? "").split(delimiter).filter(Boolean);

const executable = (path: string) => {
  try {
    accessSync(path, constants.X_OK);
    return statSync(path).isFile();
  } catch {
    return false;
  }
};

/** The directory on `env`'s PATH that holds `cargo-verus`, the program `cargo verus` runs; undefined when none does. */
export const cargoVerusOnPath = (env: NodeJS.ProcessEnv) => pathEntries(env).find(entry => executable(join(entry, "cargo-verus")));

/** What a Verus bundle's own version.json records: its release, its vstd commit and the Rust toolchain it was built with. */
export type BundleVersion = { version: string; commit: string; toolchain: string };

/** The version.json of the Verus bundle in `directory`, or undefined when it has none that reads. */
export function bundleVersion(directory: string): BundleVersion | undefined {
  try {
    const verus = (JSON.parse(readFileSync(join(directory, "version.json"), "utf8")) as { verus?: Partial<BundleVersion> }).verus;
    if (typeof verus?.version !== "string") return undefined;
    return { version: verus.version, commit: String(verus.commit ?? ""), toolchain: String(verus.toolchain ?? "") };
  } catch {
    return undefined;
  }
}

/**
 * The rustup channel a bundle's toolchain names: its version.json reads like `1.100.0-x86_64-unknown-linux-gnu
 * (overridden by environment variable RUSTUP_TOOLCHAIN)`, and only `1.100.0` is the channel; the host and the note are not.
 */
export function bundleChannel(toolchain: string): string | undefined {
  return /^((?:\d+\.\d+(?:\.\d+)?)|(?:stable|beta|nightly)(?:-\d{4}-\d{2}-\d{2})?)(?=-|\s|$)/.exec(toolchain.trim())?.[1];
}

/** The checkout `directory` is in, and, when it is a linked worktree, the main checkout its git directory belongs to. */
export function checkoutsOf(directory: string): string[] {
  for (let at = resolve(directory); ; at = dirname(at)) {
    const git = join(at, ".git");
    if (existsSync(git)) {
      try {
        // A main checkout's .git is a folder: reading it fails with EISDIR, and the catch below says so.
        const gitdir = /^gitdir:\s*(.+)$/m.exec(readFileSync(git, "utf8"))?.[1]?.trim();
        if (!gitdir) return [at];
        const own = isAbsolute(gitdir) ? gitdir : resolve(at, gitdir);
        const common = readFileSync(join(own, "commondir"), "utf8").trim();
        const main = dirname(isAbsolute(common) ? common : resolve(own, common));
        return main === at ? [at] : [at, main];
      } catch {
        return [at];
      }
    }
    if (dirname(at) === at) return [];
  }
}
