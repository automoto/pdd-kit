import "./support/setup.ts";
import assert from "node:assert/strict";
import { chmod, mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { test } from "node:test";

import { ensureGobra, gobraJarInstalled, gobraJavaPin, gobraPin, gobraTool, gobraZ3Binary, gobraZ3Installed, gobraZ3Pin } from "../src/backends/gobra-kit/pins.ts";
import { javaBinary, javaRelease, javaRuntimePin } from "../src/backends/java-kit/pins.ts";
import { setVariables, temporary } from "./support/hermetic.ts";

test("gobra-kit pins exact commit, ANTLR, sbt, and 5-platform Z3 4.16.0 SHA-256 digests", () => {
  assert.match(gobraPin.commit, /^[0-9a-f]{40}$/);
  assert.equal(gobraPin.version, gobraPin.commit);
  assert.equal(gobraPin.javaRelease, 21);
  assert.equal(gobraJavaPin.tool, javaRuntimePin.tool);
  assert.equal(gobraJavaPin.version, javaRuntimePin.version);
  assert.match(gobraPin.antlr.sha256, /^[0-9a-f]{64}$/);
  assert.match(gobraPin.sbt.sha256, /^[0-9a-f]{64}$/);
  assert.equal(gobraZ3Pin.version, "4.16.0");
  assert.match(gobraZ3Pin.commit, /^[0-9a-f]{40}$/);
  for (const platform of ["linux-x64", "linux-arm64", "darwin-arm64", "darwin-x64", "win32-x64"] as const) {
    const entry = gobraZ3Pin.archives[platform];
    assert.ok(entry, platform);
    assert.match(entry.url, /^https:\/\/github\.com\/Z3Prover\/z3\/releases\/download\/z3-4\.16\.0\//);
    assert.match(entry.sha256, /^[0-9a-f]{64}$/);
  }
});

test("java-kit parses Java major releases and locates java binaries", () => {
  assert.equal(javaRelease('openjdk version "21.0.13.1" 2026-10-24'), 21);
  assert.equal(javaRelease('java version "1.8.0_402"'), 8);
  assert.equal(javaBinary("/opt/jre", "linux"), join("/opt/jre", "bin", "java"));
  assert.equal(javaBinary("/opt/jre", "win32"), join("/opt/jre", "bin", "java.exe"));
});

test("gobraJarInstalled and gobraZ3Installed check the staged files", async t => {
  const dir = temporary("gobra-pins-");
  assert.equal(await gobraJarInstalled(dir), false);
  await writeFile(join(dir, "gobra.jar"), "stub-jar");
  assert.equal(await gobraJarInstalled(dir), true);
  // gobraTool().installed must reject an unverified gobra.jar lacking pdd-kit-build.json (no legacy bypass).
  assert.equal(await gobraTool().installed(dir, t.signal), false);

  const z3Dir = temporary("gobra-z3-");
  assert.equal(await gobraZ3Installed(z3Dir, t.signal), false);
  if (process.platform !== "win32") {
    const bin = gobraZ3Binary(z3Dir);
    await mkdir(join(z3Dir, "bin"), { recursive: true });
    await writeFile(bin, `#!/bin/sh\necho "Z3 version ${gobraZ3Pin.version} - 64 bit"\n`);
    await chmod(bin, 0o755);
    assert.equal(await gobraZ3Installed(z3Dir, t.signal), true);
    await writeFile(bin, "#!/bin/sh\necho 'Z3 version 4.8.0 - 64 bit'\n");
    assert.equal(await gobraZ3Installed(z3Dir, t.signal), false);
  }
});

test("ensureGobra stops offline on temurin-jre first (refusing unsupported platforms before tool-specific pins) without downloading", async t => {
  const home = temporary("gobra-offline-");
  setVariables(t, { PDD_KIT_TOOLS_HOME: home, ATOMIC_OFFLINE: "1" });
  await assert.rejects(ensureGobra(t.signal), { name: "ToolInstallStop", tool: javaRuntimePin.tool });
});
