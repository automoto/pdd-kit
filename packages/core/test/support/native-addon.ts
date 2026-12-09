import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { structuralMatches } from "../../src/tools/ast-grep.ts";

/**
 * Why a test that needs the `ast_grep` native addon skips, or false when it runs: it skips only off CI, when `loads`
 * says no addon loads on this host. CI builds the addon in a step of its own, so on CI a missing addon fails the test.
 */
export function nativeAddonSkip(env: NodeJS.ProcessEnv, loads: boolean): string | false {
  const ci = !["", "0", "false"].includes((env.CI ?? "").toLowerCase());
  return ci || loads ? false : "ast_grep native addon not built: run `npm run build:native`";
}

/** Whether the addon loads and searches: one structural search of a one-line Rust file. */
async function addonLoads(): Promise<boolean> {
  const folder = mkdtempSync(join(tmpdir(), "pdd-kit-addon-probe-"));
  try {
    writeFileSync(join(folder, "probe.rs"), "fn probe() {}\n");
    return (await structuralMatches(["fn $NAME() {}"], [join(folder, "probe.rs")])).matches.length === 1;
  } catch {
    return false;
  } finally {
    rmSync(folder, { recursive: true, force: true });
  }
}

/** `{ skip: needsNativeAddon }` on a test that needs the addon: the reason it skips here, or false when it runs. */
export const needsNativeAddon = nativeAddonSkip(process.env, await addonLoads());
