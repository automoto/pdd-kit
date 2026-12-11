import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { chmodSync, existsSync, mkdirSync, readdirSync, readFileSync, realpathSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { pathToFileURL } from "node:url";

import { ToolInstallStop } from "../src/backends/install.ts";
import { pulseC } from "../src/backends/pulse-c/index.ts";
import { pinnedRustupInit, requirePinnedRustup, rustupInstall, rustupInstallLines, type RustupInitPin } from "../src/backends/rustup.ts";
import { verusTool } from "../src/backends/verus/bundle.ts";
import { verus } from "../src/backends/verus/index.ts";
import { rustupPin, verusRelease } from "../src/backends/verus/release.ts";
import { shProgram } from "../src/backends/sh.ts";
import { programAt, spawnProgramSync } from "../src/program-launch.ts";
import { buildGuardLine, systemLine, systemProgramLine } from "../src/backends/system.ts";
import { temporary } from "./support/hermetic.ts";
import { removeTestFolder } from "./support/test-folders.ts";

const posix = process.platform === "linux" || process.platform === "darwin";
const here = pinnedRustupInit(process.platform, process.arch);
const noRustupHere = ["/usr/bin/rustup", "/bin/rustup"].every(path => !existsSync(path));
const skipInstall = posix && here !== undefined && noRustupHere ? false : "needs a Linux or macOS machine rustupPin pins, with no rustup in /usr/bin or /bin";

/** A stand-in rustup-init that writes the words it ran with to $MARK. */
const standIn = '#!/bin/sh\nprintf "%s " "$@" > "$MARK"\n';

/**
 * Runs the install lines for `pin` with a mirror holding the stand-in as `pin`'s rustup-init for this machine, and a PATH
 * without rustup: what they exit with and print, the words the stand-in ran with, when it ran, what is left in the
 * temporary folder they make their own folder in (TMPDIR), and whether a cargo home was made.
 */
function install(pin: RustupInitPin, extra: Record<string, string> = {}) {
  const root = temporary("pdd-kit-rustup-");
  try {
    const folder = join(root, "archive", pin.version, here!.triple);
    mkdirSync(folder, { recursive: true });
    writeFileSync(join(folder, "rustup-init"), standIn);
    chmodSync(join(folder, "rustup-init"), 0o644);
    const mark = join(root, "ran");
    const githubPath = join(root, "github-path");
    const tmp = join(root, "tmp");
    mkdirSync(tmp);
    const run = spawnSync("sh", ["-c", rustupInstallLines("rustup", "none", pin).join("\n")], {
      encoding: "utf8",
      env: { PATH: join(root, "no-such-folder") + ":/usr/bin:/bin", HOME: root, MARK: mark, RUSTUP_UPDATE_ROOT: pathToFileURL(root).href, GITHUB_PATH: githubPath, TMPDIR: tmp, ...extra },
    });
    return {
      code: run.status, stderr: run.stderr, ran: existsSync(mark) ? readFileSync(mark, "utf8").trim() : undefined, githubPath: existsSync(githubPath) ? readFileSync(githubPath, "utf8") : undefined, home: root,
      left: readdirSync(tmp), cargoHome: existsSync(join(root, ".cargo")),
    };
  } finally {
    removeTestFolder(root);
  }
}

const standInSha256 = createHash("sha256").update(standIn).digest("hex");
const onlyHere = (sha256: string): RustupInitPin => ({ version: "9.9.9", init: { [`${process.platform}-${process.arch}`]: { triple: here?.triple ?? "", sha256 } } });

test("rustup-init is pinned for six platforms, each by its target triple and the SHA-256 its release lists, the same as rustupPin's own Linux and Windows entries", () => {
  assert.deepEqual(Object.fromEntries(Object.entries(rustupPin.init).map(([platform, init]) => [platform, init.triple])), {
    "linux-x64": "x86_64-unknown-linux-gnu",
    "linux-arm64": "aarch64-unknown-linux-gnu",
    "darwin-arm64": "aarch64-apple-darwin",
    "darwin-x64": "x86_64-apple-darwin",
    "win32-x64": "x86_64-pc-windows-msvc",
    "win32-arm64": "aarch64-pc-windows-msvc",
  });
  assert.equal(rustupPin.init["linux-x64"].sha256, "b1c8cb14e30889e7e2999e6b69e62d9e9b9ffc0f4df8180564d306d9680e6c55");
  assert.equal(rustupPin.init["linux-x64"].sha256, rustupPin.sha256, "rustupPin's Linux rustup-init is the one pdd-kit installs");
  assert.equal(rustupPin.init["win32-x64"].sha256, rustupPin.windows.sha256, "rustupPin's Windows rustup-init is the one pdd-kit installs");
  assert.equal(pinnedRustupInit("freebsd", "x64"), undefined);
  const lines = rustupInstallLines("rustup", "none").join("\n");
  for (const init of Object.values(rustupPin.init)) assert.ok(lines.includes(`triple=${init.triple} pinned=${init.sha256} ;;`), init.triple);
  assert.ok(lines.includes('root="${RUSTUP_UPDATE_ROOT:-https://static.rust-lang.org/rustup}"'));
  assert.ok(lines.includes(`printf 'url = "%s"\\n' "$url" | "$curl" --disable --config - --proto '=https,file' --tlsv1.2 -sSfL -o "$init"`), "curl reads no configuration file but the address on its standard input: --disable comes first, and no argument holds the address");
  assert.ok(lines.includes(`if [ -n "\${GITHUB_PATH:-}" ]; then bin="\${CARGO_HOME:-$HOME/.cargo}/bin"; if [ -n "$exe" ]; then bin="$(system_run cygpath -w "$bin")"; fi; printf '%s\\n' "$bin" >> "$GITHUB_PATH"; fi`), "a Windows runner's GITHUB_PATH gets the Windows path, as GitHub Actions reads it there");
  assert.ok(lines.includes(`version=${rustupPin.version}`));
});

test("a rustup-init whose SHA-256 isn't the pinned one stops the install before it runs", { skip: skipInstall }, () => {
  const wrong = "0".repeat(64);
  const { code, stderr, ran } = install(onlyHere(wrong));
  assert.equal(code, 1);
  assert.match(stderr, new RegExp(`rustup-init 9\\.9\\.9 for ${here!.triple} has SHA-256 ${standInSha256}, not the ${wrong} pdd-kit pins, so it didn't run`));
  assert.equal(ran, undefined);
});

test("a rustup-init with the pinned SHA-256 runs with the flags rustup's own install script passes", { skip: skipInstall }, () => {
  const { code, stderr, ran, githubPath, home } = install(onlyHere(standInSha256));
  assert.equal(code, 0, stderr);
  assert.equal(ran, "-y --no-modify-path --default-toolchain none");
  assert.equal(githubPath, `${home}/.cargo/bin\n`, "a GitHub Actions job's later steps find what rustup installed");
});

test("a rustup-init whose SHA-256 isn't the pinned one leaves nothing behind: the folder it was downloaded into is gone, and nothing is in the cargo home or on a CI job's PATH", { skip: skipInstall }, () => {
  const { code, ran, left, cargoHome, githubPath } = install(onlyHere("0".repeat(64)));
  assert.equal(code, 1);
  assert.equal(ran, undefined);
  assert.deepEqual(left, [], "the folder mktemp made for the download is removed with it");
  assert.equal(cargoHome, false);
  assert.equal(githubPath, undefined);
});

test("a rustup-init with the pinned SHA-256 runs as before, from the folder it was downloaded into, and that folder is gone once it has run", { skip: skipInstall }, () => {
  const { code, stderr, ran, left, githubPath, home } = install(onlyHere(standInSha256));
  assert.equal(code, 0, stderr);
  assert.equal(ran, "-y --no-modify-path --default-toolchain none", "the download is made executable and run");
  assert.deepEqual(left, [], "the folder mktemp made for the download is removed once it has run");
  assert.equal(githubPath, `${home}/.cargo/bin\n`);
});

test("a machine the pin has no rustup-init for stops the install before anything is downloaded", { skip: !(posix && noRustupHere) && "needs a Linux or macOS machine with no rustup in /usr/bin or /bin" }, () => {
  const elsewhere = { "win32-arm64": { triple: "aarch64-pc-windows-msvc", sha256: "0".repeat(64) } };
  const run = spawnSync("sh", ["-c", rustupInstallLines("rustup", "none", { version: "9.9.9", init: elsewhere }).join("\n")], { encoding: "utf8", env: { PATH: "/nonexistent:/usr/bin:/bin", RUSTUP_UPDATE_ROOT: "file:///nonexistent" } });
  assert.equal(run.status, 1);
  assert.match(run.stderr, /^rustup 9\.9\.9 has no build for this machine \([^)]+\), so nothing was installed: pdd-kit installs it on win32-arm64\. Install rustup yourself, then run this again$/m);
});

