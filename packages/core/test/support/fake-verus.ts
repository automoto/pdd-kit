import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { chmod, mkdir, mkdtemp, readFile, rm, symlink, writeFile } from "node:fs/promises";
import { homedir, tmpdir } from "node:os";
import { delimiter, dirname, join } from "node:path";
import type { TestContext } from "node:test";
import { fileURLToPath, pathToFileURL } from "node:url";

import { platformOf } from "../../src/backends/install.ts";
import { verusBundleName } from "../../src/backends/verus/account.ts";
import { verusRelease } from "../../src/backends/verus/release.ts";

const fake = fileURLToPath(new URL("../fixtures/verus-backend/fake-verus.mjs", import.meta.url));

/** Sets `name` for the rest of the test, restored after it. */
function setFor(t: TestContext, name: string, value: string | undefined) {
  const saved = process.env[name];
  if (value === undefined) delete process.env[name];
  else process.env[name] = value;
  t.after(() => {
    if (saved === undefined) delete process.env[name];
    else process.env[name] = saved;
  });
}

/** Writes the fake `verus` (tests/fixtures/verus-backend/fake-verus.mjs) into `dir`, with a version.json beside it naming `commit`. */
async function writeFake(dir: string, commit: string) {
  await mkdir(dir, { recursive: true });
  await writeFile(join(dir, "verus"), `#!/bin/sh\nexec ${JSON.stringify(process.execPath)} ${JSON.stringify(fake)} "$@"\n`);
  await chmod(join(dir, "verus"), 0o755);
  await writeFile(join(dir, "version.json"), JSON.stringify({ verus: { version: verusRelease.version, commit } }));
}

export type FakeVerusOptions = {
  /** Whether a verus is on PATH; and when it is, the commit its version.json names (the pinned one by default). */
  onPath?: false | { commit?: string };
  /** Serve the pinned release bundle, holding the fake, where VERUS_RELEASES_URL points, so the backend can install it. */
  serveRelease?: boolean;
  /** Let the session download (ATOMIC_OFFLINE unset), as a session that may install tools is. */
  online?: boolean;
  /** Whether the machine has `unzip`; with false, PATH holds only sh, mkdir, curl, sed and node. */
  unzip?: false;
};

/**
 * A machine for the Verus backend's tests: PATH holds node and the system's tools and, unless `onPath` is false, the
 * fake `verus`; pdd-kit's tools folder (PDD_KIT_TOOLS_HOME) is a fresh one; and with `serveRelease`, a release bundle
 * with the fake in it is served from a file: URL. Every variable is restored after the test. Returns the log of the
 * fake's argv, the tools folder, and the folder the bundle is served from.
 */
export async function fakeVerus(t: TestContext, options: FakeVerusOptions = {}): Promise<{ log: string; tools: string; releases: string }> {
  const root = await mkdtemp(join(tmpdir(), "pdd-kit-fake-verus-"));
  t.after(() => rm(root, { recursive: true, force: true }));
  const bin = join(root, "bin");
  const tools = join(root, "tools");
  const releases = join(root, "releases");
  await mkdir(bin, { recursive: true });
  const onPath = options.onPath ?? {};
  if (onPath !== false) await writeFake(bin, onPath.commit ?? verusRelease.commit);
  if (options.serveRelease) {
    const bundle = join(root, "bundle");
    const name = `verus-${verusBundleName()}`;
    await writeFake(join(bundle, name), verusRelease.commit);
    const zip = join(releases, "release", verusRelease.version, `verus-${verusRelease.version}-${verusBundleName()}.zip`);
    await mkdir(dirname(zip), { recursive: true });
    execFileSync("zip", ["-qr", zip, name], { cwd: bundle });
    // The install checks the zip against the SHA-256 the pin names for this platform, so for this test the pin names this zip's.
    const pin = verusRelease.sha256 as Record<string, string>;
    const pinned = pin[platformOf()]!;
    pin[platformOf()] = createHash("sha256").update(await readFile(zip)).digest("hex");
    t.after(() => { pin[platformOf()] = pinned; });
  }
  const log = join(root, "verus.log");
  let system = [dirname(process.execPath), "/usr/bin", "/bin"];
  if (options.unzip === false) {
    const tools = join(root, "system");
    await mkdir(tools, { recursive: true });
    for (const name of ["sh", "mkdir", "curl", "sed"]) await symlink(execFileSync("sh", ["-c", `command -v ${name}`], { encoding: "utf8" }).trim(), join(tools, name));
    await symlink(process.execPath, join(tools, "node"));
    system = [tools];
  }
  setFor(t, "PATH", [bin, ...system].join(delimiter));
  setFor(t, "FAKE_VERUS_LOG", log);
  setFor(t, "PDD_KIT_TOOLS_HOME", tools);
  // A home of its own, so a Verus unpacked in this machine's ~/.local/verus isn't found; Rust's own homes are kept.
  setFor(t, "RUSTUP_HOME", process.env.RUSTUP_HOME || join(homedir(), ".rustup"));
  setFor(t, "CARGO_HOME", process.env.CARGO_HOME || join(homedir(), ".cargo"));
  setFor(t, "HOME", join(root, "home"));
  setFor(t, "VERUS_RELEASES_URL", pathToFileURL(releases).href);
  if (options.online) setFor(t, "ATOMIC_OFFLINE", undefined);
  return { log, tools, releases };
}
