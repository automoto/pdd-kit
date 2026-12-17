import "./support/setup.ts";
import assert from "node:assert/strict";
import { readdir, readFile, stat } from "node:fs/promises";
import { dirname, join } from "node:path";
import { test } from "node:test";
import { fileURLToPath, pathToFileURL } from "node:url";

import { leanAuditProgram } from "../src/backends/lean-kit/audit.ts";
import { registry } from "../src/backends/registry.ts";

const kit = fileURLToPath(new URL("../src/backends/lean-kit", import.meta.url));
const typeScriptIn = async (dir: string) => (await readdir(dir)).filter(name => name.endsWith(".ts")).sort().map(name => join(dir, name));

test("Lean's code lives under src/backends: no module of src/workflows/lib exports a lean* name, and lean-kit's Lean program sits beside the code that runs it", async () => {
    for (const file of await typeScriptIn(fileURLToPath(new URL("../src/workflows/lib", import.meta.url)))) {
        const values = Object.keys(await import(pathToFileURL(file).href));
        const types = [...(await readFile(file, "utf8")).matchAll(/^export (?:type|interface) (\w+)/gm)].map(match => match[1]!);
        assert.deepEqual([...values, ...types].filter(name => name.startsWith("lean")), [], file);
    }
    assert.equal(dirname(leanAuditProgram), kit);
    assert.ok((await stat(leanAuditProgram)).isFile(), `${leanAuditProgram} ships with lean-kit`);
});

test("the shared workflow library imports no backend: a backend is handed to it as knowledge", async () => {
    for (const file of await typeScriptIn(fileURLToPath(new URL("../src/workflows/lib", import.meta.url)))) {
        assert.doesNotMatch(await readFile(file, "utf8"), /from "\.\.\/\.\.\/backends\//, file);
    }
});

test("lean-kit, the Lean code LemmaScript proves with, imports from no backend", async () => {
    const files = await typeScriptIn(kit);
    assert.deepEqual(files.map(file => file.slice(kit.length + 1)), ["audit-records.ts", "audit-rules.test.ts", "audit-rules.ts", "audit.ts", "axioms.ts", "build.ts", "elan.ts", "lean-shell.ts", "marker-rules.test.ts", "marker-rules.ts", "markers.ts", "native.ts", "pins.ts", "toolchain-rules.test.ts", "toolchain-rules.ts", "toolchain.ts"]);
    const backends = new RegExp(`from "\\.\\./(?:${registry.map(backend => backend.id).join("|")})/`);
    for (const file of files) assert.doesNotMatch(await readFile(file, "utf8"), backends, file);
});