test("pdd-kit's own install stops with ToolInstallStop where it would need rustup-init and pins none, and goes ahead where rustup is on PATH", () => {
  const stop = (() => {
    try {
      requirePinnedRustup("verus", "1.0", "rustup", { PATH: "" }, "freebsd", "x64");
    } catch (error) {
      return error;
    }
  })();
  assert.ok(stop instanceof ToolInstallStop);
  assert.equal(stop.message, "verus 1.0 needs rustup, which isn't on PATH, and pdd-kit pins no rustup-init of rustup 1.29.3 for freebsd-x64, so nothing was installed: install rustup, then run this again.");
  assert.doesNotThrow(() => requirePinnedRustup("verus", "1.0", "rustup", { PATH: "" }, "linux", "arm64"));
  if (!posix) return;
  const bin = temporary("pdd-kit-rustup-path-");
  try {
    writeFileSync(join(bin, "rustup"), "#!/bin/sh\n");
    chmodSync(join(bin, "rustup"), 0o755);
    assert.doesNotThrow(() => requirePinnedRustup("verus", "1.0", "rustup", { PATH: bin }, "freebsd", "x64"));
  } finally {
    removeTestFolder(bin);
  }
});

test("a mirror with a user or password is refused before anything runs, so no program's arguments ever hold the credential", { skip: skipInstall }, () => {
  const credential = "pdd-kit-test-secret";
  const { code, stderr, ran } = install(onlyHere(standInSha256), { RUSTUP_UPDATE_ROOT: `https://user:${credential}@mirror.invalid/rustup` });
  assert.equal(code, 1);
  assert.match(stderr, /^RUSTUP_UPDATE_ROOT names a user or password, so nothing was installed: name a mirror that needs none$/m);
  assert.ok(!stderr.includes(credential), "the refusal doesn't print the credential");
  assert.equal(ran, undefined);
});

