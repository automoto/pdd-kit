import { lstat, mkdir, realpath } from "node:fs/promises";
import { userInfo } from "node:os";
import { join } from "node:path";
import type { TestContext } from "node:test";

import { pinnedToolHome, ToolInstallStop } from "../../src/backends/install.ts";
import { sourceCheckout, type ToolSource } from "../../src/backends/source.ts";

/**
 * Why `path` isn't a folder, not a link, that this user owns and no one else can write in, nor, when `closed`, read or
 * open; undefined when it is. Windows has no POSIX owner or mode, and there a user's profile is the user's own, so
 * there it only has to be a folder and not a link.
 */
async function notOwnFolder(path: string, closed: boolean): Promise<string | undefined> {
  const found = await lstat(path).catch(() => undefined);
  if (found === undefined) return `${path} can't be read`;
  if (found.isSymbolicLink()) return `${path} is a link`;
  if (!found.isDirectory()) return `${path} isn't a folder`;
  const user = process.getuid?.();
  if (user === undefined) return undefined;
  if (found.uid !== user) return `${path} belongs to another user`;
  if ((found.mode & (closed ? 0o077 : 0o022)) !== 0) return `${path} is open to other users (mode ${(found.mode & 0o777).toString(8)})`;
  return undefined;
}

/**
 * The tools folder that outlives the test run, so a formal tool's source at its pin is checked out once per user rather
 * than per test, and never into the person's own ~/.pdd-kit/tools: .pdd-kit-test-tool-sources right in the home the
 * system gives this user (the tests run with a home of their own), made with access for this user alone. It's used only
 * when the home is a folder this user owns that no one else can write in, and the folder one, not a link, that only
 * this user can open; otherwise the result is why not.
 */
async function testToolsFolder(): Promise<{ folder: string } | { refused: string }> {
  let home: string;
  try {
    home = await realpath(userInfo().homedir);
  } catch (error) {
    return { refused: `this user's home can't be read: ${(error as Error).message}` };
  }
  const homeRefused = await notOwnFolder(home, false);
  if (homeRefused !== undefined) return { refused: homeRefused };
  const folder = join(home, ".pdd-kit-test-tool-sources");
  const unmade = await mkdir(folder, { mode: 0o700 }).then(() => undefined, (error: NodeJS.ErrnoException) => error.code === "EEXIST" ? undefined : `${folder} can't be made: ${error.message}`);
  if (unmade !== undefined) return { refused: unmade };
  const refused = await notOwnFolder(folder, true);
  return refused === undefined ? { folder } : { refused: `${refused}; remove it, and the tests make it again` };
}

let testTools: Promise<{ folder: string } | { refused: string }> | undefined;

/**
 * For the rest of the test, pdd-kit's tools folder is the tests' own (see {@link testToolsFolder}), holding `source` at
 * its pin, checked out there the first time (the one download these tests make); the result is that folder. Skips the
 * test, saying why, when there's no such folder or the source can't be checked out, such as on a machine with no
 * network, and the result is undefined; the test then reads it offline, as any session would.
 */
export async function withToolSource(t: TestContext, source: ToolSource): Promise<string | undefined> {
  const tools = await (testTools ??= testToolsFolder());
  if ("refused" in tools) {
    t.skip(`${source.title}'s source has no folder of this user's own to be checked out into: ${tools.refused}`);
    return undefined;
  }
  const saved = { PDD_KIT_TOOLS_HOME: process.env.PDD_KIT_TOOLS_HOME, ATOMIC_OFFLINE: process.env.ATOMIC_OFFLINE };
  const restore = (name: keyof typeof saved) => {
    if (saved[name] === undefined) delete process.env[name];
    else process.env[name] = saved[name];
  };
  process.env.PDD_KIT_TOOLS_HOME = tools.folder;
  delete process.env.ATOMIC_OFFLINE;
  try {
    await pinnedToolHome(sourceCheckout(source), AbortSignal.timeout(600_000));
  } catch (error) {
    restore("PDD_KIT_TOOLS_HOME");
    if (!(error instanceof ToolInstallStop)) throw error;
    t.skip(`${source.title}'s source at the pin can't be checked out here: ${error.message}`);
    return undefined;
  } finally {
    restore("ATOMIC_OFFLINE");
  }
  t.after(() => restore("PDD_KIT_TOOLS_HOME"));
  return tools.folder;
}
