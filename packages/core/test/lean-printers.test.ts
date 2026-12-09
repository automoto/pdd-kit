import "./support/setup.ts";
import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { chmod, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { delimiter, dirname, join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";

import { lakeBuildWithoutSorry } from "../src/backends/lean-kit/build.ts";
import { describeAxioms } from "../src/backends/lean-kit/axioms.ts";
import { fakeElanHome } from "./support/lemmascript-project.ts";

const execFileAsync = promisify(execFile);
const signal = () => AbortSignal.timeout(900_000);
const fixtures = fileURLToPath(new URL("./fixtures/lemmascript/", import.meta.url));
const skipOnWindows = process.platform === "win32" ? "the fake lake is a shell script" : false;

/** A `lake` that prints `output` and exits `status`, on PATH for `run`. */
async function withLake(script: string, run: () => Promise<void>) {
    const bin = await mkdtemp(join(tmpdir(), "pdd-kit-fake-lake-"));
    await writeFile(join(bin, "lake"), script);
    await chmod(join(bin, "lake"), 0o755);
    const path = process.env.PATH;
    process.env.PATH = `${bin}${delimiter}${path ?? ""}`;
    try {
        await run();
    } finally {
        process.env.PATH = path;
        await rm(bin, { recursive: true, force: true });
    }
}

test("the strict build passes a clean build, fails a failed one with its status, and fails an exit-0 build that printed a sorry warning, whichever way the warning is quoted", { skip: skipOnWindows }, async () => {
    const run = async (output: string, status: number) => {
        let result = { code: 0, out: "" };
        await withLake(`#!/bin/sh\ncat <<'EOF'\n${output}\nEOF\nexit ${status}\n`, async () => {
            result = await execFileAsync("sh", ["-c", lakeBuildWithoutSorry("lake build")]).then(done => ({ code: 0, out: `${done.stdout}${done.stderr}` }), (error: { code: number; stdout: string; stderr: string }) => ({ code: error.code, out: `${error.stdout}${error.stderr}` }));
        });
        return result;
    };
    assert.deepEqual(await run("Build completed successfully.", 0), { code: 0, out: "Build completed successfully.\n" });
    assert.equal((await run("error: build failed", 3)).code, 3);
    for (const warning of ["warning: Inc/Spec.lean:4:8: declaration uses `sorry`", "warning: Inc/Spec.lean:4:8: declaration uses 'sorry'", "warning: Inc/Spec.lean:4:8: declaration uses sorry"]) {
        const sorried = await run(`${warning}\nBuild completed successfully.`, 0);
        assert.equal(sorried.code, 1, warning);
        assert.match(sorried.out, /a declaration uses sorry/);
    }
    assert.equal((await run("warning: Helper.lean:21:28: `Array.contains_iff` has been deprecated", 0)).code, 0, "a dependency's other warnings don't fail it");
});

test("the axiom printer lists what Lean's audit found: a sorry, a declared axiom, native_decide, an implemented_by, and with --list every declared constant", { skip: skipOnWindows }, async () => {
    const constant = (fields: Record<string, unknown>) => JSON.stringify({ declared: true, extern: false, implemented_by: null, levels: [], type_uses: [], value_uses: [], axioms: [], kind: "def", type: "T", value: "V", ...fields, user_name: fields.name });
    const audit = [
        constant({ name: "Inc.Spec.main", module: "Inc.Spec", kind: "theorem", value: null, axioms: ["sorryAx"] }),
        constant({ name: "Inc.Spec.fine", module: "Inc.Spec", kind: "theorem", value: null, axioms: ["propext", "Classical.choice", "Quot.sound"] }),
        constant({ name: "Inc.Spec.lie", module: "Inc.Spec", kind: "axiom", value: null, axioms: ["Inc.Spec.lie"] }),
        constant({ name: "Inc.Spec.fast", module: "Inc.Spec", kind: "theorem", value: null, axioms: ["Lean.ofReduceBool"] }),
        constant({ name: "Inc.Model.f", module: "Inc.Model", implemented_by: "Inc.Model.secret" }),
        constant({ name: "Inc.Env.Helper", module: "Inc.Env" }),
    ];
    const dir = await mkdtemp(join(tmpdir(), "pdd-kit-axioms-"));
    try {
        await writeFile(join(dir, "fake-audit.jsonl"), `${audit.join("\n")}\n`);
        await writeFile(join(dir, "lean-toolchain"), "leanprover/lean4:v4.34.0\n");
        process.env.ELAN_HOME = await fakeElanHome();
        const bin = await mkdtemp(join(tmpdir(), "pdd-kit-fake-lake-"));
        await writeFile(join(bin, "lake"), `#!/bin/sh\nexec ${JSON.stringify(process.execPath)} ${JSON.stringify(join(fixtures, "lake.mjs"))} "$@"\n`);
        await chmod(join(bin, "lake"), 0o755);
        const path = process.env.PATH;
        process.env.PATH = `${bin}${delimiter}${dirname(process.execPath)}${delimiter}/usr/bin${delimiter}/bin`;
        try {
            const modules = ["Inc.Spec", "Inc.Model", "Inc.Env"];
            const plain = (await describeAxioms(dir, modules, signal())).join("\n");
            assert.match(plain, /Inc\.Spec theorem Inc\.Spec\.main: SORRY: it depends on sorryAx/);
            assert.match(plain, /Inc\.Spec axiom Inc\.Spec\.lie: .*non-standard axiom\(s\): Inc\.Spec\.lie; declares an axiom/);
            assert.match(plain, /Inc\.Spec theorem Inc\.Spec\.fast: native_decide trusts the compiler: Lean\.ofReduceBool/);
            assert.match(plain, /Inc\.Model def Inc\.Model\.f: @\[implemented_by Inc\.Model\.secret\]/);
            assert.match(plain, /1 theorem\(s\) depend on no axiom beyond propext, Classical\.choice, Quot\.sound\./);
            assert.doesNotMatch(plain, /Inc\.Env\.Helper/);
            assert.match((await describeAxioms(dir, modules, signal(), { list: true })).join("\n"), /Inc\.Env def Inc\.Env\.Helper\n/, "--list shows a declaration a macro wrote");
        } finally {
            process.env.PATH = path;
            await rm(bin, { recursive: true, force: true });
        }
    } finally { await rm(dir, { recursive: true, force: true }); }
});
