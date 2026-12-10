import { execFile } from "node:child_process";
import { createRequire } from "node:module";
import { mkdtemp, readdir, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";

import { verusGateBody } from "../src/backends/trust-kit/file.ts";

/**
 * Writes src/backends/verus/trust-gate-body.mjs, the Verus part of the trust-gate.mjs a project commits, from the code
 * `pdd-kit tool verus trust` runs: TypeScript's own compiler emits account.ts and the modules it imports as JavaScript,
 * and this joins them, in the order they import each other, into one module with one import per Node module.
 *
 *   node scripts/verus-trust-gate.ts   after a change to src/backends/verus/{account,vir,trust,ascii,rusttext,derives,justify,expand,unzip,system,platform-rules}.ts
 *   or src/readers/verus-run.ts
 */

const repository = fileURLToPath(new URL("..", import.meta.url));
/** The modules in the order each one's imports come before it: those of src/backends/verus/, and the readers they use. */
export const verusGateModules = ["platform-rules", "system", "unzip", "rusttext", "derives", "ascii", "vir", "trust", "attribute-rules", "justify", "expand", "verus-run", "account"];

/** Which of verusGateModules are readers, under src/readers/, which the Verus modules import as `../../readers/<name>.js`. */
export const verusGateReaders: ReadonlySet<string> = new Set(["verus-run"]);

/**
 * One module from the JavaScript the compiler emitted, keyed by file name: it stops unless the files are exactly
 * `<module>.js` for each of `modules`, so a module one of them starts to import can't be left out, and reads `\r\n` as
 * `\n`, as a compiler on Windows writes it.
 */
export function joinEmitted(emitted: ReadonlyMap<string, string>, modules: readonly string[] = verusGateModules, readers: ReadonlySet<string> = verusGateReaders): string {
  const expected = modules.map(name => `${name}.js`);
  const extra = [...emitted.keys()].filter(name => !expected.includes(name));
  const missing = expected.filter(name => !emitted.has(name));
  if (extra.length || missing.length) throw new Error(`the compiler emitted ${[...emitted.keys()].sort().join(", ")}, and the Verus gate is made of ${expected.join(", ")}${extra.length ? `: add ${extra.join(", ")} to verusGateModules in the order of its imports` : ""}${missing.length ? `: ${missing.join(", ")} wasn't emitted` : ""}`);
  const local = new RegExp(`^import .* from "(${modules.map(name => readers.has(name) ? `\\.\\./\\.\\./readers/${name}` : `\\./${name}`).join("|")})\\.js";$`);
  const imports = new Map<string, Set<string>>();
  const bodies: string[] = [];
  for (const name of modules) {
    const lines: string[] = [];
    for (const line of emitted.get(`${name}.js`)!.replace(/\r\n/g, "\n").split("\n")) {
      const found = /^import \{ (.+) \} from "(node:[a-z_/]+)";$/.exec(line);
      if (found) for (const binding of found[1]!.split(", ")) imports.set(found[2]!, (imports.get(found[2]!) ?? new Set()).add(binding));
      else if (/^import /.test(line) && !local.test(line)) throw new Error(`${name}.js imports something trust-gate.mjs can't carry: ${line}`);
      else if (!local.test(line)) lines.push(line.replace(/^export /, ""));
    }
    bodies.push(`// ${readers.has(name) ? `readers/${name}` : name}.ts\n${lines.join("\n").trim()}\n`);
  }
  const head = [...imports].map(([module, bindings]) => `import { ${[...bindings].sort().join(", ")} } from "${module}";`).join("\n");
  return `${head}\n\n${bodies.join("\n")}`;
}

/** The Verus body of trust-gate.mjs, as the compiler emits it from the sources today. */
export async function emittedVerusGateBody(): Promise<string> {
  const out = await mkdtemp(join(tmpdir(), "pdd-kit-verus-gate-"));
  try {
    await promisify(execFile)(process.execPath, [join(dirname(createRequire(import.meta.url).resolve("typescript/package.json")), "bin", "tsc"),
      "--ignoreConfig", "--noEmit", "false", "--outDir", out, "--module", "nodenext", "--target", "es2022", "--types", "node", "--newLine", "lf",
      "--allowImportingTsExtensions", "--rewriteRelativeImportExtensions", "--verbatimModuleSyntax", "--strict", "--noUncheckedIndexedAccess", "--skipLibCheck",
      join(repository, "src/backends/verus/account.ts"),
    ], { cwd: repository });
    // The compiler writes each module under its folder from src/: the Verus modules in backends/verus/, the readers in
    // readers/. Anything else is a module the gate can't carry.
    const folders = (await readdir(out)).sort();
    if (folders.join() !== "backends,readers") throw new Error(`the compiler emitted ${folders.join(", ")}, and the Verus gate is made of src/backends/verus/ and src/readers/`);
    const verus = join(out, "backends", "verus");
    const readers = join(out, "readers");
    const emitted = [
      ...await Promise.all((await readdir(verus)).map(async name => [name, await readFile(join(verus, name), "utf8")] as const)),
      ...await Promise.all((await readdir(readers)).map(async name => [name, await readFile(join(readers, name), "utf8")] as const)),
    ];
    return joinEmitted(new Map(emitted));
  } finally {
    await rm(out, { recursive: true, force: true });
  }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  await writeFile(verusGateBody, await emittedVerusGateBody());
  console.log(`Wrote ${fileURLToPath(verusGateBody)}.`);
}
