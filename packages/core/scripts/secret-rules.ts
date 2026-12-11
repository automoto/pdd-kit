import { execFile } from "node:child_process";
import { createRequire } from "node:module";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";

import { printedPath } from "../src/workflows/lib/printed-path.ts";

/**
 * Writes src/secret-rules.mjs, the JavaScript secret.mjs runs the proved rules of src/secret-rules.ts from: TypeScript's
 * own compiler emits secret-rules.ts, as it emits the trust gates' bodies, under a header naming its source. secret.mjs
 * is plain JavaScript, so a bare node loads it from node_modules, where Node strips no TypeScript, and so it loads this.
 *
 *   node scripts/secret-rules.ts           after a change to src/secret-rules.ts
 *   node scripts/secret-rules.ts --check   exits 1 when src/secret-rules.mjs isn't what secret-rules.ts gives
 */

const repository = fileURLToPath(new URL("..", import.meta.url));
/** The module secret.mjs imports the rules from. */
export const secretRulesModule = join(repository, "src", "secret-rules.mjs");

const header = "// Generated from secret-rules.ts by scripts/secret-rules.ts, which --check holds it to: never edit it, run that.\n";

/** secret-rules.mjs as the compiler emits it from secret-rules.ts today. */
export async function emittedSecretRules(): Promise<string> {
  const out = await mkdtemp(join(tmpdir(), "pdd-kit-secret-rules-"));
  try {
    await promisify(execFile)(process.execPath, [join(dirname(createRequire(import.meta.url).resolve("typescript/package.json")), "bin", "tsc"),
      "--ignoreConfig", "--noEmit", "false", "--outDir", out, "--rootDir", join(repository, "src"), "--module", "nodenext", "--target", "es2022", "--types", "node", "--newLine", "lf",
      "--allowImportingTsExtensions", "--rewriteRelativeImportExtensions", "--verbatimModuleSyntax", "--strict", "--noUncheckedIndexedAccess", "--skipLibCheck",
      join(repository, "src", "secret-rules.ts"),
    ], { cwd: repository });
    return header + (await readFile(join(out, "secret-rules.js"), "utf8")).replace(/\r\n/g, "\n");
  } finally {
    await rm(out, { recursive: true, force: true });
  }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const emitted = await emittedSecretRules();
  if (process.argv.includes("--check")) {
    const committed = await readFile(secretRulesModule, "utf8").catch(() => undefined);
    if (committed !== emitted) {
      console.error(`${printedPath(secretRulesModule)} isn't what src/secret-rules.ts gives: run node scripts/secret-rules.ts in packages/core, and commit it.`);
      process.exit(1);
    }
    console.log(`${printedPath(secretRulesModule)} is what src/secret-rules.ts gives.`);
  } else {
    await writeFile(secretRulesModule, emitted);
    console.log(`Wrote ${printedPath(secretRulesModule)}.`);
  }
}
