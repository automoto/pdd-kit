import { execFile } from "node:child_process";
import { createRequire } from "node:module";
import { mkdtemp, readdir, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join, posix, relative, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";

import { trustGateBody } from "../src/backends/trust-kit/file.ts";
import { refuseRedeclared } from "./gate-scopes.ts";
import { printedPath } from "../src/workflows/lib/printed-path.ts";

/**
 * Writes src/backends/trust-kit/body.mjs, the code of the trust-gate.mjs a project commits, from the code `pdd-kit tool
 * <backend> trust` runs for LemmaScript, pulse-c and pulse-csharp: TypeScript's own compiler emits trust-kit/main.ts and
 * the modules it imports as JavaScript, and this joins them, each in a scope of its own after the modules it imports,
 * into one module with one import per Node module.
 *
 *   node scripts/trust-gate.ts   after a change to src/backends/trust-kit/ or a module it imports
 */

const repository = fileURLToPath(new URL("..", import.meta.url));
/** The module the bundle starts from, relative to src/, as the compiler emits it. */
export const trustGateEntry = "backends/trust-kit/main.js";

/**
 * One module from the JavaScript the compiler emitted, keyed by path relative to src/ with `/`: the modules `entry`
 * imports, however deep, each wrapped in a function whose result holds its exports, after every module it imports, and
 * the entry's exports bound as `trustGateModule`, which the file exports, so it is a module of its own. It stops on an
 * import that is neither a Node module nor an emitted file, and on a name one scope of the result declares twice
 * (`refuseRedeclared`), and reads `\r\n` as `\n`, as a compiler on Windows writes it.
 */
export function bundleEmitted(emitted: ReadonlyMap<string, string>, entry: string = trustGateEntry): string {
  const order: string[] = [];
  const visiting = new Set<string>();
  const nodeImports = new Map<string, Set<string>>();
  const bodies = new Map<string, string>();
  const variable = (path: string) => `module_${path.replace(/\.m?js$/, "").replace(/[^A-Za-z0-9]/g, "_")}${path.endsWith(".mjs") ? "_mjs" : ""}`;
  const visit = (path: string) => {
    if (bodies.has(path) || visiting.has(path)) return;
    const text = emitted.get(path);
    if (text === undefined) throw new Error(`${printedPath(path)} wasn't emitted`);
    visiting.add(path);
    const lines: string[] = [];
    const exported: string[] = [];
    for (const line of text.replace(/\r\n/g, "\n").split("\n")) {
      const node = /^import \{ (.+) \} from "(node:[a-z_/]+)";$/.exec(line);
      const local = /^import \{ (.+) \} from "(\.{1,2}\/[^"]+\.m?js)";$/.exec(line);
      if (node) for (const binding of node[1]!.split(", ")) nodeImports.set(node[2]!, (nodeImports.get(node[2]!) ?? new Set()).add(binding));
      else if (local) {
        const target = posix.normalize(posix.join(posix.dirname(path), local[2]!));
        visit(target);
        lines.push(`const { ${local[1]!.replace(/ as /g, ": ")} } = ${variable(target)};`);
      } else if (/^import\b/.test(line) || /^export (?:\*|\{[^}]*\})(?: as [\w$]+)? from "/.test(line)) throw new Error(`${printedPath(path)} imports something trust-gate.mjs can't carry: ${line}`);
      else if (/^export \{\s*\};?$/.test(line)) continue;
      else {
        const named = /^export (?:async )?function\*? ?([\w$]+)|^export (?:const|let|var|class) ([\w$]+)/.exec(line);
        const list = /^export \{ (.+) \};$/.exec(line);
        if (named) exported.push(named[1] ?? named[2]!);
        if (list) exported.push(...list[1]!.split(", ").map(entry => entry.includes(" as ") ? `${entry.split(" as ")[1]}: ${entry.split(" as ")[0]}` : entry));
        if (!list) lines.push(line.replace(/^export /, ""));
      }
    }
    visiting.delete(path);
    bodies.set(path, `// ${path.replace(/\.js$/, ".ts")}\nconst ${variable(path)} = (() => {\n${lines.join("\n").trim()}\nreturn { ${exported.join(", ")} };\n})();\n`);
    order.push(path);
  };
  visit(entry);
  const head = [...nodeImports].sort(([a], [b]) => a.localeCompare(b)).map(([module, bindings]) => `import { ${[...bindings].sort().join(", ")} } from "${module}";`).join("\n");
  const bundle = `${head}\n\n${order.map(path => bodies.get(path)).join("\n")}\nconst trustGateModule = ${variable(entry)};\nexport { trustGateModule };\n`;
  refuseRedeclared(bundle);
  return bundle;
}

