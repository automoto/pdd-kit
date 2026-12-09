import { execFileSync } from "node:child_process";
import { chmodSync, copyFileSync, existsSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { randomUUID } from "node:crypto";
import { tmpdir } from "node:os";
import { delimiter, dirname, join } from "node:path";

/** The environment the test process started with, before a test swaps PATH or a Rust home for its own. */
const startEnv = { ...process.env };

const windows = process.platform === "win32";

/** The folders of the starting PATH, whatever case Windows gave its name. */
const startPath = (Object.entries(startEnv).find(([name]) => name.toUpperCase() === "PATH")?.[1] ?? "").split(delimiter).filter(Boolean);

/**
 * Where Git for Windows is installed: the folder above the git.exe or sh.exe the starting PATH names (in `cmd`, `bin`,
 * `usr\bin` or `mingw64\bin`) that holds `bin\sh.exe`.
 */
function gitRoot(): string {
  for (const program of ["git.exe", "sh.exe"]) {
    for (const folder of startPath) {
      if (!existsSync(join(folder, program))) continue;
      for (let root = dirname(folder), up = 0; up < 3; root = dirname(root), up++) if (existsSync(join(root, "bin", "sh.exe"))) return root;
    }
  }
  throw new Error("a stand-in program on Windows runs its script with Git for Windows' sh, and no git.exe or sh.exe on PATH is in a Git for Windows install");
}

/**
 * The launcher every stand-in program is on Windows: `<name>.exe` runs the POSIX shell script `<name>` beside it with
 * Git for Windows' `bin\sh.exe`, which puts Git's own tools on the script's PATH, passing its arguments, standard
 * streams and environment through, and exits with the script's code. MSYS leaves the arguments as they are.
 */
const launcherSource = (sh: string) => `use std::process::{exit, Command};
fn main() {
    let script = std::env::current_exe().expect("own path").with_extension("");
    let status = Command::new(${JSON.stringify(sh)})
        .arg(&script)
        .args(std::env::args_os().skip(1))
        .env("MSYS_NO_PATHCONV", "1")
        .env("MSYS2_ARG_CONV_EXCL", "*")
        .status();
    match status {
        Ok(status) => exit(status.code().unwrap_or(1)),
        Err(error) => {
            eprintln!("stand-in {}: {}", script.display(), error);
            exit(127)
        }
    }
}
`;

let launcher: string | undefined;

/** The launcher, built once a process with the rustc of the starting PATH, into a folder removed when the process exits. */
function builtLauncher(): string {
  if (launcher) return launcher;
  const dir = mkdtempSync(join(tmpdir(), "pdd-kit-stand-in-"));
  process.on("exit", () => rmSync(dir, { recursive: true, force: true }));
  writeFileSync(join(dir, "launcher.rs"), launcherSource(join(gitRoot(), "bin", "sh.exe")));
  execFileSync("rustc", ["--edition", "2021", "-C", "opt-level=1", "-o", "launcher.exe", "launcher.rs"], { env: startEnv, cwd: dir, stdio: ["ignore", "ignore", "pipe"] });
  launcher = join(dir, "launcher.exe");
  return launcher;
}

/**
 * Writes `script`, a POSIX shell script, as the program `path` that a test puts on PATH in place of a real one, and
 * makes it run by its bare name the way pdd-kit starts programs: executable on Linux and macOS; on Windows, where a
 * program needs an `.exe` to be found by its name, also `<path>.exe`, a launcher that runs the script with Git's sh.
 * Returns the files it wrote.
 */
export function writeStandIn(path: string, script: string): string[] {
  writeFileSync(path, script);
  chmodSync(path, 0o755);
  if (!windows) return [path];
  copyFileSync(builtLauncher(), `${path}.exe`);
  return [path, `${path}.exe`];
}

/** The file a program named `name` is on this platform, as a stand-in writes it and pdd-kit finds it on PATH: `<name>.exe` on Windows. */
export const programFile = (name: string) => windows ? `${name}.exe` : name;

/**
 * The folders of the system's own programs a test's PATH keeps beside its stand-ins, as /usr/bin and /bin are on Linux
 * and macOS: on Windows, Windows' own folders (curl and tar) and Git for Windows' `bin` (git and sh).
 */
export function systemFolders(): string[] {
  if (!windows) return ["/usr/bin", "/bin"];
  const root = startEnv.SystemRoot ?? startEnv.SYSTEMROOT ?? "C:\\Windows";
  return [join(root, "System32"), root, join(gitRoot(), "bin")];
}

/** The environment of a program that starts with only the system's programs: their folders on PATH and, on Windows, SystemRoot, which its own programs need. */
export function systemEnv(): Record<string, string> {
  const path = systemFolders().join(delimiter);
  return windows ? { PATH: path, SystemRoot: startEnv.SystemRoot ?? startEnv.SYSTEMROOT ?? "C:\\Windows" } : { PATH: path };
}

/**
 * The argv that runs the command `argv` from a test: as it is, except an `sh -c <script>` on Windows, whose script is
 * written to a file in `dir` and run from there, since the command line Windows hands sh's MSYS runtime loses the
 * backslash of a script's `'\''`.
 */
export function shArgv(argv: readonly string[], dir: string): string[] {
  if (!windows || argv[0] !== "sh" || argv[1] !== "-c" || argv.length !== 3) return [...argv];
  const script = join(dir, `script-${randomUUID()}.sh`);
  writeFileSync(script, argv[2]!);
  return ["sh", script];
}
