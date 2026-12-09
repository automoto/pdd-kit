import { mkdtemp, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

/**
 * A folder holding a `pdd-kit` that runs this checkout, for the real tests whose prove commands call it (the trust gates
 * end with `pdd-kit tool <backend> trust`).
 */
export async function pddKitShim(): Promise<string> {
  const bin = await mkdtemp(join(tmpdir(), "pdd-kit-shim-"));
  await writeFile(join(bin, "pdd-kit"), `#!/bin/sh\nexec ${JSON.stringify(process.execPath)} ${JSON.stringify(fileURLToPath(new URL("../../bin/pdd-kit.mjs", import.meta.url)))} "$@"\n`, { mode: 0o755 });
  return bin;
}