test("a mirror with a token in its path or query still installs, an @ in the query included, and no program's arguments hold any part of its address, as strace sees every one", { skip: skipInstall }, () => {
  const root = temporary("pdd-kit-rustup-tokens-");
  try {
    const mirror = join(root, "pdd-kit-path-token");
    const folder = join(mirror, "archive", "9.9.9", here!.triple);
    mkdirSync(folder, { recursive: true });
    writeFileSync(join(folder, "rustup-init"), standIn);
    const address = `${pathToFileURL(mirror).href}?token=pdd-kit-query-token&from=ci@example`;
    const env = { PATH: "/nonexistent:/usr/bin:/bin", HOME: root, MARK: join(root, "ran"), RUSTUP_UPDATE_ROOT: address };
    const lines = rustupInstallLines("rustup", "none", onlyHere(standInSha256)).join("\n");
    const strace = existsSync("/usr/bin/strace");
    const out = join(root, "execve.trace");
    const run = strace
      ? spawnSync("/usr/bin/strace", ["-f", "-qq", "-e", "trace=execve", "-s", "4096", "-o", out, "sh", "-c", lines], { encoding: "utf8", env })
      : spawnSync("sh", ["-c", lines], { encoding: "utf8", env });
    assert.equal(run.status, 0, run.stderr);
    assert.equal(readFileSync(join(root, "ran"), "utf8").trim(), "-y --no-modify-path --default-toolchain none", "the stand-in ran: the address reached curl");
    if (!strace) return;
    const trace = readFileSync(out, "utf8");
    assert.match(trace, /curl", \["[^"]*curl", "--disable", "--config", "-", /, "strace sees curl's arguments");
    // The script sh runs names the scheme in its checks; no argument holds the address itself or any of its parts.
    for (const part of [mirror, "pdd-kit-path-token", "pdd-kit-query-token", "archive/9.9.9"]) assert.ok(!trace.includes(part), `no program's arguments hold ${part}`);
  } finally {
    removeTestFolder(root);
  }
});

test("a mirror address that isn't https:// or file://, names no host after https://, holds a control character or a user is refused before curl starts", { skip: skipInstall }, () => {
  for (const [address, message] of [
    ["http://mirror.invalid/rustup", "RUSTUP_UPDATE_ROOT isn't an https:// or file:// address, so nothing was installed"],
    ["https://mirror.invalid/rust\nup", "RUSTUP_UPDATE_ROOT holds a control character, so nothing was installed"],
    ["https:///mirror.invalid/rustup", "RUSTUP_UPDATE_ROOT names no host after https://, so nothing was installed"],
    ["https://user@mirror.invalid?token=x", "RUSTUP_UPDATE_ROOT names a user or password, so nothing was installed: name a mirror that needs none"],
  ] as const) {
    const { code, stderr, ran } = install(onlyHere(standInSha256), { RUSTUP_UPDATE_ROOT: address });
    assert.equal(code, 1, address);
    assert.equal(stderr.trim(), message);
    assert.equal(ran, undefined);
  }
});

test("a mirror address with a quote or a backslash reaches curl quoted as its configuration quotes a value", { skip: skipInstall }, () => {
  const root = temporary("pdd-kit-rustup-quote-");
  try {
    const mirror = join(root, 'a"b\\c');
    const folder = join(mirror, "archive", "9.9.9", here!.triple);
    mkdirSync(folder, { recursive: true });
    writeFileSync(join(folder, "rustup-init"), standIn);
    const run = spawnSync("sh", ["-c", rustupInstallLines("rustup", "none", onlyHere(standInSha256)).join("\n")], {
      encoding: "utf8",
      env: { PATH: "/nonexistent:/usr/bin:/bin", HOME: root, MARK: join(root, "ran"), RUSTUP_UPDATE_ROOT: `file://${mirror}` },
    });
    assert.equal(run.status, 0, run.stderr);
    assert.equal(readFileSync(join(root, "ran"), "utf8").trim(), "-y --no-modify-path --default-toolchain none");
  } finally {
    removeTestFolder(root);
  }
});

test("Verus's CI installs rustup with the same checked bootstrap as setup, then the channel with the rustup it installed, even where PATH has none", { skip: skipInstall }, () => {
  const bootstrap = verus.ci.install.find(step => step.run.argv.join(" ").includes("rustup-init"));
  // First the Verus release's guard, so a machine it has no bundle for stops before rustup or Rust is downloaded.
  const guarded = rustupInstall("rustup", "none", [systemProgramLine, systemLine, buildGuardLine(`Verus ${verusRelease.version}`, Object.keys(verusRelease.sha256))]);
  assert.deepEqual(bootstrap?.run, guarded, "the CI step is byte for byte the shared helper's output");
  assert.deepEqual(verus.setup.install[0], guarded, "setup runs the same command");
  const channel = verus.ci.install[verus.ci.install.indexOf(bootstrap!) + 1]!;
  assert.match(channel.name, /Rust channel/);
  const root = temporary("pdd-kit-rustup-ci-");
  try {
    // A stand-in rustup-init that installs a stand-in rustup, which logs every call, and its cargo, where rustup-init puts them.
    const installer = `#!/bin/sh\nmkdir -p "$CARGO_HOME/bin"\nprintf '#!/bin/sh\\necho "$*" >> "%s"\\n' "$LOG" > "$CARGO_HOME/bin/rustup"\nchmod +x "$CARGO_HOME/bin/rustup"\nprintf '#!/bin/sh\\n' > "$CARGO_HOME/bin/cargo"\nchmod +x "$CARGO_HOME/bin/cargo"\n`;
    const folder = join(root, "archive", "9.9.9", here!.triple);
    mkdirSync(folder, { recursive: true });
    writeFileSync(join(folder, "rustup-init"), installer);
    const pin = onlyHere(createHash("sha256").update(installer).digest("hex"));
    const env = { PATH: "/nonexistent:/usr/bin:/bin", HOME: root, CARGO_HOME: join(root, "cargo"), LOG: join(root, "rustup.log"), RUSTUP_UPDATE_ROOT: pathToFileURL(root).href };
    const first = spawnSync("sh", ["-c", rustupInstallLines("rustup", "none", pin).join("\n")], { encoding: "utf8", env });
    assert.equal(first.status, 0, first.stderr);
    const second = spawnSync(channel.run.argv[0]!, channel.run.argv.slice(1), { encoding: "utf8", env });
    assert.equal(second.status, 0, second.stderr);
    const calls = readFileSync(join(root, "rustup.log"), "utf8");
    assert.match(calls, /^toolchain install \S+$/m, "the channel step runs the rustup the bootstrap installed, not a rustup PATH lacks");
  } finally {
    removeTestFolder(root);
  }
});

test("Verus's channel step puts the cargo beside a rustup on PATH without it, such as Homebrew's, on a CI job's PATH, and stops when there is none", { skip: process.platform === "win32" && "links a rustup as Homebrew does" }, () => {
  const root = temporary("pdd-kit-rustup-linked-");
  try {
    // Homebrew keeps rustup and its proxies in rustup's own folder, and links only rustup into a folder on PATH.
    const keg = join(root, "Cellar", "rustup", "1.28.2", "bin");
    mkdirSync(keg, { recursive: true });
    for (const name of ["rustup", "cargo"]) writeFileSync(join(keg, name), "#!/bin/sh\nexit 0\n", { mode: 0o755 });
    const linked = join(root, "bin");
    mkdirSync(linked);
    symlinkSync(join("..", "Cellar", "rustup", "1.28.2", "bin", "rustup"), join(linked, "rustup"));
    const githubPath = join(root, "github-path");
    const channel = verus.setup.install[1]!;
    const run = (onPath = linked) => {
      writeFileSync(githubPath, "");
      return spawnSync("/bin/sh", channel.argv.slice(1), { encoding: "utf8", env: { PATH: onPath, HOME: root, GITHUB_PATH: githubPath } });
    };
    const found = run();
    assert.equal(found.status, 0, found.stderr);
    assert.equal(readFileSync(githubPath, "utf8"), `${realpathSync(keg)}\n`, "the folder of the rustup the link names, where its cargo is, as the system names it, for the job's later steps");
    // The folder on PATH a link itself, from a folder at another depth: rustup's link to ../Cellar/… then leads where the
    // system resolves it, not where a shell's logical cd would take bin/.. to be.
    const elsewhere = join(root, "elsewhere", "bin");
    mkdirSync(join(root, "elsewhere"));
    symlinkSync(linked, elsewhere);
    const throughLink = run(elsewhere);
    assert.equal(throughLink.status, 0, throughLink.stderr);
    assert.equal(readFileSync(githubPath, "utf8"), `${realpathSync(keg)}\n`, "through a folder on PATH that is a link, the folder its cargo is in");
    rmSync(join(keg, "cargo"));
    const none = run();
    assert.equal(none.status, 1, none.stderr);
    assert.match(none.stderr, /cargo isn't on PATH, and the rustup at \S+ has none beside it/);
    assert.equal(readFileSync(githubPath, "utf8"), "");
  } finally {
    removeTestFolder(root);
  }
});

test("Verus's channel step puts a cargo's folder on a CI job's PATH only as one entry: one whose name ends in a line break, holds one or holds a colon is refused", { skip: process.platform === "win32" && "links a rustup as Homebrew does" }, () => {
  // GITHUB_PATH is read line by line and each line joins PATH, so a line break in the folder's name writes more than one
  // line, a colon splits it in PATH, and a line break at its end, which a shell's $(…) drops, names another folder.
  for (const name of ["bin\n", "b\nin", "b:in"]) {
    const root = temporary("pdd-kit-rustup-entry-");
    try {
      const keg = join(root, "Cellar", name);
      mkdirSync(keg, { recursive: true });
      for (const program of ["rustup", "cargo"]) writeFileSync(join(keg, program), "#!/bin/sh\nexit 0\n", { mode: 0o755 });
      // The folder the name would read as without its line break, with a cargo of its own.
      mkdirSync(join(root, "Cellar", "bin"), { recursive: true });
      writeFileSync(join(root, "Cellar", "bin", "cargo"), "#!/bin/sh\nexit 0\n", { mode: 0o755 });
      const linked = join(root, "bin");
      mkdirSync(linked);
      symlinkSync(join(keg, "rustup"), join(linked, "rustup"));
      const githubPath = join(root, "github-path");
      writeFileSync(githubPath, "");
      const ran = spawnSync("/bin/sh", verus.setup.install[1]!.argv.slice(1), { encoding: "utf8", env: { PATH: linked, HOME: root, GITHUB_PATH: githubPath } });
      assert.equal(ran.status, 1, `${JSON.stringify(name)}: ${ran.stderr}`);
      assert.match(ran.stderr, /can't be one PATH entry: it isn't absolute, or its name holds a control character or a colon/, JSON.stringify(name));
      assert.equal(readFileSync(githubPath, "utf8"), "", `${JSON.stringify(name)}: nothing goes on the job's PATH`);
    } finally {
      removeTestFolder(root);
    }
  }
});

// On a Windows runner, the rustup setup's bootstrap just installed sits in CARGO_HOME's bin, off PATH, with cargo.exe
// beside it: the channel step finds that cargo.exe, and writes its folder to GITHUB_PATH as Windows names it, which is
// how GitHub Actions reads that file there.
test("under Git for Windows, Verus's channel step puts the folder of the rustup's cargo.exe on a CI job's PATH, as Windows names it", { skip: process.platform !== "win32" && "Git for Windows' sh and cygpath" }, () => {
  const root = temporary("pdd-kit-rustup-windows-");
  try {
    const bin = join(root, "cargo", "bin");
    mkdirSync(bin, { recursive: true });
    writeFileSync(join(bin, "rustup"), "#!/bin/sh\nexit 0\n", { mode: 0o755 });
    writeFileSync(join(bin, "cargo.exe"), "");
    const githubPath = join(root, "github-path");
    writeFileSync(githubPath, "");
    // A PATH with no rustup and no cargo of the runner's own, so the step takes the one in CARGO_HOME. Windows reads PATH
    // in any case, and Node hands a child the spelling first in sort order, PATH.
    const path = (process.env.PATH ?? "").split(";").filter(folder => !["rustup.exe", "cargo.exe", "rustup", "cargo"].some(program => existsSync(join(folder, program)))).join(";");
    const channel = verus.setup.install[1]!;
    // Started through the door pdd-kit starts every program by, which hands Git for Windows' sh its script in the
    // environment (launchArgs): handed as an argument, msys2 would make each `\\` of the script one backslash before sh
    // read it, and the step's check of a Windows folder would read another pattern.
    const env = { ...process.env, PATH: path, CARGO_HOME: join(root, "cargo"), GITHUB_PATH: githubPath };
    const ran = spawnProgramSync(programAt(shProgram("win32", env)!), channel.argv.slice(1), { encoding: "utf8", env });
    assert.equal(ran.status, 0, ran.stderr);
    const written = readFileSync(githubPath, "utf8");
    assert.match(written, /^[A-Za-z]:\\[^\n/]*\\cargo\\bin\r?\n$/, `GITHUB_PATH holds ${JSON.stringify(written)}, not the folder as Windows names it`);
  } finally {
    removeTestFolder(root);
  }
});

test("every rustup install pdd-kit runs, prints or writes into CI is the pinned, checked rustup-init, never rustup's install script from sh.rustup.rs", () => {
  const commands = [...verus.setup.install, ...pulseC.setup.install, ...verus.ci.install.map(step => step.run), ...pulseC.ci.install.map(step => step.run), ...verusTool.install("")];
  const text = JSON.stringify(commands);
  assert.doesNotMatch(text, /sh\.rustup\.rs/);
  assert.doesNotMatch(JSON.stringify([verusTool.hosts, pulseC]), /sh\.rustup\.rs/);
  const rustups = commands.map(command => command.argv.join(" ")).filter(command => command.includes("rustup-init"));
  assert.equal(rustups.length, 5, "verus's and pulse-c's setup, both CI steps and verus's own install");
  for (const command of rustups) assert.match(command, /\[ "\$\{sum%% \*\}" = "\$pinned" \] \|\| \{ echo "rustup-init \$version for \$triple has SHA-256/);
});
