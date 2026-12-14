import { execFileSync } from "node:child_process";
import { dirname } from "node:path";
import type { TestContext } from "node:test";

import { pinnedToolHome, ToolInstallStop } from "../../src/backends/install.ts";
import { tlaToolsTool } from "../../src/backends/tla/pins.ts";
import { verifierRelease } from "../../src/backends/verifier-pins.ts";
import { temporary } from "./hermetic.ts";

/**
 * A tools folder for the test file's process, so the TLA+ tools jar is downloaded once per test file rather than per
 * test, and never into the person's own ~/.pdd-kit/tools.
 */
export const tlaTestTools = temporary("pdd-kit-test-tla-tools-");

/** The folder holding `java`, or undefined when there is none on PATH. */
export function javaDirectory(): string | undefined {
  try {
    execFileSync("java", ["-version"], { stdio: "ignore", timeout: 60_000 });
    return dirname(execFileSync(process.platform === "win32" ? "where" : "sh", process.platform === "win32" ? ["java"] : ["-c", "command -v java"], { encoding: "utf8", timeout: 60_000 }).trim().split(/\r?\n/)[0]!);
  } catch {
    return undefined;
  }
}

/**
 * The tools folder holding the real, checksum-verified TLA+ tools jar for a test that runs TLC, installing it there the
 * first time (the one download these tests make). Skips the test, saying why, when Java isn't on PATH or the jar can't be
 * installed, such as on a machine with no network.
 */
export async function realTlaTools(t: TestContext): Promise<string | undefined> {
  if (process.platform === "win32") {
    t.skip("the TLC commands are POSIX shell scripts");
    return undefined;
  }
  if (javaDirectory() === undefined) {
    t.skip("Java isn't on PATH, so TLC can't run here");
    return undefined;
  }
  if (!verifierRelease.sha256) {
    t.skip("no verifier release is pinned for a real TLC download");
    return undefined;
  }
  const saved = { PDD_KIT_TOOLS_HOME: process.env.PDD_KIT_TOOLS_HOME, ATOMIC_OFFLINE: process.env.ATOMIC_OFFLINE };
  process.env.PDD_KIT_TOOLS_HOME = tlaTestTools;
  delete process.env.ATOMIC_OFFLINE;
  try {
    await pinnedToolHome(tlaToolsTool(), AbortSignal.timeout(600_000));
    return tlaTestTools;
  } catch (error) {
    if (!(error instanceof ToolInstallStop)) throw error;
    t.skip(`the TLA+ tools jar can't be installed here: ${error.message}`);
    return undefined;
  } finally {
    for (const [name, value] of Object.entries(saved)) {
      if (value === undefined) delete process.env[name];
      else process.env[name] = value;
    }
  }
}
