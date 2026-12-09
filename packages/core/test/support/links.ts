import { mkdtempSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

/**
 * Why a test that makes symbolic links skips, or false when it runs: it skips only off CI, on a Windows account that
 * can't make one, since a symbolic link there needs Developer Mode or the "Create symbolic links" privilege. A CI
 * runner's account can, so on CI a link that can't be made fails the test instead.
 */
export function linkSkip(env: NodeJS.ProcessEnv, canLink: boolean): string | false {
  const ci = !["", "0", "false"].includes((env.CI ?? "").toLowerCase());
  return ci || canLink ? false : "this Windows account can't make a symbolic link: that needs Developer Mode or the \"Create symbolic links\" privilege";
}

/** Whether this account can make a symbolic link to a file and one to a folder. */
function linksWork(): boolean {
  const folder = mkdtempSync(join(tmpdir(), "pdd-kit-link-probe-"));
  try {
    writeFileSync(join(folder, "file"), "");
    symlinkSync(join(folder, "file"), join(folder, "file-link"), "file");
    symlinkSync(folder, join(folder, "folder-link"), "dir");
    return true;
  } catch {
    return false;
  } finally {
    rmSync(folder, { recursive: true, force: true });
  }
}

/** `{ skip: needsLinks }` on a test that makes symbolic links: the reason it skips here, or false when it runs. */
export const needsLinks = linkSkip(process.env, linksWork());