/** Every file under `dir`, keyed by its path relative to `dir` with `/`. */
async function filesUnder(dir: string, base = dir): Promise<Map<string, string>> {
  const found = new Map<string, string>();
  for (const entry of await readdir(dir, { withFileTypes: true })) {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) for (const [name, text] of await filesUnder(path, base)) found.set(name, text);
    else found.set(relative(base, path).split(sep).join("/"), await readFile(path, "utf8"));
  }
  return found;
}

/**
 * The licenses the code in `bundle` comes under besides pdd-kit's own, each a comment holding the text of a
 * `LICENSE-*.txt` in the folder of a module the bundle carries, as F*'s license sits beside the scan that adapts F*'s
 * lexer, so a project that commits only trust-gate.mjs still holds them.
 */
async function bundledLicenses(bundle: string): Promise<string> {
  const folders = [...new Set([...bundle.matchAll(/^\/\/ (backends\/[\w./-]+)\.ts$/gm)].map(match => posix.dirname(match[1]!)))].sort();
  let comments = "";
  for (const folder of folders) {
    const names = (await readdir(join(repository, "src", ...folder.split("/")))).filter(name => /^LICENSE-[\w-]+\.txt$/.test(name)).sort();
    for (const name of names) {
      const text = (await readFile(join(repository, "src", ...folder.split("/"), name), "utf8")).replace(/\r\n/g, "\n").trimEnd();
      if (text.includes("*/")) throw new Error(`src/${printedPath(folder)}/${name} holds "*/", which would end the comment trust-gate.mjs carries it in`);
      comments += `\n/* src/${folder}/${name}, the license the code above from src/${folder} comes under:\n\n${text}\n*/\n`;
    }
  }
  return comments;
}

/** The body trust-gate.mjs is made of, as the compiler emits it from the sources today. */
export async function emittedTrustGateBody(): Promise<string> {
  const out = await mkdtemp(join(tmpdir(), "pdd-kit-trust-gate-"));
  try {
    await promisify(execFile)(process.execPath, [join(dirname(createRequire(import.meta.url).resolve("typescript/package.json")), "bin", "tsc"),
      "--ignoreConfig", "--noEmit", "false", "--outDir", out, "--rootDir", join(repository, "src"), "--module", "nodenext", "--target", "es2022", "--types", "node", "--newLine", "lf",
      "--allowImportingTsExtensions", "--rewriteRelativeImportExtensions", "--verbatimModuleSyntax", "--strict", "--noUncheckedIndexedAccess", "--skipLibCheck",
      join(repository, "src", ...trustGateEntry.replace(/\.js$/, ".ts").split("/")),
    ], { cwd: repository });
    // The plain JavaScript modules beside the sources (.mjs), which the compiler doesn't emit, go in as they are.
    const emitted = await filesUnder(out);
    for (const [path, text] of await filesUnder(join(repository, "src"))) if (path.endsWith(".mjs") && !emitted.has(path)) emitted.set(path, text);
    const bundle = bundleEmitted(emitted);
    return bundle + await bundledLicenses(bundle);
  } finally {
    await rm(out, { recursive: true, force: true });
  }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  await writeFile(trustGateBody, await emittedTrustGateBody());
  console.log(`Wrote ${printedPath(fileURLToPath(trustGateBody))}.`);
}

